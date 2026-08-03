import BaseModel from './BaseModel.js';
import Admin from './Admin.js';
import { query, queryOne, insert, update, paginate } from '../config/database.js';
import {
  applyLeadTableAlias,
  leadOrderByNeedsJoin,
  resolveLeadOrderBy,
} from '../utils/leadSort.js';
import {
  applyLeadListFilters,
  leadListFiltersNeedJoin,
  parseLeadListFilters,
} from '../utils/leadListFilters.js';

function normalizeLineItems(items = []) {
  return items
    .filter((item) => item && String(item.itemName || '').trim())
    .map((item) => ({
      itemName: String(item.itemName).trim(),
      description: item.description ?? '',
      quantity: Number(item.quantity) || 1,
      price: Number(item.price) || 0,
    }));
}

async function attachClientsById(records, idField = 'client_id', targetField = 'client') {
  if (!Array.isArray(records) || records.length === 0) return records;

  const ids = [...new Set(records.map((row) => row[idField]).filter(Boolean))];
  if (ids.length === 0) return records;

  const placeholders = ids.map(() => '?').join(', ');
  const clients = await query(
    `SELECT id, company FROM customers WHERE id IN (${placeholders})`,
    ids
  );
  const clientMap = Object.fromEntries(clients.map((client) => [client.id, client]));

  for (const record of records) {
    record[targetField] = clientMap[record[idField]] || null;
  }

  return records;
}

// Customer Model
class CustomerModel extends BaseModel {
  constructor() {
    super('customers');
  }

  _applyRBAC(options) {
    const admin = options?.admin;
    if (admin && admin.role === 'employee') {
      return {
        ...options,
        authWhere: 'created_by = ?',
        authParams: [admin.id]
      };
    }
    return options;
  }

  async list(options = {}) {
    return super.list(this._applyRBAC(options));
  }

  async listAll(where, params, options = {}) {
    return super.listAll(where, params, this._applyRBAC(options));
  }

  async search(options = {}) {
    const newOptions = this._applyRBAC(options);
    newOptions.fields = options.fields || 'company,managerName,managerSurname,email,source,service';
    return super.search(newOptions);
  }

  async filter(filterField, filterValue, options = {}) {
    return super.filter(filterField, filterValue, this._applyRBAC(options));
  }

  async findById(id, options = {}) {
    const customer = await super.findById(id);
    if (!customer) return null;

    const admin = options?.admin;
    if (admin && admin.role === 'employee' && customer.created_by !== admin.id) {
      return null;
    }

    return customer;
  }

  async updateById(id, data, options = {}) {
    const existing = await this.findById(id, options);
    if (!existing) return null;
    return super.updateById(id, data);
  }

  async deleteById(id, options = {}) {
    const existing = await this.findById(id, options);
    if (!existing) return false;
    return super.deleteById(id);
  }
}

// Lead Model
class LeadModel extends BaseModel {
  constructor() {
    super('leads');
  }

  _getAssignedToId(lead) {
    if (!lead || lead.assigned_to === null || lead.assigned_to === undefined || lead.assigned_to === '') {
      return null;
    }
    if (typeof lead.assigned_to === 'object') {
      return lead.assigned_to.id != null ? Number(lead.assigned_to.id) : null;
    }
    const id = Number(lead.assigned_to);
    return Number.isNaN(id) ? null : id;
  }

  /**
   * A lead already assigned to one salesperson cannot be assigned to another.
   * Unassign (null) is allowed for admin/owner; same-salesperson assignment is a no-op.
   */
  _assertLeadAssignmentChange(existing, nextAssignedTo, options = {}) {
    if (!existing || nextAssignedTo === undefined) {
      return;
    }

    const currentId = this._getAssignedToId(existing);
    const nextId =
      nextAssignedTo === null || nextAssignedTo === '' ? null : Number(nextAssignedTo);

    if (nextId !== null && Number.isNaN(nextId)) {
      throw new Error('assigned_to must reference a valid salesperson');
    }

    if (currentId && nextId && currentId !== nextId) {
      throw new Error(
        'This lead is already assigned to another salesperson. Clear the assignment first before assigning to someone else.'
      );
    }

    if (currentId && nextId === null) {
      const admin = options?.admin;
      if (admin && !['admin', 'owner'].includes(admin.role)) {
        throw new Error('Only admins can unassign a lead from a salesperson');
      }
    }
  }

  async _resolveAssignedSalespersonId(data = {}) {
    if (data.assigned_to === null || data.assigned_to === undefined || data.assigned_to === '') {
      return null;
    }

    const salespersonById = await queryOne(
      'SELECT id FROM admins WHERE id = ? AND role = ? AND removed = FALSE',
      [Number(data.assigned_to), 'employee']
    );
    if (!salespersonById) {
      throw new Error('assigned_to must reference a valid salesperson');
    }
    return salespersonById.id;
  }

  async _resolveAssignedSalespersonByEmail(email) {
    if (!email) return null;
    const salesperson = await queryOne(
      'SELECT id FROM admins WHERE email = ? AND role = ? AND removed = FALSE',
      [String(email).trim(), 'employee']
    );
    if (!salesperson) {
      throw new Error(`No salesperson found for email: ${email}`);
    }
    return salesperson.id;
  }

  _applyRBAC(options) {
    const admin = options?.admin;
    if (admin && admin.role === 'employee') {
      return {
        ...options,
        authWhere: '(assigned_to = ? OR created_by = ?)',
        authParams: [admin.id, admin.id]
      };
    }
    return options;
  }

  _syncStatusFromPipeline(pipelineStage, dispo) {
    if (
      dispo === 'Not Interested' ||
      dispo === 'NOT INTRESTED' ||
      dispo === 'DND' ||
      dispo === 'SCRAP'
    ) {
      return 'not interested';
    }
    switch (pipelineStage) {
      case 'New Lead':
        return 'new';
      case 'Contacted':
        return 'reached';
      default:
        return 'interested';
    }
  }

  _mapLegacyStatusToPipeline(status) {
    const map = {
      new: 'New Lead',
      reached: 'Contacted',
      interested: 'Qualified',
      'not interested': 'Closed',
    };
    return map[String(status || '').toLowerCase()] || null;
  }

  _normalizePipelineStage(value) {
    const allowed = ['New Lead', 'Contacted', 'Qualified', 'Site Visit', 'Negotiation', 'Booked', 'Closed'];
    const legacy = this._mapLegacyStatusToPipeline(value);
    if (legacy) return legacy;
    if (allowed.includes(value)) return value;
    return 'New Lead';
  }

