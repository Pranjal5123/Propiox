/** Single source of truth for lead pipeline stages and disposition options. */

export const PIPELINE_STAGES = [
  'New Lead',
  'Contacted',
  'Qualified',
  'Site Visit',
  'Negotiation',
  'Booked',
  'Closed',
];

export const DISPO_OPTIONS = [
  { value: 'Hot', label: 'Hot', color: 'red' },
  { value: 'Warm', label: 'Warm', color: 'orange' },
  { value: 'Cold', label: 'Cold', color: 'blue' },
  { value: 'Callback', label: 'Callback', color: 'cyan' },
  { value: 'CALL BACK', label: 'CALL BACK', color: 'cyan' },
  { value: 'Not Interested', label: 'Not Interested', color: 'default' },
  { value: 'NOT INTRESTED', label: 'NOT INTRESTED', color: 'default' },
  { value: 'DND', label: 'DND', color: 'volcano' },
  { value: 'Wrong Number', label: 'Wrong Number', color: 'magenta' },
  { value: 'ALREADY PAID', label: 'ALREADY PAID', color: 'green' },
  { value: 'BUSY', label: 'BUSY', color: 'gold' },
  { value: 'INTRESTED', label: 'INTRESTED', color: 'lime' },
  { value: 'INTRODUCTION', label: 'INTRODUCTION', color: 'blue' },
  { value: 'LANGUAGE ISSUE', label: 'LANGUAGE ISSUE', color: 'purple' },
  { value: 'NEED UPDATE', label: 'NEED UPDATE', color: 'geekblue' },
  { value: 'NOT PICKUP', label: 'NOT PICKUP', color: 'orange' },
  { value: 'OTHER', label: 'OTHER', color: 'default' },
  { value: 'SCRAP', label: 'SCRAP', color: 'volcano' },
  { value: 'UNDISPOSED', label: 'UNDISPOSED', color: 'default' },
];

export const FUNNEL_STAGES = [
  { key: 'new', label: 'New Leads', kanbanStage: 'New Lead', color: '#38bdf8', darkColor: '#00D4AA' },
  { key: 'contacted', label: 'Contacted', kanbanStage: 'Contacted', color: '#2dd4bf', darkColor: '#6C63FF' },
  { key: 'interested', label: 'Qualified', kanbanStage: 'Qualified', color: '#22c55e', darkColor: '#00B4D8' },
  { key: 'siteVisit', label: 'Site Visit', kanbanStage: 'Site Visit', color: '#f59e0b', darkColor: '#FFB547' },
  { key: 'negotiation', label: 'Negotiation', kanbanStage: 'Negotiation', color: '#f97316', darkColor: '#FF6B35' },
  { key: 'booked', label: 'Booked', kanbanStage: 'Booked', color: '#10b981', darkColor: '#00E5A0' },
  { key: 'closed', label: 'Closed', kanbanStage: 'Closed', color: '#8b5cf6', darkColor: '#00E5A0' },
];

/** Maps pipeline_stage only — status is derived on the backend, not used in UI. */
export function getFunnelStageKey(lead) {
  const stage = lead?.pipeline_stage || 'New Lead';
  const stageMap = {
    'New Lead': 'new',
    Contacted: 'contacted',
    Qualified: 'interested',
    'Site Visit': 'siteVisit',
    Negotiation: 'negotiation',
    Booked: 'booked',
    Closed: 'closed',
  };
  return stageMap[stage] || 'new';
}

export function isHighIntentLead(lead) {
  return (
    lead?.dispo === 'Hot' ||
    lead?.dispo === 'Callback' ||
    lead?.dispo === 'CALL BACK' ||
    lead?.dispo === 'INTRESTED' ||
    ['Site Visit', 'Negotiation', 'Booked'].includes(lead?.pipeline_stage)
  );
}

export function isHotLead(lead) {
  return (
    lead?.dispo === 'Hot' ||
    ['Site Visit', 'Negotiation'].includes(lead?.pipeline_stage)
  );
}

export function getAssigneeName(person) {
  if (!person) return 'Unassigned';
  if (typeof person === 'string') return person;
  return [person.name, person.surname].filter(Boolean).join(' ').trim() || 'Unassigned';
}

export function isNotInterestedLead(lead) {
  return (
    lead?.dispo === 'Not Interested' ||
    lead?.dispo === 'NOT INTRESTED' ||
    lead?.dispo === 'DND' ||
    lead?.dispo === 'SCRAP'
  );
}
