import React from 'react';
import CrudModule from '@/modules/CrudModule/CrudModule';
import DynamicForm from '@/forms/DynamicForm';
import { fields } from './config';
import useLanguage from '@/locale/useLanguage';

export default function Booking() {
  const translate = useLanguage();
  const entity = 'booking';
  
  const searchConfig = {
    displayLabels: ['unit_number'],
    searchFields: 'unit_number',
    outputValue: 'id',
  };

  const Labels = {
    PANEL_TITLE: translate('bookings') || 'Bookings',
    DATATABLE_TITLE: translate('booking_list') || 'Bookings List',
    ADD_NEW_ENTITY: translate('add_new_booking') || 'Add New Booking',
    ENTITY_NAME: translate('booking') || 'Booking',
  };

  const deleteModalLabels = ['unit_number'];

  const config = {
    entity,
    ...Labels,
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