  _normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  _normalizePhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    if (digits.length >= 10) return digits.slice(-10);
    return digits;
  }

  _pipelineRank(stage) {
    const order = ['New Lead', 'Contacted', 'Qualified', 'Site Visit', 'Negotiation', 'Booked', 'Closed'];
    const index = order.indexOf(stage);
    return index >= 0 ? index : 0;
  }

  _pickPipelineStage(existingStage, incomingStage) {
    const existing = existingStage || 'New Lead';
    const incoming = incomingStage || 'New Lead';
    return this._pipelineRank(existing) >= this._pipelineRank(incoming) ? existing : incoming;
  }

  _annotateMatchReasons(rows, normEmail, normPhone) {
    return rows.map((row) => {
      const reasons = [];
      if (normEmail && this._normalizeEmail(row.email) === normEmail) reasons.push('email');
      if (normPhone && normPhone.length >= 10 && this._normalizePhone(row.phone) === normPhone) {
        reasons.push('phone');
      }
      return { ...row, matchReasons: reasons };
    });
  }

  /** Global duplicate lookup by normalized email or phone (last 10 digits). */
  async findDuplicates({ email, phone, excludeId } = {}) {
    const normEmail = this._normalizeEmail(email);
    const normPhone = this._normalizePhone(phone);
    if (!normEmail && (!normPhone || normPhone.length < 10)) return [];

    const conditions = [];
    const params = [];
    if (normEmail) {
      conditions.push('LOWER(TRIM(email)) = ?');
      params.push(normEmail);
    }
    if (normPhone && normPhone.length >= 10) {
      conditions.push(
        `RIGHT(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', ''), '(', ''), ')', ''), 10) = ?`
      );
      params.push(normPhone);
    }

    let where = `removed = FALSE AND (${conditions.join(' OR ')})`;
    if (excludeId) {
      where += ' AND id != ?';
      params.push(Number(excludeId));
    }

    const rows = await query(`SELECT * FROM ${this.tableName} WHERE ${where} ORDER BY created_at DESC`, params);
    const deduped = [];
    const seen = new Set();
    for (const row of rows) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      deduped.push(row);
    }
    return this._annotateMatchReasons(deduped, normEmail, normPhone);
  }

  /**
   * Duplicate check for create: global detection, RBAC-filtered matches for merge UI.
   */
  async findDuplicatesForCreate({ email, phone, excludeId } = {}, options = {}) {
    const allMatches = await this.findDuplicates({ email, phone, excludeId });
    const admin = options?.admin;

    if (!allMatches.length) {
      return { blocked: false, matches: [], hiddenDuplicate: false };
    }

    if (!admin || ['admin', 'owner'].includes(admin.role)) {
      return { blocked: true, matches: allMatches, hiddenDuplicate: false };
    }

    const accessible = [];
    for (const match of allMatches) {
      const lead = await this.findById(match.id, options);
      if (lead) accessible.push(match);
    }

    if (!accessible.length) {
      return { blocked: true, matches: [], hiddenDuplicate: true };
    }

    return { blocked: true, matches: accessible, hiddenDuplicate: false };
  }

  async mergeInto(id, incoming = {}, options = {}) {
    const existing = await this.findById(Number(id), options);
    if (!existing) return null;

    const payload = {};

    for (const field of ['firstName', 'lastName', 'email', 'phone']) {
      const val = String(incoming[field] || '').trim();
      if (val) payload[field] = val;
    }

    for (const field of ['address', 'source']) {
      const val = String(incoming[field] || '').trim();
      if (val && !String(existing[field] || '').trim()) {
        payload[field] = val;
      }
    }

    if (incoming.notes && String(incoming.notes).trim()) {
      const note = String(incoming.notes).trim();
      payload.notes = existing.notes
        ? `${existing.notes}\n---\n${new Date().toLocaleString()}: ${note}`
        : note;
    }

    payload.pipeline_stage = this._pickPipelineStage(existing.pipeline_stage, incoming.pipeline_stage);

    if (!existing.dispo && incoming.dispo) {
      payload.dispo = incoming.dispo;
    }

    if (incoming.salespersonEmail) {
      payload.salespersonEmail = incoming.salespersonEmail;
    } else if (incoming.assigned_to !== undefined) {
      payload.assigned_to = incoming.assigned_to;
    }

    return this.updateById(Number(id), payload, options);
  }

  async _enrichLeads(leads = []) {
    if (!leads.length) return leads;

    const assigneeIds = [...new Set(leads.map((l) => l.assigned_to).filter(Boolean))];
    const leadIds = leads.map((l) => l.id);

    let adminMap = {};
    if (assigneeIds.length) {
      const placeholders = assigneeIds.map(() => '?').join(',');
      const admins = await query(
        `SELECT id, name, surname, salesperson_code FROM admins WHERE id IN (${placeholders})`,
        assigneeIds
      );
      adminMap = Object.fromEntries(admins.map((a) => [a.id, a]));
    }

    let stageDateMap = {};
    if (leadIds.length) {
      const placeholders = leadIds.map(() => '?').join(',');
      const logs = await query(
        `SELECT lead_id, MAX(created_at) AS stage_date
         FROM lead_pipeline_logs
         WHERE lead_id IN (${placeholders})
         GROUP BY lead_id`,
        leadIds
      );
      stageDateMap = Object.fromEntries(logs.map((row) => [row.lead_id, row.stage_date]));
    }

    for (const lead of leads) {
      if (lead.assigned_to) {
        lead.assigned_to = adminMap[lead.assigned_to] || lead.assigned_to;
      }
      const stageDate = stageDateMap[lead.id] || lead.created_at;
      lead.daysInStage = Math.floor((new Date() - new Date(stageDate)) / (1000 * 60 * 60 * 24));
      lead.isEscalated = lead.dispo === 'Hot' && lead.daysInStage >= 2;
    }

    return leads;
  }

  async _attachTimeline(lead) {
    if (!lead) return lead;

    lead.pipeline_logs = await query(
      `SELECT lpl.*, a.name AS user_name, a.surname AS user_surname
       FROM lead_pipeline_logs lpl
       LEFT JOIN admins a ON a.id = lpl.user_id
       WHERE lpl.lead_id = ?
       ORDER BY lpl.created_at DESC
       LIMIT 20`,
      [lead.id]
    );

    lead.dispo_logs = await query(
      `SELECT ldl.*, a.name AS user_name, a.surname AS user_surname
       FROM lead_dispo_logs ldl
       LEFT JOIN admins a ON a.id = ldl.user_id
       WHERE ldl.lead_id = ?
       ORDER BY ldl.created_at DESC
       LIMIT 20`,
      [lead.id]
    );

    lead.bookings = await query(
      `SELECT id, unit_number, price, status, created_at
       FROM bookings
       WHERE lead_id = ? AND removed = FALSE
       ORDER BY created_at DESC`,
      [lead.id]
    );

    return lead;
  }

  _buildLeadListQuery(options = {}) {
    const { filter, equal, q, fields = '', sortKey, orderBy } = options;
    const listFilters = parseLeadListFilters(options);

    const fieldList = fields
      .split(',')
      .map((field) => field.trim())
      .filter(Boolean);

    const rbacOptions = this._applyRBAC(options);
    const resolvedOrder = resolveLeadOrderBy({ sortKey, orderBy });
    const safeOrderBy = applyLeadTableAlias(resolvedOrder);
    const needsJoin =
      fieldList.includes('salesperson') ||
      leadOrderByNeedsJoin(safeOrderBy) ||
      leadOrderByNeedsJoin(resolvedOrder) ||
      leadListFiltersNeedJoin(listFilters);

    let where = 'l.removed = FALSE';
    let whereParams = [];

    if (rbacOptions.authWhere) {
      const scopedAuthWhere = rbacOptions.authWhere
        .replace(/\bassigned_to\b/g, 'l.assigned_to')
        .replace(/\bcreated_by\b/g, 'l.created_by')
        .replace(/\bremoved\b/g, 'l.removed');
      where += ` AND ${scopedAuthWhere}`;
      whereParams.push(...(rbacOptions.authParams || []));
    }

    if (filter && equal !== undefined && equal !== null && equal !== '') {
      where += ` AND l.${filter} = ?`;
      whereParams.push(equal);
    }

    ({ where, whereParams } = applyLeadListFilters(where, whereParams, listFilters));

    if (q && fieldList.length) {
      const searchConditions = [];
      for (const field of fieldList) {
        if (field === 'salesperson') {
          searchConditions.push(
            `(a.salesperson_code LIKE ? OR a.name LIKE ? OR a.surname LIKE ? OR CONCAT(COALESCE(a.name, ''), ' ', COALESCE(a.surname, '')) LIKE ?)`
          );
          whereParams.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
        } else {
          searchConditions.push(`l.${field} LIKE ?`);
          whereParams.push(`%${q}%`);
        }
      }
      where += ` AND (${searchConditions.join(' OR ')})`;
    }

    const fromClause = needsJoin
      ? `${this.tableName} l LEFT JOIN admins a ON a.id = l.assigned_to AND a.removed = FALSE`
      : `${this.tableName} l`;

    return {
      fromClause,
      where,
      whereParams,
      needsJoin,
      orderBy: safeOrderBy,
      fieldList,
    };
  }

  async getBulkAssignPreview(options = {}) {
    const MAX_BULK_ASSIGN = 1000;
    const { page = 1, items = 25, q, fields } = options;
    const { fromClause, where, whereParams } = this._buildLeadListQuery(options);
    const unassignedWhere = `${where} AND l.assigned_to IS NULL`;

    const totalRow = await queryOne(
      `SELECT COUNT(*) AS total FROM ${fromClause} WHERE ${unassignedWhere}`,
      whereParams
    );
    const unassignedTotal = Number(totalRow?.total ?? 0);

    const pageResult = await paginate(fromClause, {
      page: parseInt(page, 10),
      items: parseInt(items, 10),
      where: unassignedWhere,
      whereParams,
      orderBy: 'l.created_at DESC',
      select: 'l.id',
    });

    return {
      unassignedTotal,
      unassignedFilteredPageCount: pageResult.results.length,
      selectedCap: MAX_BULK_ASSIGN,
      hasSearch: Boolean(String(q || '').trim()),
      searchFields: fields || '',
    };
  }

  async resolveBulkAssignIds({ scope = 'selected', ids = [], ...listOptions } = {}, options = {}) {
    const MAX_BULK_ASSIGN = 1000;

    if (scope === 'selected' || scope === 'unassigned_on_view') {
      return [...new Set((ids || []).map((id) => Number(id)).filter((id) => id > 0))].slice(
        0,
        MAX_BULK_ASSIGN
      );
    }

    const { fromClause, where, whereParams, orderBy } = this._buildLeadListQuery({
      ...listOptions,
      ...options,
    });
    const unassignedWhere = `${where} AND l.assigned_to IS NULL`;

    if (scope === 'unassigned_page') {
      const page = parseInt(listOptions.page, 10) || 1;
      const items = parseInt(listOptions.items, 10) || 25;
      const pageResult = await paginate(fromClause, {
        page,
        items,
        where: unassignedWhere,
        whereParams,
        orderBy: orderBy || 'l.created_at DESC',
        select: 'l.id',
      });
      return pageResult.results.map((row) => row.id).slice(0, MAX_BULK_ASSIGN);
    }

    const rows = await query(
      `SELECT l.id FROM ${fromClause} WHERE ${unassignedWhere} ORDER BY l.created_at DESC LIMIT ${MAX_BULK_ASSIGN}`,
      whereParams
    );
    return rows.map((row) => row.id);
  }

  async resolveBulkUnassignIds(
    { scope = 'selected', ids = [], salespersonId, ...listOptions } = {},
    options = {}
  ) {
    const MAX_BULK_UNASSIGN = 1000;

    if (scope === 'all_for_salesperson') {
      const spId = Number(salespersonId);
      if (!Number.isInteger(spId) || spId <= 0) {
        return [];
      }
      const rows = await query(
        `SELECT id FROM ${this.tableName}
         WHERE removed = FALSE AND assigned_to = ?
         ORDER BY updated_at DESC
         LIMIT ${MAX_BULK_UNASSIGN}`,
        [spId]
      );
      return rows.map((row) => row.id);
    }

    if (scope === 'selected' || scope === 'assigned_on_view') {
      return [...new Set((ids || []).map((id) => Number(id)).filter((id) => id > 0))].slice(
        0,
        MAX_BULK_UNASSIGN
      );
    }

    const { fromClause, where, whereParams, orderBy } = this._buildLeadListQuery({
      ...listOptions,
      ...options,
    });
    const assignedWhere = `${where} AND l.assigned_to IS NOT NULL`;

    if (scope === 'assigned_page') {
      const page = parseInt(listOptions.page, 10) || 1;
      const items = parseInt(listOptions.items, 10) || 25;
      const pageResult = await paginate(fromClause, {
        page,
        items,
        where: assignedWhere,
        whereParams,
        orderBy: orderBy || 'l.updated_at DESC',
        select: 'l.id',
      });
      return pageResult.results.map((row) => row.id).slice(0, MAX_BULK_UNASSIGN);
    }

    const rows = await query(
      `SELECT l.id FROM ${fromClause} WHERE ${assignedWhere} ORDER BY l.updated_at DESC LIMIT ${MAX_BULK_UNASSIGN}`,
      whereParams
    );
    return rows.map((row) => row.id);
  }

  async bulkUnassign(ids = [], options = {}) {
    const MAX_BULK_UNASSIGN = 1000;
    const admin = options?.admin;
    if (!admin || !['admin', 'owner'].includes(admin.role)) {
      throw new Error('Only admins can unassign leads from a salesperson');
    }

    const restrictSalespersonId =
      options.salespersonId != null && options.salespersonId !== ''
        ? Number(options.salespersonId)
        : null;

    const uniqueIds = [...new Set((ids || []).map((id) => Number(id)).filter((id) => id > 0))].slice(
      0,
      MAX_BULK_UNASSIGN
    );

    if (!uniqueIds.length) {
      return { updatedCount: 0, skippedCount: 0, skipped: [], requestedCount: 0 };
    }

    const placeholders = uniqueIds.map(() => '?').join(', ');
    const rows = await query(
      `SELECT id, assigned_to FROM ${this.tableName}
       WHERE removed = FALSE AND id IN (${placeholders})`,
      uniqueIds
    );

    const unassignableIds = [];
    const skipped = [];

    for (const row of rows) {
      const currentAssignee = row.assigned_to ? Number(row.assigned_to) : null;
      if (!currentAssignee) {
        skipped.push({ id: row.id, reason: 'Lead is not assigned' });
        continue;
      }
      if (
        restrictSalespersonId &&
        Number.isInteger(restrictSalespersonId) &&
        currentAssignee !== restrictSalespersonId
      ) {
        skipped.push({ id: row.id, reason: 'Lead is assigned to another salesperson' });
        continue;
      }
      unassignableIds.push(row.id);
    }

    if (!unassignableIds.length) {
      return {
        updatedCount: 0,
        skippedCount: skipped.length,
        skipped,
        requestedCount: uniqueIds.length,
      };
    }

    const updatePlaceholders = unassignableIds.map(() => '?').join(', ');
    const updateParams = [...unassignableIds];
    let updateSql = `UPDATE ${this.tableName}
       SET assigned_to = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id IN (${updatePlaceholders}) AND assigned_to IS NOT NULL`;

    if (restrictSalespersonId && Number.isInteger(restrictSalespersonId)) {
      updateSql += ' AND assigned_to = ?';
      updateParams.push(restrictSalespersonId);
    }

    await query(updateSql, updateParams);

    return {
      updatedCount: unassignableIds.length,
      skippedCount: skipped.length,
      skipped,
      requestedCount: uniqueIds.length,
    };
  }

  buildSalespersonReportCsv(report = {}) {
    const esc = (value) => {
      const text = value === null || value === undefined ? '' : String(value);
      if (/[",\n\r]/.test(text)) {
        return `"${text.replace(/"/g, '""')}"`;
      }
      return text;
    };
    const row = (section, metric, value) =>
      [esc(section), esc(metric), esc(value)].join(',');

    const sp = report.salesperson || {};
    const metrics = report.metrics || {};
    const daily = report.dailyDisposition || {};
    const aging = report.leadAging || {};
    const compliance = report.followUpCompliance || {};
    const summary = report.summary || {};

    const lines = [
      row('Report', 'Type', 'Salesperson Performance'),
      row('Report', 'Generated at', new Date().toISOString()),
      row('Salesperson', 'ID', sp.salespersonCode || sp.id || ''),
      row('Salesperson', 'Name', sp.name || ''),
      row('Salesperson', 'Email', sp.email || ''),
      row('Summary', 'Total assigned leads', summary.totalAssignedLeads ?? ''),
      row('Summary', 'Hot leads', summary.hotLeads ?? ''),
      row('Summary', 'Callback leads', summary.callbackLeads ?? ''),
      row('Summary', 'Booked leads', summary.bookedLeads ?? ''),
      row('Summary', 'Closed leads', summary.closedLeads ?? ''),
      row('Summary', 'Conversion rate (%)', summary.conversionRate ?? ''),
      row('Summary', 'Leads this week', summary.leadsThisWeek ?? ''),
      row('Summary', 'Overdue follow-ups', summary.overdueFollowups ?? ''),
      row('Summary', 'Total calls (all time)', summary.totalCalls ?? metrics.totalCalls ?? 0),
      row('Summary', 'Unique leads called (all time)', summary.uniqueLeadsCalled ?? ''),
      row('Summary', 'Calls on report date', summary.callsToday ?? daily.callsMade ?? 0),
      row('Summary', 'Calls last 7 days', summary.callsLast7Days ?? ''),
      '',
      row('Call activity (all time)', 'Total calls', report.callActivity?.allTime?.totalCalls ?? metrics.totalCalls ?? 0),
      row('Call activity (all time)', 'Unique leads called', report.callActivity?.allTime?.uniqueLeads ?? ''),
      row('Call activity (all time)', 'Connected calls', report.callActivity?.allTime?.connectedCalls ?? metrics.connectedCalls ?? 0),
      row('Call activity (all time)', 'Not connected', report.callActivity?.allTime?.notConnectedCalls ?? metrics.notConnectedCalls ?? 0),
      row(
        'Call activity (selected date)',
        'Date',
        report.callActivity?.onSelectedDate?.date ?? daily.date ?? ''
      ),
      row(
        'Call activity (selected date)',
        'Calls on date',
        report.callActivity?.onSelectedDate?.totalCalls ?? daily.callsMade ?? 0
      ),
      row(
        'Call activity (selected date)',
        'Unique leads on date',
        report.callActivity?.onSelectedDate?.uniqueLeads ?? ''
      ),
      row('Call activity (last 7 days)', 'Total calls', report.callActivity?.last7Days?.totalCalls ?? ''),
      '',
      row('Overall metrics', 'Total calls', metrics.totalCalls ?? 0),
      row('Overall metrics', 'Connected calls', metrics.connectedCalls ?? 0),
      row('Overall metrics', 'Not connected calls', metrics.notConnectedCalls ?? 0),
      row('Overall metrics', 'Interested responses', metrics.interestedResponses ?? 0),
      row('Overall metrics', 'Callback requests', metrics.callbackRequests ?? 0),
      row('Overall metrics', 'Site visits scheduled', metrics.siteVisitsScheduled ?? 0),
      row('Overall metrics', 'Bookings', metrics.bookings ?? 0),
      row('Overall metrics', 'Lost leads', metrics.lostLeads ?? 0),
      '',
      row('Daily disposition', 'Date', daily.date || ''),
      row('Daily disposition', 'Assigned today', daily.assignedToday ?? 0),
      row('Daily disposition', 'Calls made', daily.callsMade ?? 0),
      row('Daily disposition', 'Connected', daily.connected ?? 0),
      row('Daily disposition', 'Not connected', daily.notConnected ?? 0),
      row('Daily disposition', 'Interested responses', daily.interestedResponses ?? 0),
      row('Daily disposition', 'Follow-ups created', daily.followupsCreated ?? 0),
      row('Daily disposition', 'Site visits scheduled', daily.siteVisitsScheduled ?? 0),
      row('Daily disposition', 'Bookings done', daily.bookingsDone ?? 0),
      row('Daily disposition', 'Lost leads', daily.lostLeads ?? 0),
      row('Daily disposition', 'Pending follow-ups', daily.pendingFollowups ?? 0),
      '',
      row('Lead aging', '0-1 days', aging.age0to1 ?? 0),
      row('Lead aging', '2-3 days', aging.age2to3 ?? 0),
      row('Lead aging', '4-7 days', aging.age4to7 ?? 0),
      row('Lead aging', '8+ days', aging.age8Plus ?? 0),
      '',
      row('Follow-up compliance', 'Due today', compliance.followupsDueToday ?? 0),
      row('Follow-up compliance', 'Completed', compliance.followupsCompleted ?? 0),
      row('Follow-up compliance', 'Missed', compliance.followupsMissed ?? 0),
      row('Follow-up compliance', 'Average delay (days)', compliance.averageDelayTimeDays ?? 0),
      row('Follow-up compliance', 'Overdue follow-ups', compliance.overdueFollowups ?? 0),
    ];

    return `\uFEFF${lines.join('\r\n')}`;
  }

  async list(options = {}) {
    const { page = 1, items = 10 } = options;
    const { fromClause, where, whereParams, orderBy } = this._buildLeadListQuery(options);

    const result = await paginate(fromClause, {
      page: parseInt(page, 10),
      items: parseInt(items, 10),
      where,
      whereParams,
      orderBy,
      select: 'l.*',
    });
    result.results = await this._enrichLeads(result.results);
    return result;
  }

  async listAll(where = 'removed = FALSE', params = [], options = {}) {
    let finalWhere = where;
    const finalParams = [...params];

    const rbacOptions = this._applyRBAC(options);
    if (rbacOptions.authWhere) {
      finalWhere += ` AND ${rbacOptions.authWhere}`;
      finalParams.push(...(rbacOptions.authParams || []));
    }

    const sql = `SELECT * FROM ${this.tableName} WHERE ${finalWhere} ORDER BY dispo = 'Hot' DESC, created_at DESC`;
    const result = await query(sql, finalParams);
    return this._enrichLeads(result);
  }

  async search(options = {}) {
    const { q, fields = '' } = options;
    const fieldList = fields
      .split(',')
      .map((field) => field.trim())
      .filter(Boolean);
    const includesSalespersonSearch = fieldList.includes('salesperson');

    if (q && includesSalespersonSearch) {
      const rbacOptions = this._applyRBAC(options);
      const authWhere = rbacOptions.authWhere || null;
      const authParams = rbacOptions.authParams || [];
      let where = 'l.removed = FALSE';
      const params = [];

      if (authWhere) {
        const scopedAuthWhere = authWhere
          .replace(/\bassigned_to\b/g, 'l.assigned_to')
          .replace(/\bcreated_by\b/g, 'l.created_by')
          .replace(/\bremoved\b/g, 'l.removed');
        where += ` AND ${scopedAuthWhere}`;
        params.push(...authParams);
      }

      const searchConditions = [];
      for (const field of fieldList) {
        if (field === 'salesperson') {
          searchConditions.push(
            `(a.salesperson_code LIKE ? OR a.name LIKE ? OR a.surname LIKE ? OR CONCAT(COALESCE(a.name, ''), ' ', COALESCE(a.surname, '')) LIKE ?)`
          );
          params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
        } else {
          searchConditions.push(`l.${field} LIKE ?`);
          params.push(`%${q}%`);
        }
      }

      where += ` AND (${searchConditions.join(' OR ')})`;
      const rows = await query(
        `SELECT l.* FROM ${this.tableName} l
         LEFT JOIN admins a ON a.id = l.assigned_to
         WHERE ${where}
         ORDER BY l.created_at DESC
         LIMIT 20`,
        params
      );
      return this._enrichLeads(rows);
    }

    return super.search(this._applyRBAC(options));
  }

  async filter(filterField, filterValue, options = {}) {
    return super.filter(filterField, filterValue, this._applyRBAC(options));
  }

  async findById(id, options = {}) {
    const lead = await super.findById(id);
    if (!lead) return null;

    const admin = options?.admin;
    if (admin && admin.role === 'employee') {
      if (lead.assigned_to !== admin.id && lead.created_by !== admin.id) {
        return null; // unauthorized
      }
    }

    if (lead.assigned_to) {
      const adminData = await queryOne(
        'SELECT id, name, surname, salesperson_code FROM admins WHERE id = ?',
        [lead.assigned_to]
      );
      lead.assigned_to = adminData;
    }

    if (options.includeTimeline) {
      await this._attachTimeline(lead);
    }

    return lead;
  }

  _buildRbacWhere(options = {}) {
    const rbac = this._applyRBAC(options);
    let where = 'removed = FALSE';
    const params = [];
    if (rbac.authWhere) {
      where += ` AND ${rbac.authWhere}`;
      params.push(...(rbac.authParams || []));
    }
    return { where, params };
  }

  _funnelKeyFromStage(stage) {
    const map = {
      'New Lead': 'new',
      Contacted: 'contacted',
      Qualified: 'interested',
      'Site Visit': 'siteVisit',
      Negotiation: 'negotiation',
      Booked: 'booked',
      Closed: 'closed',
    };
    return map[stage] || 'new';
  }

  /** Lightweight feed for header notifications (hot / callback leads only). */
  async getNotificationFeed(options = {}) {
    const { where, params } = this._buildRbacWhere(options);
    const sql = `
      SELECT * FROM ${this.tableName}
      WHERE ${where}
        AND (dispo IN ('Hot', 'Callback') OR (dispo = 'Hot' AND pipeline_stage NOT IN ('Booked', 'Closed')))
      ORDER BY dispo = 'Hot' DESC, updated_at DESC
      LIMIT 30
    `;
    const rows = await query(sql, params);
    return this._enrichLeads(rows);
  }

  /** Aggregated dashboard metrics without loading the full leads table. */
  async getDashboardStats(options = {}) {
    const { where, params } = this._buildRbacWhere(options);

    const [summary] = await query(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS todays,
        SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) AS current_week,
        SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
          AND created_at < DATE_SUB(CURDATE(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) AS previous_week,
        SUM(CASE WHEN pipeline_stage = 'Booked' THEN 1 ELSE 0 END) AS booked,
        SUM(CASE WHEN pipeline_stage = 'Closed' THEN 1 ELSE 0 END) AS closed,
        SUM(CASE WHEN dispo = 'Hot' OR pipeline_stage IN ('Site Visit', 'Negotiation') THEN 1 ELSE 0 END) AS hot_count,
        SUM(CASE WHEN dispo IN ('Hot', 'Callback') OR pipeline_stage IN ('Site Visit', 'Negotiation', 'Booked') THEN 1 ELSE 0 END) AS high_intent_count,
        SUM(CASE WHEN dispo IN ('Callback', 'Hot') AND pipeline_stage NOT IN ('Booked', 'Closed') THEN 1 ELSE 0 END) AS follow_ups_due,
        SUM(CASE WHEN dispo IN ('Callback', 'Hot')
          AND pipeline_stage NOT IN ('Booked', 'Closed')
          AND updated_at <= DATE_SUB(NOW(), INTERVAL 2 DAY) THEN 1 ELSE 0 END) AS overdue_followups,
        SUM(CASE WHEN DATE(updated_at) = CURDATE()
          AND (dispo = 'Warm' OR pipeline_stage IN ('Site Visit', 'Negotiation', 'Booked', 'Closed')) THEN 1 ELSE 0 END) AS completed_followups_today
      FROM ${this.tableName} WHERE ${where}`,
      params
    );

    const stageRows = await query(
      `SELECT pipeline_stage, COUNT(*) AS cnt FROM ${this.tableName} WHERE ${where} GROUP BY pipeline_stage`,
      params
    );

    const stageCounts = {};
    for (const row of stageRows) {
      const key = this._funnelKeyFromStage(row.pipeline_stage);
      stageCounts[key] = (stageCounts[key] || 0) + Number(row.cnt);
    }

    const recentLeads = await query(
      `SELECT id, firstName, lastName, email, phone, source, pipeline_stage, dispo, assigned_to, created_at, updated_at
       FROM ${this.tableName} WHERE ${where} ORDER BY created_at DESC LIMIT 200`,
      params
    );
    const funnelSamples = {};
    for (const lead of recentLeads) {
      const key = this._funnelKeyFromStage(lead.pipeline_stage);
      if (!funnelSamples[key]) funnelSamples[key] = [];
      if (funnelSamples[key].length < 4) funnelSamples[key].push(lead);
    }

    const leadWhere = where
      .replace(/\bremoved\b/g, 'l.removed')
      .replace(/\bassigned_to\b/g, 'l.assigned_to')
      .replace(/\bcreated_by\b/g, 'l.created_by');

    const topCloser = await queryOne(
      `SELECT a.name, a.surname, COUNT(*) AS wins
       FROM ${this.tableName} l
       LEFT JOIN admins a ON a.id = l.assigned_to
       WHERE ${leadWhere}
         AND l.pipeline_stage IN ('Booked', 'Closed')
       GROUP BY l.assigned_to, a.name, a.surname
       ORDER BY wins DESC
       LIMIT 1`,
      params
    );

    const bestSalesperson = topCloser
      ? [topCloser.name, topCloser.surname].filter(Boolean).join(' ').trim()
      : 'No closed deals yet';

    let callStats = { total_calls: 0, calls_today: 0 };
    if (options.admin) {
      if (options.admin.role === 'employee') {
        const [row] = await query(
          `SELECT
             COUNT(*) AS total_calls,
             SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS calls_today
           FROM lead_dispo_logs
           WHERE user_id = ?`,
          [options.admin.id]
        );
        if (row) {
          callStats.total_calls = Number(row.total_calls) || 0;
          callStats.calls_today = Number(row.calls_today) || 0;
        }
      } else {
        const [row] = await query(
          `SELECT
             COUNT(*) AS total_calls,
             SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS calls_today
           FROM lead_dispo_logs`
        );
        if (row) {
          callStats.total_calls = Number(row.total_calls) || 0;
          callStats.calls_today = Number(row.calls_today) || 0;
        }
      }
    }

    return {
      summary: {
        ...summary,
        overdue_followups: Number(summary.overdue_followups) || 0,
        best_salesperson: bestSalesperson,
        total_calls: callStats.total_calls,
        calls_today: callStats.calls_today,
      },
      stageCounts,
      funnelSamples,
    };
  }

  /**
   * Call counts for one salesperson from disposition logs (each logged dispo change = 1 call).
   * @param {number} userId
   * @param {{ date?: string, sinceDays?: number }} scope
   */
  async _getSalespersonCallCounts(userId, scope = {}) {
    const id = Number(userId);
    if (!Number.isInteger(id) || id <= 0) {
      return {
        totalCalls: 0,
        uniqueLeads: 0,
        connectedCalls: 0,
        notConnectedCalls: 0,
        interestedResponses: 0,
      };
    }

    let dateClause = '';
    const params = [id];
    if (scope.date && /^\d{4}-\d{2}-\d{2}$/.test(scope.date)) {
      dateClause = ' AND DATE(ldl.created_at) = ?';
      params.push(scope.date);
    } else if (scope.sinceDays) {
      dateClause = ' AND ldl.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)';
      params.push(Number(scope.sinceDays) || 7);
    }

    const row = await queryOne(
      `SELECT
        COUNT(*) AS total_calls,
        COUNT(DISTINCT ldl.lead_id) AS unique_leads,
        SUM(
          CASE
            WHEN ldl.new_dispo IN ('NOT PICKUP', 'BUSY', 'Wrong Number', 'DND', 'LANGUAGE ISSUE')
            THEN 1 ELSE 0
          END
        ) AS not_connected_calls,
        SUM(
          CASE
            WHEN ldl.new_dispo IN ('Hot', 'Warm', 'INTRESTED') THEN 1 ELSE 0
          END
        ) AS interested_responses
      FROM lead_dispo_logs ldl
      WHERE ldl.user_id = ?${dateClause}`,
      params
    );

    const totalCalls = Number(row?.total_calls) || 0;
    const notConnectedCalls = Number(row?.not_connected_calls) || 0;

    return {
      totalCalls,
      uniqueLeads: Number(row?.unique_leads) || 0,
      connectedCalls: Math.max(0, totalCalls - notConnectedCalls),
      notConnectedCalls,
      interestedResponses: Number(row?.interested_responses) || 0,
    };
  }

  /** Per-salesperson lead metrics for the Reports section. */
  async getSalespersonReports(options = {}) {
    const admin = options?.admin;
    const isEmployee = admin?.role === 'employee';

    let salespersonFilter = '';
    const spParams = [];
    if (isEmployee) {
      salespersonFilter = ' AND a.id = ?';
      spParams.push(admin.id);
    }

    const rows = await query(
      `SELECT
        a.id AS salesperson_id,
        a.salesperson_code,
        a.name,
        a.surname,
        a.email,
        a.phone,
        a.enabled,
        COUNT(l.id) AS total_leads,
        SUM(CASE WHEN l.dispo = 'Hot' THEN 1 ELSE 0 END) AS hot_leads,
        SUM(CASE WHEN l.dispo IN ('Callback', 'CALL BACK') THEN 1 ELSE 0 END) AS callback_leads,
        SUM(CASE WHEN l.pipeline_stage = 'Booked' THEN 1 ELSE 0 END) AS booked_leads,
        SUM(CASE WHEN l.pipeline_stage = 'Closed' THEN 1 ELSE 0 END) AS closed_leads,
        SUM(CASE WHEN l.pipeline_stage IN ('Booked', 'Closed') THEN 1 ELSE 0 END) AS won_leads,
        SUM(CASE WHEN DATE(l.created_at) = CURDATE() THEN 1 ELSE 0 END) AS leads_today,
        SUM(CASE WHEN l.created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) AS leads_this_week,
        SUM(CASE WHEN l.dispo IN ('Callback', 'Hot', 'CALL BACK')
          AND l.pipeline_stage NOT IN ('Booked', 'Closed')
          AND l.updated_at <= DATE_SUB(NOW(), INTERVAL 2 DAY) THEN 1 ELSE 0 END) AS overdue_followups,
        COALESCE(call_stats.total_calls, 0) AS total_calls,
        COALESCE(call_stats.unique_leads_called, 0) AS unique_leads_called,
        COALESCE(call_stats.calls_today, 0) AS calls_today
      FROM admins a
      LEFT JOIN leads l ON l.assigned_to = a.id AND l.removed = FALSE
      LEFT JOIN (
        SELECT
          user_id,
          COUNT(*) AS total_calls,
          COUNT(DISTINCT lead_id) AS unique_leads_called,
          SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS calls_today
        FROM lead_dispo_logs
        WHERE user_id IS NOT NULL
        GROUP BY user_id
      ) call_stats ON call_stats.user_id = a.id
      WHERE a.role = 'employee' AND a.removed = FALSE${salespersonFilter}
      GROUP BY
        a.id, a.salesperson_code, a.name, a.surname, a.email, a.phone, a.enabled,
        call_stats.total_calls, call_stats.unique_leads_called, call_stats.calls_today
      ORDER BY a.salesperson_code ASC, a.name ASC, a.surname ASC`,
      spParams
    );

    let unassignedLeads = 0;
    if (!isEmployee) {
      const unassignedRow = await queryOne(
        `SELECT COUNT(*) AS total FROM ${this.tableName} WHERE removed = FALSE AND assigned_to IS NULL`
      );
      unassignedLeads = Number(unassignedRow?.total ?? 0);
    }

    const salespeople = rows.map((row) => {
      const totalLeads = Number(row.total_leads) || 0;
      const wonLeads = Number(row.won_leads) || 0;
      return {
        id: row.salesperson_id,
        salespersonCode: row.salesperson_code || '',
        name: [row.name, row.surname].filter(Boolean).join(' ').trim() || row.email || '—',
        email: row.email || '',
        phone: row.phone || '',
        enabled: Boolean(row.enabled),
        totalLeads,
        hotLeads: Number(row.hot_leads) || 0,
        callbackLeads: Number(row.callback_leads) || 0,
        bookedLeads: Number(row.booked_leads) || 0,
        closedLeads: Number(row.closed_leads) || 0,
        wonLeads,
        leadsToday: Number(row.leads_today) || 0,
        leadsThisWeek: Number(row.leads_this_week) || 0,
        overdueFollowups: Number(row.overdue_followups) || 0,
        totalCalls: Number(row.total_calls) || 0,
        uniqueLeadsCalled: Number(row.unique_leads_called) || 0,
        callsToday: Number(row.calls_today) || 0,
        conversionRate: totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 1000) / 10 : 0,
      };
    });

    const totals = salespeople.reduce(
      (acc, row) => ({
        totalLeads: acc.totalLeads + row.totalLeads,
        hotLeads: acc.hotLeads + row.hotLeads,
        callbackLeads: acc.callbackLeads + row.callbackLeads,
        bookedLeads: acc.bookedLeads + row.bookedLeads,
        closedLeads: acc.closedLeads + row.closedLeads,
        wonLeads: acc.wonLeads + row.wonLeads,
        leadsToday: acc.leadsToday + row.leadsToday,
        leadsThisWeek: acc.leadsThisWeek + row.leadsThisWeek,
        overdueFollowups: acc.overdueFollowups + row.overdueFollowups,
        totalCalls: acc.totalCalls + row.totalCalls,
        callsToday: acc.callsToday + row.callsToday,
      }),
      {
        totalLeads: 0,
        hotLeads: 0,
        callbackLeads: 0,
        bookedLeads: 0,
        closedLeads: 0,
        wonLeads: 0,
        leadsToday: 0,
        leadsThisWeek: 0,
        overdueFollowups: 0,
        totalCalls: 0,
        callsToday: 0,
      }
    );

    return {
      generatedAt: new Date().toISOString(),
      scope: isEmployee ? 'self' : 'team',
      unassignedLeads,
      totals,
      salespeople,
    };
  }

  /** Detailed single-salesperson metrics for reports drill-down. */
  async getSalespersonDetailMetrics(salespersonId, options = {}) {
    const admin = options?.admin;
    const id = Number(salespersonId);
    if (!Number.isInteger(id) || id <= 0) {
      throw new Error('Valid salesperson ID is required');
    }

    if (admin?.role === 'employee' && Number(admin.id) !== id) {
      throw new Error('You are not allowed to view this salesperson report');
    }

    const salesperson = await queryOne(
      `SELECT id, salesperson_code, name, surname, email
       FROM admins
       WHERE id = ? AND role = 'employee' AND removed = FALSE`,
      [id]
    );

    if (!salesperson) {
      throw new Error('Salesperson not found');
    }

    const reportDate =
      typeof options?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(options.date)
        ? options.date
        : new Date().toISOString().slice(0, 10);

    const [allTimeCalls, onDateCalls, weekCalls] = await Promise.all([
      this._getSalespersonCallCounts(id),
      this._getSalespersonCallCounts(id, { date: reportDate }),
      this._getSalespersonCallCounts(id, { sinceDays: 7 }),
    ]);

    const totalCalls = allTimeCalls.totalCalls;
    const notConnectedCalls = allTimeCalls.notConnectedCalls;
    const connectedCalls = allTimeCalls.connectedCalls;

    const outcomeStats = await queryOne(
      `SELECT
        SUM(CASE WHEN ldl.new_dispo IN ('Callback', 'CALL BACK') THEN 1 ELSE 0 END) AS callback_requests,
        (SELECT COUNT(*)
         FROM lead_pipeline_logs lpl
         WHERE lpl.user_id = ? AND lpl.new_stage = 'Site Visit') AS site_visits_scheduled,
        (SELECT COUNT(*)
         FROM lead_pipeline_logs lpl
         WHERE lpl.user_id = ? AND lpl.new_stage = 'Booked') AS bookings,
        SUM(
          CASE
            WHEN ldl.new_dispo IN ('Not Interested', 'NOT INTRESTED', 'DND', 'SCRAP') THEN 1 ELSE 0
          END
        ) AS lost_leads
      FROM lead_dispo_logs ldl
      WHERE ldl.user_id = ?`,
      [id, id, id]
    );

    const daily = await queryOne(
      `SELECT
        (SELECT COUNT(*)
         FROM ${this.tableName} l
         WHERE l.removed = FALSE
           AND l.assigned_to = ?
           AND DATE(l.created_at) = ?) AS assigned_today,

        (SELECT COUNT(*)
         FROM lead_dispo_logs ldl
         WHERE ldl.user_id = ?
           AND DATE(ldl.created_at) = ?) AS calls_made,

        (SELECT COUNT(*)
         FROM lead_dispo_logs ldl
         WHERE ldl.user_id = ?
           AND DATE(ldl.created_at) = ?
           AND ldl.new_dispo IN ('NOT PICKUP', 'BUSY', 'Wrong Number', 'DND', 'LANGUAGE ISSUE')) AS not_connected_calls,

        (SELECT COUNT(*)
         FROM lead_dispo_logs ldl
         WHERE ldl.user_id = ?
           AND DATE(ldl.created_at) = ?
           AND ldl.new_dispo IN ('Hot', 'Warm', 'INTRESTED')) AS interested_responses,

        (SELECT COUNT(*)
         FROM lead_dispo_logs ldl
         WHERE ldl.user_id = ?
           AND DATE(ldl.created_at) = ?
           AND ldl.new_dispo IN ('Callback', 'CALL BACK')) AS followups_created,

        (SELECT COUNT(*)
         FROM lead_pipeline_logs lpl
         WHERE lpl.user_id = ?
           AND DATE(lpl.created_at) = ?
           AND lpl.new_stage = 'Site Visit') AS site_visits_scheduled,

        (SELECT COUNT(*)
         FROM lead_pipeline_logs lpl
         WHERE lpl.user_id = ?
           AND DATE(lpl.created_at) = ?
           AND lpl.new_stage = 'Booked') AS bookings_done,

        (SELECT COUNT(*)
         FROM lead_dispo_logs ldl
         WHERE ldl.user_id = ?
           AND DATE(ldl.created_at) = ?
           AND ldl.new_dispo IN ('Not Interested', 'NOT INTRESTED', 'DND', 'SCRAP')) AS lost_leads,

        (SELECT COUNT(*)
         FROM ${this.tableName} l
         WHERE l.removed = FALSE
           AND l.assigned_to = ?
           AND l.dispo IN ('Callback', 'CALL BACK')
           AND l.pipeline_stage NOT IN ('Booked', 'Closed')) AS pending_followups`,
      [
        id,
        reportDate,
        id,
        reportDate,
        id,
        reportDate,
        id,
        reportDate,
        id,
        reportDate,
        id,
        reportDate,
        id,
        reportDate,
        id,
        reportDate,
        id,
      ]
    );

    const callsMade = onDateCalls.totalCalls;
    const dailyNotConnected = onDateCalls.notConnectedCalls;
    const dailyConnected = onDateCalls.connectedCalls;

    const aging = await queryOne(
      `SELECT
        SUM(CASE WHEN DATEDIFF(CURDATE(), DATE(l.updated_at)) BETWEEN 0 AND 1 THEN 1 ELSE 0 END) AS age_0_1,
        SUM(CASE WHEN DATEDIFF(CURDATE(), DATE(l.updated_at)) BETWEEN 2 AND 3 THEN 1 ELSE 0 END) AS age_2_3,
        SUM(CASE WHEN DATEDIFF(CURDATE(), DATE(l.updated_at)) BETWEEN 4 AND 7 THEN 1 ELSE 0 END) AS age_4_7,
        SUM(CASE WHEN DATEDIFF(CURDATE(), DATE(l.updated_at)) >= 8 THEN 1 ELSE 0 END) AS age_8_plus
      FROM ${this.tableName} l
      WHERE l.removed = FALSE
        AND l.assigned_to = ?
        AND l.pipeline_stage NOT IN ('Booked', 'Closed')`,
      [id]
    );

    const compliance = await queryOne(
      `SELECT
        SUM(
          CASE
            WHEN l.dispo IN ('Callback', 'CALL BACK', 'Hot')
              AND l.pipeline_stage NOT IN ('Booked', 'Closed')
              AND DATE(l.updated_at) <= ?
            THEN 1 ELSE 0
          END
        ) AS due_today,
        SUM(
          CASE
            WHEN l.dispo IN ('Callback', 'CALL BACK', 'Hot')
              AND l.pipeline_stage NOT IN ('Booked', 'Closed')
              AND DATE(l.updated_at) < ?
            THEN 1 ELSE 0
          END
        ) AS missed,
        SUM(
          CASE
            WHEN l.dispo IN ('Callback', 'CALL BACK', 'Hot')
              AND l.pipeline_stage NOT IN ('Booked', 'Closed')
              AND l.updated_at <= DATE_SUB(CONCAT(?, ' 23:59:59'), INTERVAL 2 DAY)
            THEN 1 ELSE 0
          END
        ) AS overdue_followups,
        AVG(
          CASE
            WHEN l.dispo IN ('Callback', 'CALL BACK', 'Hot')
              AND l.pipeline_stage NOT IN ('Booked', 'Closed')
              AND DATE(l.updated_at) < ?
            THEN DATEDIFF(?, DATE(l.updated_at))
            ELSE NULL
          END
        ) AS avg_delay_days
      FROM ${this.tableName} l
      WHERE l.removed = FALSE
        AND l.assigned_to = ?`,
      [reportDate, reportDate, reportDate, reportDate, reportDate, id]
    );

    const followupsCompletedRow = await queryOne(
      `SELECT COUNT(DISTINCT ldl.lead_id) AS completed
       FROM lead_dispo_logs ldl
       INNER JOIN ${this.tableName} l ON l.id = ldl.lead_id
       WHERE l.removed = FALSE
         AND l.assigned_to = ?
         AND ldl.user_id = ?
         AND DATE(ldl.created_at) = ?
         AND (ldl.old_dispo IN ('Callback', 'CALL BACK', 'Hot') OR ldl.new_dispo NOT IN ('Callback', 'CALL BACK', 'Hot'))`,
      [id, id, reportDate]
    );

    const assignedSummary = await queryOne(
      `SELECT
        COUNT(*) AS total_assigned,
        SUM(CASE WHEN l.dispo = 'Hot' THEN 1 ELSE 0 END) AS hot_leads,
        SUM(CASE WHEN l.dispo IN ('Callback', 'CALL BACK') THEN 1 ELSE 0 END) AS callback_leads,
        SUM(CASE WHEN l.pipeline_stage = 'Booked' THEN 1 ELSE 0 END) AS booked_leads,
        SUM(CASE WHEN l.pipeline_stage = 'Closed' THEN 1 ELSE 0 END) AS closed_leads,
        SUM(CASE WHEN l.pipeline_stage IN ('Booked', 'Closed') THEN 1 ELSE 0 END) AS won_leads,
        SUM(CASE WHEN l.created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY) THEN 1 ELSE 0 END) AS leads_this_week,
        SUM(CASE WHEN l.dispo IN ('Callback', 'Hot', 'CALL BACK')
          AND l.pipeline_stage NOT IN ('Booked', 'Closed')
          AND l.updated_at <= DATE_SUB(NOW(), INTERVAL 2 DAY) THEN 1 ELSE 0 END) AS overdue_followups
      FROM ${this.tableName} l
      WHERE l.removed = FALSE AND l.assigned_to = ?`,
      [id]
    );

    const totalAssignedLeads = Number(assignedSummary?.total_assigned) || 0;
    const wonLeads = Number(assignedSummary?.won_leads) || 0;

    return {
      salesperson: {
        id: salesperson.id,
        salespersonCode: salesperson.salesperson_code || '',
        name:
          [salesperson.name, salesperson.surname].filter(Boolean).join(' ').trim() ||
          salesperson.email ||
          '—',
        email: salesperson.email || '',
      },
      callActivity: {
        source: 'lead_dispo_logs',
        description:
          'Each call is counted when this salesperson saves a new disposition on a lead.',
        allTime: allTimeCalls,
        onSelectedDate: { date: reportDate, ...onDateCalls },
        last7Days: weekCalls,
      },
      metrics: {
        totalCalls,
        connectedCalls,
        notConnectedCalls,
        interestedResponses: allTimeCalls.interestedResponses,
        callbackRequests: Number(outcomeStats?.callback_requests) || 0,
        siteVisitsScheduled: Number(outcomeStats?.site_visits_scheduled) || 0,
        bookings: Number(outcomeStats?.bookings) || 0,
        lostLeads: Number(outcomeStats?.lost_leads) || 0,
      },
      dailyDisposition: {
        date: reportDate,
        assignedToday: Number(daily?.assigned_today) || 0,
        callsMade,
        connected: dailyConnected,
        notConnected: dailyNotConnected,
        interestedResponses: onDateCalls.interestedResponses,
        followupsCreated: Number(daily?.followups_created) || 0,
        siteVisitsScheduled: Number(daily?.site_visits_scheduled) || 0,
        bookingsDone: Number(daily?.bookings_done) || 0,
        lostLeads: Number(daily?.lost_leads) || 0,
        pendingFollowups: Number(daily?.pending_followups) || 0,
      },
      leadAging: {
        age0to1: Number(aging?.age_0_1) || 0,
        age2to3: Number(aging?.age_2_3) || 0,
        age4to7: Number(aging?.age_4_7) || 0,
        age8Plus: Number(aging?.age_8_plus) || 0,
      },
      followUpCompliance: {
        followupsDueToday: Number(compliance?.due_today) || 0,
        followupsCompleted: Number(followupsCompletedRow?.completed) || 0,
        followupsMissed: Number(compliance?.missed) || 0,
        averageDelayTimeDays: Math.round((Number(compliance?.avg_delay_days) || 0) * 10) / 10,
        overdueFollowups: Number(compliance?.overdue_followups) || 0,
      },
      summary: {
        totalAssignedLeads,
        hotLeads: Number(assignedSummary?.hot_leads) || 0,
        callbackLeads: Number(assignedSummary?.callback_leads) || 0,
        bookedLeads: Number(assignedSummary?.booked_leads) || 0,
        closedLeads: Number(assignedSummary?.closed_leads) || 0,
        wonLeads,
        leadsThisWeek: Number(assignedSummary?.leads_this_week) || 0,
        overdueFollowups: Number(assignedSummary?.overdue_followups) || 0,
        totalCalls,
        uniqueLeadsCalled: allTimeCalls.uniqueLeads,
        callsToday: onDateCalls.totalCalls,
        callsLast7Days: weekCalls.totalCalls,
        conversionRate:
          totalAssignedLeads > 0 ? Math.round((wonLeads / totalAssignedLeads) * 1000) / 10 : 0,
      },
    };
  }

  async create(data, options = {}) {
    const payload = { ...data };

    if (payload.salespersonEmail) {
      payload.assigned_to = await this._resolveAssignedSalespersonByEmail(payload.salespersonEmail);
      delete payload.salespersonEmail;
    } else if (payload.assigned_to !== undefined) {
      payload.assigned_to = await this._resolveAssignedSalespersonId(payload);
    }

    if (payload.assigned_to) {
      const duplicates = await this.findDuplicates({
        email: payload.email,
        phone: payload.phone,
      });
      for (const match of duplicates) {
        const otherAssignee = this._getAssignedToId(match);
        if (otherAssignee && otherAssignee !== payload.assigned_to) {
          throw new Error(
            'A lead with this email or phone is already assigned to another salesperson'
          );
        }
      }
    }

    if (!payload.pipeline_stage) {
      payload.pipeline_stage = 'New Lead';
    }
    payload.pipeline_stage = this._normalizePipelineStage(payload.pipeline_stage);
    payload.status = this._syncStatusFromPipeline(payload.pipeline_stage, payload.dispo);

    return super.create(payload);
  }

  async updateById(id, data, options = {}) {
    const existing = await super.findById(id);
    if (!existing) return null;

    const rbacLead = await this.findById(id, options);
    if (!rbacLead) return null;

    const payload = { ...data };

    if (payload.salespersonEmail) {
      payload.assigned_to = await this._resolveAssignedSalespersonByEmail(payload.salespersonEmail);
      delete payload.salespersonEmail;
    } else if (payload.assigned_to !== undefined) {
      payload.assigned_to = await this._resolveAssignedSalespersonId(payload);
    }

    if (payload.assigned_to !== undefined) {
      this._assertLeadAssignmentChange(existing, payload.assigned_to, options);
    }

    if (payload.pipeline_stage && payload.pipeline_stage !== existing.pipeline_stage) {
      await query(
        'INSERT INTO lead_pipeline_logs (lead_id, old_stage, new_stage, user_id) VALUES (?, ?, ?, ?)',
        [id, existing.pipeline_stage || 'New Lead', payload.pipeline_stage, options?.admin?.id || null]
      );
    }

    if (payload.dispo && payload.dispo !== existing.dispo) {
      await query(
        'INSERT INTO lead_dispo_logs (lead_id, old_dispo, new_dispo, user_id) VALUES (?, ?, ?, ?)',
        [id, existing.dispo || null, payload.dispo, options?.admin?.id || null]
      );
    }

    const nextStage = payload.pipeline_stage ?? existing.pipeline_stage;
    const nextDispo = payload.dispo !== undefined ? payload.dispo : existing.dispo;
    if (payload.pipeline_stage !== undefined || payload.dispo !== undefined) {
      payload.status = this._syncStatusFromPipeline(nextStage, nextDispo);
    }

    return super.updateById(id, payload);
  }

  async deleteById(id, options = {}) {
    const existing = await this.findById(id, options);
    if (!existing) return false;
    return super.deleteById(id);
  }

  async createMany(leads = [], options = {}) {
    const admin = options?.admin;
    if (!Array.isArray(leads) || leads.length === 0) {
      return [];
    }
    const sanitizedLeads = leads.map((lead) => ({
      firstName: String(lead.firstName || '').trim(),
      lastName: String(lead.lastName || '').trim(),
      email: String(lead.email || '').trim(),
      phone: String(lead.phone || '').trim(),
      company: String(lead.company || '').trim(),
      address: lead.address || null,
      pipeline_stage: this._normalizePipelineStage(lead.pipeline_stage || lead.status || 'New Lead'),
      dispo: lead.dispo || null,
      notes: lead.notes || null,
      source: lead.source || null,
      assigned_to: lead.assigned_to || null,
      salespersonEmail: lead.salespersonEmail || null,
      created_by: admin?.id || lead.created_by || null,
    }));

    const salespersonEmails = [
      ...new Set(
        sanitizedLeads
          .map((lead) => (lead.salespersonEmail ? String(lead.salespersonEmail).trim() : ''))
          .filter(Boolean)
      ),
    ];
    const assignedIds = [
      ...new Set(
        sanitizedLeads
          .map((lead) => (lead.assigned_to === null || lead.assigned_to === undefined || lead.assigned_to === '' ? null : Number(lead.assigned_to)))
          .filter((value) => value !== null && !Number.isNaN(value))
      ),
    ];

    const salespersonByEmail = new Map();
    if (salespersonEmails.length) {
      const emailPlaceholders = salespersonEmails.map(() => '?').join(',');
      const rows = await query(
        `SELECT id, email FROM admins WHERE role = 'employee' AND removed = FALSE AND email IN (${emailPlaceholders})`,
        salespersonEmails
      );
      rows.forEach((row) => salespersonByEmail.set(String(row.email).trim(), row.id));
      for (const email of salespersonEmails) {
        if (!salespersonByEmail.has(email)) {
          throw new Error(`No salesperson found for email: ${email}`);
        }
      }
    }

    const validAssignedIds = new Set();
    if (assignedIds.length) {
      const idPlaceholders = assignedIds.map(() => '?').join(',');
      const rows = await query(
        `SELECT id FROM admins WHERE role = 'employee' AND removed = FALSE AND id IN (${idPlaceholders})`,
        assignedIds
      );
      rows.forEach((row) => validAssignedIds.add(Number(row.id)));
      for (const id of assignedIds) {
        if (!validAssignedIds.has(id)) {
          throw new Error('assigned_to must reference a valid salesperson');
        }
      }
    }

    const insertRows = sanitizedLeads.map((lead) => {
      let assignedTo = lead.assigned_to;
      if (lead.salespersonEmail) {
        assignedTo = salespersonByEmail.get(String(lead.salespersonEmail).trim());
      } else if (assignedTo !== null && assignedTo !== undefined && assignedTo !== '') {
        assignedTo = Number(assignedTo);
      } else {
        assignedTo = null;
      }

      // Employees can only assign themselves.
      if (admin?.role === 'employee') {
        assignedTo = admin.id;
      }

      return {
        firstName: lead.firstName,
        lastName: lead.lastName,
        email: lead.email,
        phone: lead.phone,
        company: lead.company || '',
        address: lead.address || null,
        status: this._syncStatusFromPipeline(lead.pipeline_stage, lead.dispo),
        pipeline_stage: lead.pipeline_stage,
        dispo: lead.dispo,
        notes: lead.notes,
        source: lead.source,
        assigned_to: assignedTo,
        created_by: lead.created_by,
      };
    });

    const insertedIds = [];
    const chunkSize = 250;
    for (let i = 0; i < insertRows.length; i += chunkSize) {
      const chunk = insertRows.slice(i, i + chunkSize);
      const rowPlaceholders = chunk
        .map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .join(', ');
      const params = chunk.flatMap((row) => [
        row.firstName,
        row.lastName,
        row.email,
        row.phone,
        row.company,
        row.address,
        row.status,
        row.pipeline_stage,
        row.dispo,
        row.notes,
        row.source,
        row.assigned_to,
        row.created_by,
      ]);

      const result = await query(
        `INSERT INTO ${this.tableName}
          (firstName, lastName, email, phone, company, address, status, pipeline_stage, dispo, notes, source, assigned_to, created_by)
         VALUES ${rowPlaceholders}`,
        params
      );

      const firstInsertedId = Number(result?.insertId || 0);
      const affectedRows = Number(result?.affectedRows || chunk.length);
      if (firstInsertedId > 0 && affectedRows > 0) {
        for (let idx = 0; idx < affectedRows; idx += 1) {
          insertedIds.push(firstInsertedId + idx);
        }
      }
    }

    if (!insertedIds.length) {
      return [];
    }

    const idPlaceholders = insertedIds.map(() => '?').join(', ');
    const createdRows = await query(
      `SELECT * FROM ${this.tableName} WHERE id IN (${idPlaceholders}) ORDER BY id ASC`,
      insertedIds
    );
    return this._enrichLeads(createdRows);
  }

  _formatExportDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toISOString().replace('T', ' ').slice(0, 19);
  }

  /** Rows for admin Excel export: assigned leads with salesperson + disposition. */
  async getDispositionExportRows(options = {}) {
    const { where, params } = this._buildRbacWhere(options);
    let leadWhere = where
      .replace(/\bremoved\b/g, 'l.removed')
      .replace(/\bassigned_to\b/g, 'l.assigned_to')
      .replace(/\bcreated_by\b/g, 'l.created_by');
    leadWhere += ' AND l.assigned_to IS NOT NULL';

    const exportSelect = `SELECT
        l.id,
        l.firstName,
        l.lastName,
        l.phone,
        l.email,
        l.company,
        l.source,
        l.pipeline_stage,
        l.dispo,
        l.notes,
        l.created_at,
        l.updated_at,
        a.name AS salesperson_name,
        a.surname AS salesperson_surname,
        a.email AS salesperson_email,
        a.salesperson_code AS salesperson_code`;

    const exportFrom = `FROM ${this.tableName} l
      LEFT JOIN admins a ON a.id = l.assigned_to AND a.removed = FALSE
      WHERE ${leadWhere}
      ORDER BY a.name ASC, a.surname ASC, l.updated_at DESC`;

    const dispositionSubquery = `(
          SELECT ldl.created_at
          FROM lead_dispo_logs ldl
          WHERE ldl.lead_id = l.id
          ORDER BY ldl.created_at DESC
          LIMIT 1
        ) AS disposition_updated_at`;

    let rows;
    try {
      rows = await query(
        `${exportSelect},
        ${dispositionSubquery}
      ${exportFrom}`,
        params
      );
    } catch (error) {
      if (error.code !== 'ER_NO_SUCH_TABLE') {
        throw error;
      }
      rows = await query(
        `${exportSelect},
        NULL AS disposition_updated_at
      ${exportFrom}`,
        params
      );
    }

    return rows.map((row) => ({
      'Lead ID': row.id,
      Name: [row.firstName, row.lastName].filter(Boolean).join(' ').trim(),
      'Contact Number': row.phone || '',
      Email: row.email || '',
      Company: row.company || '',
      Source: row.source || '',
      'Pipeline Stage': row.pipeline_stage || '',
      Disposition: row.dispo || '',
      'Salesperson ID': row.salesperson_code || '',
      Salesperson: [row.salesperson_name, row.salesperson_surname]
        .filter(Boolean)
        .join(' ')
        .trim(),
      'Salesperson Email': row.salesperson_email || '',
      Notes: row.notes || '',
      'Lead Created': this._formatExportDate(row.created_at),
      'Last Updated': this._formatExportDate(row.updated_at),
      'Disposition Updated': this._formatExportDate(row.disposition_updated_at),
    }));
  }

  async deleteMany(ids = [], options = {}) {
    if (!Array.isArray(ids) || ids.length === 0) {
      return 0;
    }

    const allowedIds = [];
    for (const id of ids) {
      const existing = await this.findById(Number(id), options);
      if (existing) {
        allowedIds.push(Number(id));
      }
    }

    if (allowedIds.length === 0) {
      return 0;
    }

    const placeholders = allowedIds.map(() => '?').join(', ');
    await query(`UPDATE ${this.tableName} SET removed = TRUE WHERE id IN (${placeholders})`, allowedIds);
    return allowedIds.length;
  }

  async bulkAssign(ids = [], salespersonId, options = {}) {
    const MAX_BULK_ASSIGN = 1000;
    const targetId = Number(salespersonId);
    const targetSalesperson = await queryOne(
      'SELECT id, name, surname, salesperson_code FROM admins WHERE id = ? AND role = ? AND removed = FALSE',
      [targetId, 'employee']
    );
    if (!targetSalesperson) {
      throw new Error('salespersonId must reference a valid salesperson');
    }

    const uniqueIds = [...new Set((ids || []).map((id) => Number(id)).filter((id) => id > 0))].slice(
      0,
      MAX_BULK_ASSIGN
    );

    if (!uniqueIds.length) {
      return { updatedCount: 0, skippedCount: 0, skipped: [], requestedCount: 0 };
    }

    const placeholders = uniqueIds.map(() => '?').join(', ');
    const rows = await query(
      `SELECT id, assigned_to, created_by FROM ${this.tableName}
       WHERE removed = FALSE AND id IN (${placeholders})`,
      uniqueIds
    );

    const assignableIds = [];
    const skipped = [];
    const admin = options?.admin;

    for (const row of rows) {
      if (admin?.role === 'employee') {
        if (row.assigned_to !== admin.id && row.created_by !== admin.id) {
          continue;
        }
      }

      const currentAssignee = row.assigned_to ? Number(row.assigned_to) : null;
      if (currentAssignee && currentAssignee !== targetId) {
        const assignee = await queryOne(
          'SELECT id, name, surname, salesperson_code FROM admins WHERE id = ?',
          [currentAssignee]
        );
        const assigneeLabel = assignee
          ? [assignee.salesperson_code, assignee.name, assignee.surname].filter(Boolean).join(' ')
          : `ID ${currentAssignee}`;
        skipped.push({
          id: row.id,
          reason: `Already assigned to ${assigneeLabel}`,
          assigned_to: currentAssignee,
        });
        continue;
      }

      assignableIds.push(row.id);
    }

    if (!assignableIds.length) {
      return {
        updatedCount: 0,
        skippedCount: skipped.length,
        skipped,
        requestedCount: uniqueIds.length,
      };
    }

    const updatePlaceholders = assignableIds.map(() => '?').join(', ');
    await query(
      `UPDATE ${this.tableName}
       SET assigned_to = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id IN (${updatePlaceholders})
         AND (assigned_to IS NULL OR assigned_to = ?)`,
      [targetId, ...assignableIds, targetId]
    );

    return {
      updatedCount: assignableIds.length,
      skippedCount: skipped.length,
      skipped,
      requestedCount: uniqueIds.length,
    };
  }
}

// Employee Model
class EmployeeModel extends BaseModel {
  constructor() {
    super('employees');
  }
}

// Tax Model
class TaxModel extends BaseModel {
  constructor() {
    super('taxes');
  }

  async getDefault() {
    return this.findOne('isDefault = TRUE');
  }
}

// Currency Model
class CurrencyModel extends BaseModel {
  constructor() {
    super('currencies');
  }

  async getDefault() {
    return this.findOne('isDefault = TRUE');
  }
}

// Payment Mode Model
class PaymentModeModel extends BaseModel {
  constructor() {
    super('payment_modes');
  }

  async getDefault() {
    return this.findOne('isDefault = TRUE');
  }
}

// Invoice Model
class InvoiceModel extends BaseModel {
  constructor() {
    super('invoices');
  }

  async create(data) {
    // Update last invoice number in settings
    const result = await super.create(data);
    await query(
      "UPDATE settings SET settingValue = ? WHERE settingKey = 'last_invoice_number'",
      [data.number.toString()]
    );
    return result;
  }

  async findById(id) {
    const invoice = await super.findById(id);
    if (!invoice) return null;

    // Get client info
    const client = await queryOne('SELECT * FROM customers WHERE id = ?', [invoice.client_id]);
    
    // Get items
    const items = await query('SELECT * FROM invoice_items WHERE invoice_id = ?', [id]);
    
    // Get payments
    const payments = await query(
      `SELECT p.*, pm.name as paymentModeName 
       FROM payments p 
       LEFT JOIN payment_modes pm ON p.paymentMode_id = pm.id 
       WHERE p.invoice_id = ? AND p.removed = FALSE`,
      [id]
    );

    return {
      ...invoice,
      client,
      items,
      payment: payments
    };
  }

  async list(options = {}) {
    const result = await super.list(options);
    result.results = await attachClientsById(result.results);
    return result;
  }

  async getSummary() {
    const sql = `
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
        SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as paid,
        SUM(CASE WHEN status = 'unpaid' THEN 1 ELSE 0 END) as unpaid,
        SUM(CASE WHEN status = 'overdue' THEN 1 ELSE 0 END) as overdue,
        SUM(total) as totalAmount,
        SUM(CASE WHEN status = 'paid' THEN total ELSE 0 END) as paidAmount
      FROM invoices WHERE removed = FALSE
    `;
    return queryOne(sql);
  }

  async updatePaymentStatus(id) {
    // Get total paid
    const payments = await query(
      'SELECT SUM(amount) as totalPaid FROM payments WHERE invoice_id = ? AND removed = FALSE',
      [id]
    );
    const totalPaid = payments[0].totalPaid || 0;

    // Get invoice total
    const invoice = await super.findById(id);
    if (!invoice) return null;

    let status = 'unpaid';
    if (totalPaid >= invoice.total) {
      status = 'paid';
    } else if (totalPaid > 0) {
      status = 'partially';
    }

    await this.updateById(id, { 
      status, 
      credit: totalPaid 
    });

    return this.findById(id);
  }
}

// Invoice Items Model
class InvoiceItemModel extends BaseModel {
  constructor() {
    super('invoice_items');
  }

  async createMany(invoiceId, items) {
    const results = [];
    for (const item of normalizeLineItems(items)) {
      const quantity = item.quantity || 1;
      const price = item.price || 0;
      const data = {
        invoice_id: invoiceId,
        itemName: item.itemName,
        description: item.description ?? '',
        quantity,
        price,
        total: quantity * price,
      };
      const id = await query(
        `INSERT INTO invoice_items (invoice_id, itemName, description, quantity, price, total)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [data.invoice_id, data.itemName, data.description, data.quantity, data.price, data.total]
      );
      results.push(id);
    }
    return results;
  }

  async deleteByInvoiceId(invoiceId) {
    await query('DELETE FROM invoice_items WHERE invoice_id = ?', [invoiceId]);
  }
}

