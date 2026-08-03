export const fields = {
  name: {
    type: 'string',
    required: true,
    label: 'Name',
  },
  description: {
    type: 'textarea',
    label: 'Description',
  },
  isDefault: {
    type: 'boolean',
    label: 'Default',
  },
  enabled: {
    type: 'boolean',
    label: 'Enabled',
    defaultValue: true,
  },
};
