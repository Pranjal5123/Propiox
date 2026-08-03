export const fields = {
  taxName: {
    type: 'string',
    required: true,
    label: 'Tax Name',
  },
  taxValue: {
    type: 'number',
    required: true,
    label: 'Tax Value (%)',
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