// Quote Model
class QuoteModel extends BaseModel {
  constructor() {
    super('quotes');
  }

  async create(data) {
    const result = await super.create(data);
    await query(
      "UPDATE settings SET settingValue = ? WHERE settingKey = 'last_quote_number'",
      [data.number.toString()]
    );
    return result;
  }

  async findById(id) {
    const quote = await super.findById(id);
    if (!quote) return null;

    const client = await queryOne('SELECT * FROM customers WHERE id = ?', [quote.client_id]);
    const items = await query('SELECT * FROM quote_items WHERE quote_id = ?', [id]);

    return {
      ...quote,
      client,
      items
    };
  }

  async list(options = {}) {
    const result = await super.list(options);
    result.results = await attachClientsById(result.results);
    return result;
  }

  async convertToInvoice(quoteId) {
    const quote = await this.findById(quoteId);
    if (!quote || quote.converted_to_invoice) {
      return null;
    }

    // Create invoice from quote
    const invoiceData = {
      number: quote.number,
      year: quote.year,
      date: quote.date,
      expiredDate: quote.expiredDate,
      client_id: quote.client_id,
      status: 'draft',
      notes: quote.notes,
      taxRate: quote.taxRate,
      subTotal: quote.subTotal,
      taxTotal: quote.taxTotal,
      total: quote.total,
      discount: quote.discount,
      created_by: quote.created_by
    };

    const invoice = await Invoice.create(invoiceData);

    // Copy items
    for (const item of quote.items) {
      await InvoiceItem.createMany(invoice.id, [{
        itemName: item.itemName,
        description: item.description,
        quantity: item.quantity,
        price: item.price
      }]);
    }

    // Mark quote as converted
    await this.updateById(quoteId, {
      converted_to_invoice: true,
      invoice_id: invoice.id
    });

    return invoice;
  }

