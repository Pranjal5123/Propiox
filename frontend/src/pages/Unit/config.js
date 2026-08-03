export const fields = {
  project_id: {
    type: 'async',
    label: 'Project',
    displayLabels: ['name'],
    dataIndex: ['project', 'name'],
    entity: 'project',
    outputValue: 'id',
    required: true,
  },
  unit_number: {
    type: 'string',
    required: true,
    label: 'Unit Number',
  },
  floor: {
    type: 'string',
    label: 'Floor',
  },
  unit_type: {
    type: 'string',
    label: 'Unit Type',
  },
  area_sqft: {
    type: 'number',
    label: 'Area (sq ft)',
  },
  price: {
    type: 'currency',
    required: true,
    currencyCode: 'INR',
    currencySymbol: '₹',
  },
  status: {
    type: 'select',
    renderAsTag: true,
    options: [
      { value: 'available', label: 'Available', color: 'green' },
      { value: 'hold', label: 'On Hold', color: 'orange' },
      { value: 'booked', label: 'Booked', color: 'blue' },
      { value: 'sold', label: 'Sold', color: 'purple' },
    ],
    defaultValue: 'available',
  },
};
