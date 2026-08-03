import CrudModule from '@/modules/CrudModule/CrudModule';
import DynamicForm from '@/forms/DynamicForm';
import { fields as baseFields } from './config';
import {
  DEFAULT_LEAD_SORT_KEY,
  LEAD_PAGE_SIZE_OPTIONS,
  LEAD_SORT_OPTIONS,
} from './leadSortOptions';

import useLanguage from '@/locale/useLanguage';
import { useSelector } from 'react-redux';
import { selectCurrentAdmin } from '@/redux/auth/selectors';

export default function Lead() {
  const translate = useLanguage();
  const currentAdmin = useSelector(selectCurrentAdmin);
  const entity = 'lead';
  const searchConfig = {
    displayLabels: ['firstName', 'lastName', 'email'],
    searchFields: 'firstName,lastName,email,phone,salesperson',
  };
  const deleteModalLabels = ['firstName', 'lastName', 'email'];

  const Labels = {
    PANEL_TITLE: translate('lead'),
    
    DATATABLE_TITLE: translate('lead_list'),
    ADD_NEW_ENTITY: translate('add_new_lead'),
    ENTITY_NAME: translate('lead'),
  };

  let fields = { ...baseFields };
  if (currentAdmin?.role === 'employee') {
    delete fields.assigned_to;
  }

  const config = {
    entity,
    ...Labels,
    fields,
    searchConfig,
    deleteModalLabels,
    disableAdd: currentAdmin?.role === 'employee',
    enableBulkLeadActions: ['admin', 'owner'].includes(currentAdmin?.role),
    leadSortOptions: LEAD_SORT_OPTIONS,
    defaultLeadSortKey: DEFAULT_LEAD_SORT_KEY,
    leadPageSizeOptions: LEAD_PAGE_SIZE_OPTIONS,
    defaultLeadPageSize: 25,
  };

  return (
    <CrudModule
      createForm={<DynamicForm fields={fields} />}
      updateForm={<DynamicForm fields={fields} />}
      config={config}
    />
  );
}