  async getSummary() {
    const sql = `
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draft,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent,
        SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) as accepted,
        SUM(CASE WHEN status = 'declined' THEN 1 ELSE 0 END) as declined,
        SUM(total) as totalAmount
      FROM quotes WHERE removed = FALSE
    `;
    return queryOne(sql);
  }
}

// Quote Items Model
class QuoteItemModel extends BaseModel {
  constructor() {
    super('quote_items');
  }

  async createMany(quoteId, items) {
    const results = [];
    for (const item of normalizeLineItems(items)) {
      const quantity = item.quantity || 1;
      const price = item.price || 0;
      const data = {
        quote_id: quoteId,
        itemName: item.itemName,
        description: item.description ?? '',
        quantity,
        price,
        total: quantity * price,
      };
      await query(
        `INSERT INTO quote_items (quote_id, itemName, description, quantity, price, total) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [data.quote_id, data.itemName, data.description, data.quantity, data.price, data.total]
      );
      results.push(data);
    }
    return results;
  }

  async deleteByQuoteId(quoteId) {
    await query('DELETE FROM quote_items WHERE quote_id = ?', [quoteId]);
  }
}

// Payment Model
class PaymentModel extends BaseModel {
  constructor() {
    super('payments');
  }

  async create(data) {
    const result = await super.create(data);
    
    // Update invoice payment status
    if (data.invoice_id) {
      await Invoice.updatePaymentStatus(data.invoice_id);
    }
    
    // Update last payment number
    await query(
      "UPDATE settings SET settingValue = ? WHERE settingKey = 'last_payment_number'",
      [data.number.toString()]
    );
    
    return result;
  }

  async findById(id) {
    const payment = await super.findById(id);
    if (!payment) return null;

    // Get invoice info
    const invoice = await queryOne(
      'SELECT i.*, c.company as clientName FROM invoices i LEFT JOIN customers c ON i.client_id = c.id WHERE i.id = ?',
      [payment.invoice_id]
    );
    
    // Get payment mode
    const paymentMode = await queryOne('SELECT * FROM payment_modes WHERE id = ?', [payment.paymentMode_id]);

    return {
      ...payment,
      invoice,
      paymentMode
    };
  }

  async list(options = {}) {
    const result = await super.list(options);
    
    for (let payment of result.results) {
      const invoice = await queryOne(
        'SELECT i.number, i.year, c.company as clientName FROM invoices i LEFT JOIN customers c ON i.client_id = c.id WHERE i.id = ?',
        [payment.invoice_id]
      );
      payment.invoice = invoice;
    }
    
    return result;
  }

  async getSummary() {
    const sql = `
      SELECT 
        COUNT(*) as total,
        SUM(amount) as totalAmount,
        SUM(CASE WHEN MONTH(date) = MONTH(CURRENT_DATE()) THEN amount ELSE 0 END) as thisMonth
      FROM payments WHERE removed = FALSE
    `;
    return queryOne(sql);
  }
}

// Order Model
class OrderModel extends BaseModel {
  constructor() {
    super('orders');
  }
}

// Inventory Model
class InventoryModel extends BaseModel {
  constructor() {
    super('inventory');
  }
}

// Settings Model
const SETTING_KEY_ALIASES = {
  company_logo: 'propix_app_company_logo',
};

class SettingsModel extends BaseModel {
  constructor() {
    super('settings');
  }

  _resolveSettingKey(key) {
    if (!key) return key;
    if (SETTING_KEY_ALIASES[key]) return SETTING_KEY_ALIASES[key];
    // Legacy Propiox_app_* keys in UI map to propix_app_* rows in the database
    if (/^Propiox_app_/i.test(key)) {
      return key.replace(/^Propiox_app_/i, 'propix_app_');
    }
    return key;
  }

  async findByKey(key) {
    const resolved = this._resolveSettingKey(key);
    const exact = await this.findOne('settingKey = ?', [resolved]);
    if (exact) return exact;
    return this.findOne('LOWER(settingKey) = LOWER(?)', [resolved]);
  }

  async updateByKey(key, value) {
    const setting = await this.findByKey(key);
    if (!setting) return null;
    
    return this.updateById(setting.id, { settingValue: value });
  }

  async updateMany(settings) {
    for (const setting of settings) {
      await this.updateByKey(setting.settingKey, setting.settingValue);
    }
    return this.listAll();
  }

  async getByCategory(category) {
    return this.findAll('settingCategory = ?', [category]);
  }

  async listAll() {
    const sql = 'SELECT * FROM settings WHERE removed = FALSE ORDER BY settingCategory, settingKey';
    return query(sql);
  }
}

// Booking Model
class BookingModel extends BaseModel {
  constructor() {
    super('bookings');
  }

  _applyRBAC(options) {
    const admin = options?.admin;
    if (admin && admin.role === 'employee') {
      return {
        ...options,
        authWhere: '(assigned_to = ? OR lead_id IN (SELECT id FROM leads WHERE assigned_to = ?))',
        authParams: [admin.id, admin.id]
      };
    }
    return options;
  }

  async _resolveUnit(payload) {
    if (!payload.unit_id) return payload;

    const unit = await queryOne('SELECT * FROM units WHERE id = ? AND removed = FALSE', [payload.unit_id]);
    if (!unit) throw new Error('Unit not found');
    if (unit.status !== 'available') throw new Error('Unit is not available');

    payload.unit_number = payload.unit_number || unit.unit_number;
    if (payload.price === undefined || payload.price === null || payload.price === '') {
      payload.price = unit.price;
    }
    return payload;
  }

  async _setUnitStatus(unitId, status) {
    if (unitId) {
      await query('UPDATE units SET status = ? WHERE id = ?', [status, unitId]);
    }
  }

  async create(data, options = {}) {
    const admin = options?.admin;
    let payload = { ...data };
    payload = await this._resolveUnit(payload);

    if (payload.unit_number) {
      const existing = await queryOne(
        'SELECT id FROM bookings WHERE unit_number = ? AND status IN ("pending", "approved")',
        [payload.unit_number]
      );
      if (existing) throw new Error('Unit is already booked or pending');
    }

    if (admin && admin.role === 'employee') {
      payload.assigned_to = admin.id;
      payload.status = 'pending';
    } else if (admin) {
      payload.assigned_to = payload.assigned_to || admin.id;
    }

    const id = await insert(this.tableName, payload);
    await query('INSERT INTO booking_logs (booking_id, action, user_id) VALUES (?, ?, ?)', [
      id,
      'Created booking',
      admin?.id || null,
    ]);

    if (payload.unit_id) {
      await this._setUnitStatus(payload.unit_id, 'hold');
    }

    if (payload.lead_id) {
      await Lead.updateById(payload.lead_id, { pipeline_stage: 'Booked' }, options);
    }

    return this.findById(id);
  }

  async updateById(id, data, options = {}) {
    const admin = options?.admin;
    const existing = await this.findById(id);
    if (!existing) throw new Error('Booking not found');

    const payload = { ...data };

    if (admin && admin.role === 'employee' && payload.price && payload.price != existing.price) {
      throw new Error('Price is editable by admin only');
    }

    if (admin && admin.role === 'employee' && payload.status && payload.status !== existing.status) {
      throw new Error('Booking status is editable by admin only');
    }

    const isStatusActive = (s) => ['pending', 'approved'].includes(s);
    const newUnit = payload.unit_number || existing.unit_number;

    if (
      (payload.unit_number && payload.unit_number !== existing.unit_number) ||
      (payload.status && payload.status !== existing.status && isStatusActive(payload.status))
    ) {
      const dup = await queryOne(
        'SELECT id FROM bookings WHERE unit_number = ? AND status IN ("pending", "approved") AND id != ?',
        [newUnit, id]
      );
      if (dup) throw new Error('Unit is already booked or pending');
    }

    const { [this.primaryKey]: _, ...updateData } = payload;
    if (Object.keys(updateData).length > 0) {
      await update(this.tableName, updateData, `${this.primaryKey} = ?`, [id]);
      await query('INSERT INTO booking_logs (booking_id, action, user_id) VALUES (?, ?, ?)', [
        id,
        'Updated booking fields',
        admin?.id || null,
      ]);
    }

    const unitId = payload.unit_id || existing.unit_id;
    if (payload.status && payload.status !== existing.status && unitId) {
      if (payload.status === 'approved') {
        await this._setUnitStatus(unitId, 'booked');
      } else if (payload.status === 'rejected') {
        await this._setUnitStatus(unitId, 'available');
      }
    }

    return this.findById(id);
  }

  async list(options = {}) {
    const result = await super.list(this._applyRBAC(options));
    for (let booking of result.results) {
      if (booking.assigned_to) {
        booking.assigned_to = await queryOne('SELECT id, name, surname FROM admins WHERE id = ?', [
          booking.assigned_to,
        ]);
      }
      if (booking.lead_id) {
        booking.lead_id = await queryOne('SELECT id, firstName, lastName FROM leads WHERE id = ?', [
          booking.lead_id,
        ]);
      }
      if (booking.unit_id) {
        booking.unit_id = await queryOne('SELECT id, unit_number, project_id FROM units WHERE id = ?', [
          booking.unit_id,
        ]);
      }
    }
    return result;
  }

  async listAll(where = 'removed = FALSE', params = [], options = {}) {
    let finalWhere = where;
    const finalParams = [...params];

    const rbacOptions = this._applyRBAC(options);
    if (rbacOptions.authWhere) {
      finalWhere += ` AND ${rbacOptions.authWhere}`;
      finalParams.push(...(rbacOptions.authParams || []));
    }

    const sql = `SELECT * FROM ${this.tableName} WHERE ${finalWhere} ORDER BY created_at DESC`;
    const result = await query(sql, finalParams);

    for (let booking of result) {
      if (booking.assigned_to) {
        booking.assigned_to = await queryOne('SELECT id, name, surname FROM admins WHERE id = ?', [
          booking.assigned_to,
        ]);
      }
      if (booking.lead_id) {
        booking.lead_id = await queryOne('SELECT id, firstName, lastName FROM leads WHERE id = ?', [
          booking.lead_id,
        ]);
      }
      if (booking.unit_id) {
        const unit = await queryOne('SELECT id, unit_number, project_id FROM units WHERE id = ?', [
          booking.unit_id,
        ]);
        if (unit?.project_id) {
          unit.project = await queryOne('SELECT id, name FROM projects WHERE id = ?', [unit.project_id]);
        }
        booking.unit_id = unit;
      }
    }
    return result;
  }
}

// Project Model
class ProjectModel extends BaseModel {
  constructor() {
    super('projects');
  }

  async list(options = {}) {
    return super.list(options);
  }

  async listAll(where = 'removed = FALSE', params = []) {
    const sql = `SELECT * FROM ${this.tableName} WHERE ${where} ORDER BY name ASC`;
    return query(sql, params);
  }
}

// Unit Model
class UnitModel extends BaseModel {
  constructor() {
    super('units');
  }

  async _populateProject(unit) {
    if (unit.project_id) {
      unit.project = await queryOne('SELECT id, name, location FROM projects WHERE id = ?', [unit.project_id]);
    }
    return unit;
  }

  async list(options = {}) {
    const result = await super.list(options);
    for (let unit of result.results) {
      await this._populateProject(unit);
    }
    return result;
  }

  async listAll(where = 'removed = FALSE', params = [], options = {}) {
    const sql = `SELECT * FROM ${this.tableName} WHERE ${where} ORDER BY unit_number ASC`;
    const result = await query(sql, params);
    for (let unit of result) {
      await this._populateProject(unit);
    }
    return result;
  }

  async filter(filterField, filterValue, options = {}) {
    const result = await super.filter(filterField, filterValue, options);
    for (let unit of result) {
      await this._populateProject(unit);
    }
    return result;
  }

  async findById(id) {
    const unit = await super.findById(id);
    if (unit) await this._populateProject(unit);
    return unit;
  }
}

// Export model instances
export const Customer = new CustomerModel();
export const Lead = new LeadModel();
export const Employee = new EmployeeModel();
export const Tax = new TaxModel();
export const Currency = new CurrencyModel();
export const PaymentMode = new PaymentModeModel();
export const Invoice = new InvoiceModel();
export const InvoiceItem = new InvoiceItemModel();
export const Quote = new QuoteModel();
export const QuoteItem = new QuoteItemModel();
export const Payment = new PaymentModel();
export const Order = new OrderModel();
export const Inventory = new InventoryModel();
export const Settings = new SettingsModel();
export const Booking = new BookingModel();
export const Project = new ProjectModel();
export const Unit = new UnitModel();

// Also export Admin
export { Admin };

// Map entity names to models
export const modelMap = {
  admin: Admin,
  client: Customer,
  customer: Customer,
  lead: Lead,
  employee: Employee,
  taxes: Tax,
  tax: Tax,
  currency: Currency,
  paymentMode: PaymentMode,
  invoice: Invoice,
  quote: Quote,
  payment: Payment,
  order: Order,
  inventory: Inventory,
  setting: Settings,
  booking: Booking,
  project: Project,
  unit: Unit
};

export const getModel = (entity) => {
  const model = modelMap[entity];
  if (!model) {
    throw new Error(`Unknown entity: ${entity}`);
  }
  return model;
};
