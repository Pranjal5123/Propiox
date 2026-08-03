import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Radio, Spin, Typography } from 'antd';
import { UserDeleteOutlined } from '@ant-design/icons';

import { request } from '@/request';
import { appendLeadListFilters } from '@/pages/Lead/leadListFilters';
import { getAssignedLeadIds } from '@/pages/Lead/leadAssignmentUtils';

const { Text } = Typography;

export default function LeadBulkUnassignModal({
  open,
  onClose,
  onSuccess,
  selectedRowKeys = [],
  dataSource = [],
  listContext = {},
  fixedSalespersonId = null,
  fixedSalespersonLabel = '',
  fixedAssignedCount = null,
}) {
  const [assignScope, setAssignScope] = useState('selected');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCountLoading, setIsCountLoading] = useState(false);
  const [salespersonAssignedTotal, setSalespersonAssignedTotal] = useState(
    fixedAssignedCount ?? null
  );

  const assignedOnViewIds = useMemo(() => getAssignedLeadIds(dataSource), [dataSource]);
  const selectedCount = selectedRowKeys.length;
  const cap = 1000;
  const isSalespersonMode = Boolean(fixedSalespersonId);

  useEffect(() => {
    if (!open) return undefined;

    if (isSalespersonMode) {
      setAssignScope('all_for_salesperson');
      if (fixedAssignedCount != null) {
        setSalespersonAssignedTotal(fixedAssignedCount);
        return undefined;
      }

      let cancelled = false;
      (async () => {
        setIsCountLoading(true);
        const response = await request.get({ entity: 'lead/salesperson-reports' });
        if (cancelled) return;
        setIsCountLoading(false);
        if (response?.success) {
          const row = (response.result?.salespeople || []).find(
            (person) => Number(person.id) === Number(fixedSalespersonId)
          );
          setSalespersonAssignedTotal(row?.totalLeads ?? 0);
        }
      })();

      return () => {
        cancelled = true;
      };
    }

    setAssignScope(selectedCount > 0 ? 'selected' : 'assigned_on_view');
    return undefined;
  }, [open, fixedAssignedCount, fixedSalespersonId, isSalespersonMode, selectedCount]);

  const scopeCounts = useMemo(
    () => ({
      selected: selectedCount,
      assigned_on_view: assignedOnViewIds.length,
      all_for_salesperson: Math.min(salespersonAssignedTotal || 0, cap),
    }),
    [assignedOnViewIds.length, cap, salespersonAssignedTotal, selectedCount]
  );

  const effectiveCount = scopeCounts[assignScope] ?? 0;

  const handleUnassign = async () => {
    let ids = [];
    let scope = assignScope;

    if (assignScope === 'selected') {
      ids = selectedRowKeys;
    } else if (assignScope === 'assigned_on_view') {
      ids = assignedOnViewIds;
      scope = 'assigned_on_view';
    } else if (assignScope === 'all_for_salesperson') {
      scope = 'all_for_salesperson';
    }

    setIsSubmitting(true);
    const response = await request.post({
      entity: 'lead/bulk-unassign',
      jsonData: {
        scope,
        ids,
        ...(isSalespersonMode ? { salespersonId: fixedSalespersonId } : {}),
        ...appendLeadListFilters(
          {
            q: listContext.q || '',
            fields: listContext.fields || '',
            page: listContext.page || 1,
            items: listContext.items || 25,
            sortKey: listContext.sortKey || '',
          },
          {
            assignment: listContext.assignment || 'all',
            dispo: listContext.dispo || '',
            pipeline: listContext.pipeline || '',
            assignedTo: listContext.assignedTo || fixedSalespersonId || null,
          }
        ),
      },
      notifyOnSuccess: false,
      notifyOnFailed: false,
    });
    setIsSubmitting(false);

    if (!response?.success) return false;

    onSuccess?.(response);
    return true;
  };

  const scopeOptions = isSalespersonMode
    ? [
        {
          value: 'all_for_salesperson',
          label: `All leads assigned to ${fixedSalespersonLabel || 'this salesperson'} (${salespersonAssignedTotal ?? '…'})`,
          disabled: !salespersonAssignedTotal,
        },
      ]
    : [
        {
          value: 'assigned_on_view',
          label: `All assigned on this page (${scopeCounts.assigned_on_view})`,
          disabled: scopeCounts.assigned_on_view === 0,
        },
      ];

  if (!isSalespersonMode && selectedCount > 0) {
    scopeOptions.unshift({
      value: 'selected',
      label: `Manually selected (${selectedCount})`,
      disabled: false,
    });
  }

  return (
    <Modal
      title={
        <span>
          <UserDeleteOutlined style={{ marginRight: 8 }} />
          Unassign leads
        </span>
      }
      open={open}
      onOk={async () => {
        const ok = await handleUnassign();
        if (ok) onClose?.();
      }}
      onCancel={onClose}
      confirmLoading={isSubmitting}
      okText={`Unassign ${effectiveCount || ''} lead${effectiveCount === 1 ? '' : 's'}`}
      okButtonProps={{
        danger: true,
        disabled: effectiveCount === 0,
      }}
      width={520}
      destroyOnClose
    >
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message={
          isSalespersonMode
            ? `This removes the salesperson assignment from ${fixedSalespersonLabel || 'the selected salesperson'}'s leads. Leads stay in the CRM as unassigned.`
            : 'Selected leads will be cleared from their salesperson and become unassigned. Leads are not deleted.'
        }
      />

      <Text strong style={{ display: 'block', marginBottom: 8 }}>
        Which leads should be unassigned?
      </Text>
      {isCountLoading ? (
        <div style={{ textAlign: 'center', padding: 16 }}>
          <Spin />
        </div>
      ) : (
        <Radio.Group
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          value={assignScope}
          onChange={(e) => setAssignScope(e.target.value)}
          options={scopeOptions}
        />
      )}

      {effectiveCount > cap && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 12 }}
          message={`Only the first ${cap} leads will be unassigned per action.`}
        />
      )}
    </Modal>
  );
}
