import { DISPO_OPTIONS } from '@/constants/leadPipeline';

export const fields = {
  firstName: {
    type: 'string',
    required: true,
  },
  lastName: {
    type: 'string',
    required: true,
  },
  email: {
    type: 'email',
    required: true,
  },
  phone: {
    type: 'phone',
    required: true,
  },
  address: {
    type: 'string',
  },
  pipeline_stage: {
    type: 'select',
    label: 'Pipeline Stage',
    renderAsTag: true,
    options: [
      { value: 'New Lead', label: 'New Lead', color: 'blue' },
      { value: 'Contacted', label: 'Contacted', color: 'cyan' },
      { value: 'Qualified', label: 'Qualified', color: 'green' },
      { value: 'Site Visit', label: 'Site Visit', color: 'gold' },
      { value: 'Negotiation', label: 'Negotiation', color: 'orange' },
      { value: 'Booked', label: 'Booked', color: 'lime' },
      { value: 'Closed', label: 'Closed', color: 'purple' },
    ],
    defaultValue: 'New Lead',
  },
  assigned_to: {
    type: 'async',
    label: 'Salesperson',
    displayLabels: ['salesperson_code', 'name', 'surname'],
    dataIndex: ['assigned_to', 'name'],
    entity: 'admin',
    outputValue: 'id',
    requestOptions: { filter: 'role', equal: 'employee' },
  },
  dispo: {
    type: 'select',
    renderAsTag: true,
    label: 'Disposition',
    options: DISPO_OPTIONS,
  },
  notes: {
    type: 'textarea',
  },
  source: {
    type: 'string',
  },
};
