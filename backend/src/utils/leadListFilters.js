/** Server-side lead list filters (narrow results — not sort order). */

const ASSIGNMENT_VALUES = new Set(['all', 'unassigned', 'assigned']);

export function parseLeadListFilters(options = {}) {
  const assignmentRaw = String(options.assignment || 'all').trim().toLowerCase();
  const assignment = ASSIGNMENT_VALUES.has(assignmentRaw) ? assignmentRaw : 'all';

  const dispo = String(options.dispo || '').trim() || null;
  const pipeline = String(options.pipeline || '').trim() || null;

  const assignedToRaw = options.assignedTo;
  const assignedTo =
    assignedToRaw !== undefined && assignedToRaw !== null && assignedToRaw !== ''
      ? parseInt(assignedToRaw, 10)
      : null;

  return {
    assignment,
    dispo,
    pipeline,
    assignedTo: Number.isInteger(assignedTo) && assignedTo > 0 ? assignedTo : null,
  };
}

export function applyLeadListFilters(where, whereParams, filters = {}) {
  let nextWhere = where;
  const nextParams = [...whereParams];

  if (filters.assignedTo) {
    nextWhere += ' AND l.assigned_to = ?';
    nextParams.push(filters.assignedTo);
  } else if (filters.assignment === 'unassigned') {
    nextWhere += ' AND l.assigned_to IS NULL';
  } else if (filters.assignment === 'assigned') {
    nextWhere += ' AND l.assigned_to IS NOT NULL';
  }

  if (filters.dispo) {
    nextWhere += ' AND l.dispo = ?';
    nextParams.push(filters.dispo);
  }

  if (filters.pipeline) {
    nextWhere += ' AND l.pipeline_stage = ?';
    nextParams.push(filters.pipeline);
  }

  return { where: nextWhere, whereParams: nextParams };
}

export function leadListFiltersNeedJoin() {
  return false;
}
