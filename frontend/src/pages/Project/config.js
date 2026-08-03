export const fields = {
  name: {
    type: 'string',
    required: true,
    label: 'Project Name',
  },
  location: {
    type: 'string',
    label: 'Location',
  },
  status: {
    type: 'select',
    renderAsTag: true,
    options: [
      { value: 'planning', label: 'Planning', color: 'blue' },
      { value: 'active', label: 'Active', color: 'green' },
      { value: 'completed', label: 'Completed', color: 'purple' },
      { value: 'on_hold', label: 'On Hold', color: 'orange' },
    ],
    defaultValue: 'active',
  },
  description: {
    type: 'textarea',
    label: 'Description',
  },
};
