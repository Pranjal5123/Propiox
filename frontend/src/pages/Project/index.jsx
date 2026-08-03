import CrudModule from '@/modules/CrudModule/CrudModule';
import DynamicForm from '@/forms/DynamicForm';
import { fields } from './config';

import useLanguage from '@/locale/useLanguage';

export default function Project() {
  const translate = useLanguage();
  const entity = 'project';

  const searchConfig = {
    displayLabels: ['name'],
    searchFields: 'name,location',
  };

  const Labels = {
    PANEL_TITLE: translate('projects') || 'Projects',
    DATATABLE_TITLE: translate('project_list') || 'Project List',
    ADD_NEW_ENTITY: translate('add_new_project') || 'Add New Project',
    ENTITY_NAME: translate('project') || 'Project',
  };

  const config = {
    entity,
    ...Labels,
    fields,
    searchConfig,
    deleteModalLabels: ['name'],
  };

  return (
    <CrudModule
      createForm={<DynamicForm fields={fields} />}
      updateForm={<DynamicForm fields={fields} />}
      config={config}
    />
  );
}
