import CrudModule from '@/modules/CrudModule/CrudModule';
import DynamicForm from '@/forms/DynamicForm';
import { fields as baseFields } from './config';

import useLanguage from '@/locale/useLanguage';
import { useSelector } from 'react-redux';
import { selectCurrentAdmin } from '@/redux/auth/selectors';

export default function Customer() {
  const translate = useLanguage();
  const currentAdmin = useSelector(selectCurrentAdmin);
  const entity = 'client';
  const searchConfig = {
    displayLabels: ['company'],
    searchFields: 'company',
  };
  const deleteModalLabels = ['company'];

  const Labels = {
    PANEL_TITLE: translate('client'),
    DATATABLE_TITLE: translate('client_list'),
    ADD_NEW_ENTITY: translate('add_new_client'),
    ENTITY_NAME: translate('client'),
  };
  const configPage = {
    entity,
    ...Labels,
  };
  
  // Filter fields based on role
  let fields = { ...baseFields };
  if (currentAdmin?.role === 'employee') {
    delete fields.priority;
    delete fields.assigned_to;
  }

  const config = {
    ...configPage,
    fields,
    searchConfig,
    deleteModalLabels,
  };
  return (
    <CrudModule
      createForm={<DynamicForm fields={fields} />}
      updateForm={<DynamicForm fields={fields} />}
      config={config}
    />
  );
}
