/** Preset sort keys — must match backend LEAD_SORT_PRESETS. */
export const LEAD_SORT_OPTIONS = [
  { value: 'hot_first', label: 'Hot first' },
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'updated_newest', label: 'Updated (new)' },
  { value: 'updated_oldest', label: 'Updated (old)' },
  { value: 'unassigned_first', label: 'Sort: unassigned on top' },
  { value: 'assigned_first', label: 'Sort: assigned on top' },
  { value: 'dispo_priority', label: 'Disposition priority' },
  { value: 'dispo_az', label: 'Disposition A–Z' },
  { value: 'dispo_za', label: 'Disposition Z–A' },
  { value: 'pipeline_early', label: 'Pipeline (early)' },
  { value: 'pipeline_late', label: 'Pipeline (late)' },
  { value: 'salesperson_az', label: 'Salesperson A–Z' },
  { value: 'salesperson_za', label: 'Salesperson Z–A' },
  { value: 'name_az', label: 'Name A–Z' },
  { value: 'name_za', label: 'Name Z–A' },
  { value: 'company_az', label: 'Company A–Z' },
  { value: 'company_za', label: 'Company Z–A' },
  { value: 'source_az', label: 'Source A–Z' },
  { value: 'email_az', label: 'Email A–Z' },
  { value: 'phone_az', label: 'Phone A–Z' },
];

export const DEFAULT_LEAD_SORT_KEY = 'hot_first';

export const LEAD_PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
