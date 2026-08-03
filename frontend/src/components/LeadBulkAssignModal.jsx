import { useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Radio, Select, Spin, Typography } from 'antd';
import { TeamOutlined } from '@ant-design/icons';

import { request } from '@/request';
import { appendLeadListFilters } from '@/pages/Lead/leadListFilters';

const { Text } = Typography;

function getLeadAssigneeId(lead) {
  if (!lead?.assigned_to) return null;
  if (typeof lead.assigned_to === 'object') {
    return lead.assigned_to.id != null ? Number(lead.assigned_to.id) : null;
  }
  const id = Number(lead.assigned_to);
  return Number.isNaN(id) ? null : id;
}

function getUnassignedIdsOnView(leads = []) {
  return leads.filter((lead) => !getLeadAssigneeId(lead)).map((lead) => lead.id);
}

export default function LeadBulkAssignModal({
  open,
  onClose,
  onSuccess,
  selectedRowKeys = [],
  dataSource = [],
  listContext = {},
}) {
  const [assignScope, setAssignScope] = useState('unassigned_on_view');
  const [selectedSalespersonId, setSelectedSalespersonId] = useState(null);
  const [salespersonOptions, setSalespersonOptions] = useState([]);
  const [isSalespersonLoading, setIsSalespersonLoading] = useState(false);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [preview, setPreview] = useState(null);

  const unassignedOnViewIds = useMemo(
    () => getUnassignedIdsOnView(dataSource),
    [dataSource]
  );

  const selectedCount = selectedRowKeys.length;
  const cap = preview?.selectedCap || 1000;

  const scopeCounts = useMemo(
    () => ({
      selected: selectedCount,
      unassigned_on_view: unassignedOnViewIds.length,
      unassigned_all: Math.min(preview?.unassignedTotal || 0, cap),
      unassigned_search: Math.min(preview?.unassignedTotal || 0, cap),
    }),
    [cap, preview?.unassignedTotal, selectedCount, unassignedOnViewIds.length]
  );

  const effectiveCount = scopeCounts[assignScope] ?? 0;

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    setAssignScope(
      selectedCount > 0 ? 'selected' : unassignedOnViewIds.length > 0 ? 'unassigned_on_view' : 'unassigned_all'
    );
    setSelectedSalespersonId(null);

    (async () => {
      setIsSalespersonLoading(true);
      setIsPreviewLoading(true);

      const [salesResponse, previewResponse] = await Promise.all([
        request.list({
          entity: 'admin',
          options: { filter: 'role', equal: 'employee', page: 1, items: 500 },
        }),
        (() => {
          const previewOptions = appendLeadListFilters({
            page: listContext.page || 1,
            items: listContext.items || 25,
            ...(listContext.q ? { q: listContext.q } : {}),
            ...(listContext.fields ? { fields: listContext.fields } : {}),
            ...(listContext.assignment ? { assignment: listContext.assignment } : {}),
            ...(listContext.dispo ? { dispo: listContext.dispo } : {}),
            ...(listContext.pipeline ? { pipeline: listContext.pipeline } : {}),
            ...(listContext.assignedTo ? { assignedTo: listContext.assignedTo } : {}),
          });
          const params = new URLSearchParams();
          Object.entries(previewOptions).forEach(([key, val]) => {
            if (val !== undefined && val !== null && val !== '') {
              params.set(key, String(val));
            }
          });
          return request.get({
            entity: `lead/bulk-assign-preview?${params.toString()}`,
          });
        })(),
      ]);

      if (cancelled) return;

      setIsSalespersonLoading(false);
      setIsPreviewLoading(false);

      if (salesResponse?.success) {
        const options = (salesResponse.result || []).map((person) => {
          const name = [person.name, person.surname].filter(Boolean).join(' ');
          const code = person.salesperson_code ? `${person.salesperson_code} — ` : '';
          return {
            value: person.id,
            label: `${code}${name || person.email}`,
          };
        });
        setSalespersonOptions(options);
      }

      if (previewResponse?.success) {
        setPreview(previewResponse.result);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, listContext, selectedCount, unassignedOnViewIds.length]);

  const handleAssign = async () => {
    if (!selectedSalespersonId) return;

    let ids = [];
    let scope = assignScope;

    if (assignScope === 'selected') {
      ids = selectedRowKeys;
    } else if (assignScope === 'unassigned_on_view') {
      ids = unassignedOnViewIds;
      scope = 'unassigned_on_view';
    } else {
      scope = assignScope === 'unassigned_search' ? 'unassigned_all' : assignScope;
    }

    setIsSubmitting(true);
    const response = await request.post({
      entity: 'lead/bulk-assign',
      jsonData: {
        scope,
        ids,
        salespersonId: selectedSalespersonId,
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
            assignedTo: listContext.assignedTo || null,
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

  const scopeOptions = [
    {
      value: 'unassigned_on_view',
      label: `All unassigned on this page (${scopeCounts.unassigned_on_view})`,
      disabled: scopeCounts.unassigned_on_view === 0,
    },
    {
      value: 'unassigned_all',
      label: `All unassigned leads — up to ${cap} (${preview?.unassignedTotal ?? '…'})`,
      disabled: !preview?.unassignedTotal,
    },
  ];

  if (preview?.hasSearch) {
    scopeOptions.push({
      value: 'unassigned_search',
      label: `Unassigned matching search — up to ${cap} (${preview?.unassignedTotal ?? '…'})`,
      disabled: !preview?.unassignedTotal,
    });
  }

  if (selectedCount > 0) {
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
          <TeamOutlined style={{ marginRight: 8 }} />
          Assign leads to salesperson
        </span>
      }
      open={open}
      onOk={async () => {
        const ok = await handleAssign();
        if (ok) onClose?.();
      }}
      onCancel={onClose}
      confirmLoading={isSubmitting}
      okText={`Assign ${effectiveCount || ''} lead${effectiveCount === 1 ? '' : 's'}`}
      okButtonProps={{
        disabled: !selectedSalespersonId || effectiveCount === 0,
      }}
      width={520}
      destroyOnClose
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="Pick a salesperson and how many leads to assign. Use “Unassigned on this page” or “All unassigned” — no need to tick each row. Tip: sort by Unassigned first to review faster."
      />

      <Text strong style={{ display: 'block', marginBottom: 8 }}>
        Salesperson
      </Text>
      <Select
        placeholder="Select salesperson"
        style={{ width: '100%', marginBottom: 16 }}
        loading={isSalespersonLoading}
        value={selectedSalespersonId}
        onChange={setSelectedSalespersonId}
        options={salespersonOptions}
        showSearch
        optionFilterProp="label"
      />

      <Text strong style={{ display: 'block', marginBottom: 8 }}>
        Which leads to assign?
      </Text>
      {isPreviewLoading ? (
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
          message={`Only the first ${cap} leads will be assigned per action.`}
        />
      )}
    </Modal>
  );
}
