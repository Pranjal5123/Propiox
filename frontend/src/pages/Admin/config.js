export const fields = {
  name: {
    type: 'string',
    required: true,
    label: 'First Name',
  },
  surname: {
    type: 'string',
    required: true,
    label: 'Last Name',
  },
  email: {
    type: 'email',
    required: true,
    label: 'Email',
  },
  phone: {
    type: 'phone',
    label: 'Phone',
  },
  salesperson_code: {
    type: 'string',
    label: 'Salesperson ID',
    disableForForm: true,
    disableForUpdate: true,
  },
  role: {
    type: 'select',
    renderAsTag: true,
    label: 'Role',
    options: [
      { value: 'owner', label: 'Account Owner', color: 'gold' },
      { value: 'admin', label: 'Admin', color: 'purple' },
      { value: 'manager', label: 'Manager', color: 'blue' },
      { value: 'employee', label: 'Salesperson', color: 'cyan' },
      { value: 'create_only', label: 'Create Only', color: 'default' },
      { value: 'read_only', label: 'Read Only', color: 'default' },
    ],
  },
  enabled: {
    type: 'boolean',
    label: 'Active',
  },
  email_verified: {
    type: 'boolean',
    label: 'Email Verified',
  },
  last_login: {
    type: 'date',
    label: 'Last Login',
  },
  created_at: {
    type: 'date',
    label: 'Joined',
  },
};
