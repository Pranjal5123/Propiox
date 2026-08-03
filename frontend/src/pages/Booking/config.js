export const fields = {
  lead_id: {
    type: 'async',
    label: 'Lead',
    displayLabels: ['firstName', 'lastName'],
    dataIndex: ['lead_id', 'firstName'],
    entity: 'lead',
    outputValue: 'id',
    required: true,
  },
  unit_id: {
    type: 'async',
    label: 'Unit',
    displayLabels: ['unit_number'],
    dataIndex: ['unit_id', 'unit_number'],
    entity: 'unit',
    outputValue: 'id',
    requestOptions: { filter: 'status', equal: 'available' },
    required: true,
  },
  unit_number: {
    type: 'string',
    required: true,
  },
  price: {
    type: 'currency',
    required: true,
    currencyCode: 'INR',
    currencySymbol: '₹',
  },
  status: {
    type: 'select',
    options: [
      { value: 'pending', label: 'Pending', color: 'orange' },
      { value: 'approved', label: 'Approved', color: 'green' },
      { value: 'rejected', label: 'Rejected', color: 'red' },
    ],
    defaultValue: 'pending',
  },
  assigned_to: {
    type: 'async',
    label: 'Salesperson',
    displayLabels: ['name', 'surname'],
    dataIndex: ['assigned_to', 'name'],
    entity: 'admin',
    outputValue: 'id',
    requestOptions: { filter: 'role', equal: 'employee' },
  },
};
