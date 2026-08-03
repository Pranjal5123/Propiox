import { useEffect, useState } from 'react';

import { useDispatch, useSelector } from 'react-redux';
import { crud } from '@/redux/crud/actions';
import { useCrudContext } from '@/context/crud';
import { selectCreatedItem } from '@/redux/crud/selectors';
import * as crudTypes from '@/redux/crud/types';

import useLanguage from '@/locale/useLanguage';

import { App, Button, Form } from 'antd';
import Loading from '@/components/Loading';
import LeadDuplicateModal from '@/components/LeadDuplicateModal';
import { isLeadDuplicateResponse, submitLeadCreate } from '@/utils/leadCreate';

export default function CreateForm({ config, formElements, withUpload = false }) {
  let { entity } = config;
  const dispatch = useDispatch();
  const { notification } = App.useApp();
  const { isLoading, isSuccess } = useSelector(selectCreatedItem);
  const { crudContextAction } = useCrudContext();
  const { panel, collapsedBox, readBox } = crudContextAction;
  const [form] = Form.useForm();
  const translate = useLanguage();

  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState([]);
  const [hiddenDuplicate, setHiddenDuplicate] = useState(false);
  const [pendingLeadValues, setPendingLeadValues] = useState(null);

  const finishLeadCreate = (result, merged = false) => {
    dispatch({
      type: crudTypes.REQUEST_SUCCESS,
      keyState: 'create',
      payload: result,
    });
    dispatch({
      type: crudTypes.CURRENT_ITEM,
      payload: result,
    });
    readBox.open();
    collapsedBox.open();
    panel.open();
    form.resetFields();
    dispatch(crud.resetAction({ actionType: 'create' }));
    dispatch(crud.list({ entity }));
    notification.success({
      message: merged ? 'Lead merged' : 'Lead created',
      description: merged
        ? 'New details were merged into the existing lead.'
        : 'The lead was saved successfully.',
    });
  };

  const handleLeadSubmit = async (fieldsValue, mergeIntoId = null) => {
    setLeadSubmitting(true);
    try {
      const response = await submitLeadCreate({ values: fieldsValue, mergeIntoId });
      if (isLeadDuplicateResponse(response)) {
        setPendingLeadValues(fieldsValue);
        setDuplicateMatches(response.matches || []);
        setHiddenDuplicate(Boolean(response.hiddenDuplicate));
        setDuplicateOpen(true);
        return;
      }
      if (response?.success) {
        setDuplicateOpen(false);
        setPendingLeadValues(null);
        finishLeadCreate(response.result, Boolean(response.merged));
      } else {
        notification.error({
          message: 'Failed to create lead',
          description: response?.message || 'Please try again.',
        });
      }
    } finally {
      setLeadSubmitting(false);
    }
  };

  const onSubmit = (fieldsValue) => {
    if (fieldsValue.file && withUpload) {
      fieldsValue.file = fieldsValue.file[0].originFileObj;
    }

    if (entity === 'lead') {
      handleLeadSubmit(fieldsValue);
      return;
    }

    dispatch(crud.create({ entity, jsonData: fieldsValue, withUpload }));
  };

  useEffect(() => {
    if (entity === 'lead') return;
    if (isSuccess) {
      readBox.open();
      collapsedBox.open();
      panel.open();
      form.resetFields();
      dispatch(crud.resetAction({ actionType: 'create' }));
      dispatch(crud.list({ entity }));
    }
  }, [isSuccess, entity]);

  const handleDuplicateSkip = () => {
    setDuplicateOpen(false);
    setPendingLeadValues(null);
    setDuplicateMatches([]);
    setHiddenDuplicate(false);
  };

  const handleDuplicateMerge = async (leadId) => {
    if (!pendingLeadValues) return;
    await handleLeadSubmit(pendingLeadValues, leadId);
  };

  const formLoading = entity === 'lead' ? leadSubmitting : isLoading;

  return (
    <>
      <Loading isLoading={formLoading}>
        <Form form={form} layout="vertical" onFinish={onSubmit}>
          {formElements}
          <Form.Item>
            <Button type="primary" htmlType="submit">
              {translate('Submit')}
            </Button>
          </Form.Item>
        </Form>
      </Loading>

      {entity === 'lead' && (
        <LeadDuplicateModal
          open={duplicateOpen}
          matches={duplicateMatches}
          hiddenDuplicate={hiddenDuplicate}
          loading={leadSubmitting}
          onSkip={handleDuplicateSkip}
          onMerge={handleDuplicateMerge}
        />
      )}
    </>
  );
}
