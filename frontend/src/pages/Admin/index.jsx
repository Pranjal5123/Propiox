import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';

import CrudModule from '@/modules/CrudModule/CrudModule';
import AdminForm from '@/forms/AdminForm';
import useLanguage from '@/locale/useLanguage';
import { selectCurrentAdmin } from '@/redux/auth/selectors';

import { fields } from './config';

const MANAGER_ROLES = ['admin', 'owner'];

export default function AdminUsers() {
  const translate = useLanguage();
  const currentAdmin = useSelector(selectCurrentAdmin);

  if (!MANAGER_ROLES.includes(currentAdmin?.role)) {
    return <Navigate to="/" replace />;
  }

  const entity = 'admin';
  const searchConfig = {
    displayLabels: ['name', 'surname', 'email'],
    searchFields: 'name,surname,email,phone',
  };
  const deleteModalLabels = ['name', 'surname', 'email'];

  const Labels = {
    PANEL_TITLE: translate('users') || 'Users',
    DATATABLE_TITLE: translate('users_list') || 'CRM Users',
    ADD_NEW_ENTITY: translate('add_new_user') || 'Add New User',
    ENTITY_NAME: translate('user') || 'User',
  };

  const isOwner = currentAdmin?.role === 'owner';

  const config = {
    entity,
    ...Labels,
    fields,
    searchConfig,
    deleteModalLabels,
  };

  return (
    <CrudModule
      createForm={<AdminForm isForAdminOwner={isOwner} />}
      updateForm={<AdminForm isUpdateForm isForAdminOwner={isOwner} />}
      config={config}
    />
  );
}
