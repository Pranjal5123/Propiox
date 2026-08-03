import { Button, Select } from 'antd';
import { ClearOutlined, FilterOutlined } from '@ant-design/icons';

import {
  DEFAULT_LEAD_FILTERS,
  hasActiveLeadFilters,
  LEAD_ASSIGNMENT_FILTER_OPTIONS,
  LEAD_DISPO_FILTER_OPTIONS,
  LEAD_PIPELINE_FILTER_OPTIONS,
} from '@/pages/Lead/leadListFilters';

export default function LeadListFilters({
  value = DEFAULT_LEAD_FILTERS,
  onChange,
  salespersonOptions = [],
  showSalespersonFilter = false,
  loadingSalespersons = false,
}) {
  const patch = (partial) => onChange?.({ ...value, ...partial });
  const filtersActive = hasActiveLeadFilters(value);

  const handleClearFilters = () => {
    onChange?.({ ...DEFAULT_LEAD_FILTERS });
  };

  return (
    <div className="crm-list-toolbar__filters">
      <Select
        size="middle"
        className="crm-list-toolbar__filter"
        value={value.assignment || 'all'}
        onChange={(assignment) =>
          patch({
            assignment,
            ...(assignment === 'unassigned' ? { assignedTo: null } : {}),
          })
        }
        options={LEAD_ASSIGNMENT_FILTER_OPTIONS}
        popupMatchSelectWidth={false}
        suffixIcon={<FilterOutlined />}
        aria-label="Filter by assignment"
      />
      <Select
        size="middle"
        className="crm-list-toolbar__filter crm-list-toolbar__filter--dispo"
        value={value.dispo || ''}
        onChange={(dispo) => patch({ dispo: dispo || '' })}
        options={LEAD_DISPO_FILTER_OPTIONS}
        popupMatchSelectWidth={false}
        showSearch
        optionFilterProp="label"
        aria-label="Filter by disposition"
      />
      <Select
        size="middle"
        className="crm-list-toolbar__filter"
        value={value.pipeline || ''}
        onChange={(pipeline) => patch({ pipeline: pipeline || '' })}
        options={LEAD_PIPELINE_FILTER_OPTIONS}
        popupMatchSelectWidth={false}
        showSearch
        optionFilterProp="label"
        aria-label="Filter by pipeline stage"
      />
      {showSalespersonFilter && (
        <Select
          size="middle"
          allowClear
          showSearch
          loading={loadingSalespersons}
          className="crm-list-toolbar__filter crm-list-toolbar__filter--salesperson"
          placeholder="All salespeople"
          value={value.assignedTo || undefined}
          onChange={(assignedTo) =>
            patch({
              assignedTo: assignedTo || null,
              assignment: assignedTo ? 'all' : value.assignment,
            })
          }
          options={salespersonOptions}
          optionFilterProp="label"
          popupMatchSelectWidth={false}
          aria-label="Filter by salesperson"
        />
      )}
      {filtersActive && (
        <Button
          size="middle"
          type="default"
          className="crm-list-toolbar__clear-filters"
          icon={<ClearOutlined />}
          onClick={handleClearFilters}
          aria-label="Clear filters"
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}
