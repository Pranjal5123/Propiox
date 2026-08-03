const ROLE_DISPLAY = {
  owner: {
    label: 'Account Owner',
    tone: 'admin',
    scope: 'Full access to every lead, booking, and pipeline metric across the team.',
    permissions: ['Full pipeline view', 'Create & import leads', 'Bulk actions'],
  },
  admin: {
    label: 'Admin',
    tone: 'admin',
    scope: 'Full access to every lead, booking, and pipeline metric across the team.',
    permissions: ['Full pipeline view', 'Create & import leads', 'Bulk actions'],
  },
  manager: {
    label: 'Manager',
    tone: 'admin',
    scope: 'Full access to every lead, booking, and pipeline metric across the team.',
    permissions: ['Full pipeline view', 'Create & import leads', 'Team oversight'],
  },
  employee: {
    label: 'Salesperson',
    tone: 'sales',
    scope: 'Personal workspace — metrics and leads assigned to you or created by you.',
    permissions: ['Assigned leads only', 'View & edit pipeline', 'No lead creation'],
  },
  create_only: {
    label: 'Create Only',
    tone: 'neutral',
    scope: 'Limited access focused on creating records.',
    permissions: ['Create records', 'Read access'],
  },
  read_only: {
    label: 'Read Only',
    tone: 'neutral',
    scope: 'View-only access without editing or creating records.',
    permissions: ['View records', 'No edits'],
  },
};

export function getRoleDisplay(role) {
  return (
    ROLE_DISPLAY[role] || {
      label: role ? String(role).replace(/_/g, ' ') : 'User',
      tone: 'neutral',
      scope: 'Signed in to the CRM workspace.',
      permissions: [],
    }
  );
}
