import { DISPO_OPTIONS, PIPELINE_STAGES } from '@/constants/leadPipeline';

export const DEFAULT_LEAD_FILTERS = {
  assignment: 'all',
  dispo: '',
  pipeline: '',
  assignedTo: null,
};

export const LEAD_ASSIGNMENT_FILTER_OPTIONS = [
  { value: 'all', label: 'All assignments' },
  { value: 'unassigned', label: 'Not assigned' },
  { value: 'assigned', label: 'Assigned' },
];

export const LEAD_DISPO_FILTER_OPTIONS = [
  { value: '', label: 'All dispositions' },
  ...DISPO_OPTIONS.map((opt) => ({ value: opt.value, label: opt.label })),
];

export const LEAD_PIPELINE_FILTER_OPTIONS = [
  { value: '', label: 'All pipeline stages' },
  ...PIPELINE_STAGES.map((stage) => ({ value: stage, label: stage })),
];

/** Merge active lead filters into list / bulk-assign API options. */
export function appendLeadListFilters(options, filters = DEFAULT_LEAD_FILTERS) {
  const next = { ...options };
  const assignment = filters?.assignment || 'all';

  if (assignment && assignment !== 'all') {
    next.assignment = assignment;
  }
  if (filters?.dispo) {
    next.dispo = filters.dispo;
  }
  if (filters?.pipeline) {
    next.pipeline = filters.pipeline;
  }
  if (filters?.assignedTo) {
    next.assignedTo = filters.assignedTo;
  }
  return next;
}

export function hasActiveLeadFilters(filters = DEFAULT_LEAD_FILTERS) {
  return (
    (filters.assignment && filters.assignment !== 'all') ||
    Boolean(filters.dispo) ||
    Boolean(filters.pipeline) ||
    Boolean(filters.assignedTo)
  );
}
