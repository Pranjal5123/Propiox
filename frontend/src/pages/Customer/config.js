export const fields = {
  company: {
    type: 'string',
    required: true,
  },
  managerName: {
    type: 'string',
    required: true,
  },
  managerSurname: {
    type: 'string',
    required: true,
  },
  country: {
    type: 'country',
    // color: 'red',
  },
  address: {
    type: 'string',
  },
  phone: {
    type: 'phone',
  },
  email: {
    type: 'email',
  },
  source: {
    type: 'string',
  },
  service: {
    type: 'string',
  },
  remarks: {
    type: 'textarea',
  },
  priority: {
    type: 'selectWithTranslation',
    renderAsTag: true,
    label: 'Priority',
    options: [
      { value: 'low', label: 'Low', color: 'green' },
      { value: 'medium', label: 'Medium', color: 'orange' },
      { value: 'high', label: 'High', color: 'red' },
    ],
  },
  assigned_to: {
    type: 'async',
    label: 'Assigned To',
    displayLabels: ['name', 'surname'],
    dataIndex: ['assigned_to', 'name'],
    entity: 'admin',
    outputValue: 'id',
  },
};
