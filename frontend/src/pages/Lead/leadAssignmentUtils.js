export function getLeadAssigneeId(lead) {
  if (!lead?.assigned_to) return null;
  if (typeof lead.assigned_to === 'object') {
    return lead.assigned_to.id != null ? Number(lead.assigned_to.id) : null;
  }
  const id = Number(lead.assigned_to);
  return Number.isNaN(id) ? null : id;
}

export function getAssignedLeadIds(leads = []) {
  return leads.filter((lead) => getLeadAssigneeId(lead)).map((lead) => lead.id);
}

export function getUnassignedLeadIds(leads = []) {
  return leads.filter((lead) => !getLeadAssigneeId(lead)).map((lead) => lead.id);
}
