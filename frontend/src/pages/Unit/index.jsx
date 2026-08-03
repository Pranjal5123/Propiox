import CrudModule from '@/modules/CrudModule/CrudModule';
import DynamicForm from '@/forms/DynamicForm';
import { fields } from './config';

import useLanguage from '@/locale/useLanguage';

export default function Unit() {
  const translate = useLanguage();
  const entity = 'unit';

  const searchConfig = {
    displayLabels: ['unit_number'],
    searchFields: 'unit_number,unit_type,floor',
  };

  const Labels = {
    PANEL_TITLE: translate('units') || 'Units',
    DATATABLE_TITLE: translate('unit_list') || 'Unit Inventory',
    ADD_NEW_ENTITY: translate('add_new_unit') || 'Add New Unit',
    ENTITY_NAME: translate('unit') || 'Unit',
  };

  const config = {
    entity,
    ...Labels,
    fields,
    searchConfig,
    deleteModalLabels: ['unit_number'],
  };

  return (
    <CrudModule
      createForm={<DynamicForm fields={fields} />}
      updateForm={<DynamicForm fields={fields} />}
      config={config}
    />
  );
}
