/**
 * Server-side sort presets for leads (paginated — safe for large lists).
 */

const DISPO_FIELD_ORDER = [
  'Hot',
  'Warm',
  'Cold',
  'Callback',
  'CALL BACK',
  'INTRESTED',
  'INTRODUCTION',
  'NEED UPDATE',
  'BUSY',
  'ALREADY PAID',
  'Not Interested',
  'NOT INTRESTED',
  'NOT PICKUP',
  'DND',
  'Wrong Number',
  'LANGUAGE ISSUE',
  'OTHER',
  'SCRAP',
  'UNDISPOSED',
];

const PIPELINE_FIELD_ORDER = [
  'New Lead',
  'Contacted',
  'Qualified',
  'Site Visit',
  'Negotiation',
  'Booked',
  'Closed',
];

const SIMPLE_SORT_COLUMNS = new Set([
  'firstName',
  'lastName',
  'email',
  'phone',
  'company',
  'source',
  'dispo',
  'pipeline_stage',
  'created_at',
  'updated_at',
  'assigned_to',
]);

function sqlQuote(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function buildFieldOrder(column, values) {
  const args = values.map(sqlQuote).join(', ');
  return `FIELD(${column}, ${args})`;
}

export const LEAD_SORT_PRESETS = {
  hot_first: {
    label: 'Hot leads first',
    sql: "dispo = 'Hot' DESC, created_at DESC",
    needsJoin: false,
  },
  newest: {
    label: 'Newest first',
    sql: 'created_at DESC',
    needsJoin: false,
  },
  oldest: {
    label: 'Oldest first',
    sql: 'created_at ASC',
    needsJoin: false,
  },
  updated_newest: {
    label: 'Recently updated',
    sql: 'updated_at DESC',
    needsJoin: false,
  },
  updated_oldest: {
    label: 'Least recently updated',
    sql: 'updated_at ASC',
    needsJoin: false,
  },
  dispo_priority: {
    label: 'Disposition (priority)',
    sql: `${buildFieldOrder('dispo', DISPO_FIELD_ORDER)} ASC, updated_at DESC`,
    needsJoin: false,
  },
  dispo_az: {
    label: 'Disposition (A–Z)',
    sql: 'dispo ASC, created_at DESC',
    needsJoin: false,
  },
  dispo_za: {
    label: 'Disposition (Z–A)',
    sql: 'dispo DESC, created_at DESC',
    needsJoin: false,
  },
  pipeline_early: {
    label: 'Pipeline (early stage first)',
    sql: `${buildFieldOrder('pipeline_stage', PIPELINE_FIELD_ORDER)} ASC, created_at DESC`,
    needsJoin: false,
  },
  pipeline_late: {
    label: 'Pipeline (advanced stage first)',
    sql: `${buildFieldOrder('pipeline_stage', [...PIPELINE_FIELD_ORDER].reverse())} ASC, created_at DESC`,
    needsJoin: false,
  },
  name_az: {
    label: 'Name (A–Z)',
    sql: 'firstName ASC, lastName ASC',
    needsJoin: false,
  },
  name_za: {
    label: 'Name (Z–A)',
    sql: 'firstName DESC, lastName DESC',
    needsJoin: false,
  },
  company_az: {
    label: 'Company (A–Z)',
    sql: 'company ASC, created_at DESC',
    needsJoin: false,
  },
  company_za: {
    label: 'Company (Z–A)',
    sql: 'company DESC, created_at DESC',
    needsJoin: false,
  },
  source_az: {
    label: 'Source (A–Z)',
    sql: 'source ASC, created_at DESC',
    needsJoin: false,
  },
  email_az: {
    label: 'Email (A–Z)',
    sql: 'email ASC',
    needsJoin: false,
  },
  phone_az: {
    label: 'Phone (A–Z)',
    sql: 'phone ASC',
    needsJoin: false,
  },
  unassigned_first: {
    label: 'Unassigned first',
    sql: 'assigned_to IS NULL DESC, created_at DESC',
    needsJoin: false,
  },
  assigned_first: {
    label: 'Assigned first',
    sql: 'assigned_to IS NULL ASC, created_at DESC',
    needsJoin: false,
  },
  salesperson_az: {
    label: 'Salesperson (A–Z)',
    sql: 'a.name ASC, a.surname ASC, l.created_at DESC',
    needsJoin: true,
  },
  salesperson_za: {
    label: 'Salesperson (Z–A)',
    sql: 'a.name DESC, a.surname DESC, l.created_at DESC',
    needsJoin: true,
  },
};

const LEAD_COLUMNS = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'company',
  'source',
  'dispo',
  'pipeline_stage',
  'created_at',
  'updated_at',
  'assigned_to',
];

/**
 * Prefix bare lead column names with l. for JOIN queries.
 */
export function applyLeadTableAlias(orderSql) {
  if (!orderSql) return 'l.created_at DESC';

  let out = String(orderSql).replace(/\bl\.l\./g, 'l.');
  out = out.replace(/dispo\s*=\s*'Hot'/gi, "l.dispo = 'Hot'");
  out = out.replace(/FIELD\s*\(\s*dispo\b/gi, 'FIELD(l.dispo');
  out = out.replace(/FIELD\s*\(\s*pipeline_stage\b/gi, 'FIELD(l.pipeline_stage');

  for (const col of LEAD_COLUMNS) {
    const re = new RegExp(`(^|[^\\w.])(${col})\\b`, 'g');
    out = out.replace(re, `$1l.$2`);
  }

  return out;
}

/**
 * Allow a single-column ORDER BY from table header clicks.
 */
export function sanitizeLeadSimpleOrderBy(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let trimmed;
  try {
    trimmed = decodeURIComponent(raw.trim());
  } catch {
    return null;
  }
  if (/[;()=]/.test(trimmed) && !/^dispo\s*=\s*'Hot'\s+(ASC|DESC)$/i.test(trimmed)) {
    return null;
  }

  const hotMatch = trimmed.match(/^dispo\s*=\s*'Hot'\s+(ASC|DESC)$/i);
  if (hotMatch) {
    return `dispo = 'Hot' ${hotMatch[1].toUpperCase()}`;
  }

  const match = trimmed.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s+(ASC|DESC)$/i);
  if (!match || !SIMPLE_SORT_COLUMNS.has(match[1])) {
    return null;
  }
  return `${match[1]} ${match[2].toUpperCase()}`;
}

export function resolveLeadOrderBy({ sortKey, orderBy } = {}) {
  const fromColumn = sanitizeLeadSimpleOrderBy(orderBy);
  if (fromColumn) {
    return fromColumn;
  }

  const preset = sortKey && LEAD_SORT_PRESETS[sortKey];
  if (preset?.sql) {
    return preset.sql;
  }

  return LEAD_SORT_PRESETS.hot_first.sql;
}

export function leadOrderByNeedsJoin(orderSql) {
  return /\ba\.(name|surname|salesperson_code)\b/i.test(String(orderSql || ''));
}

export function isValidLeadSortKey(sortKey) {
  return Boolean(sortKey && LEAD_SORT_PRESETS[sortKey]);
}
