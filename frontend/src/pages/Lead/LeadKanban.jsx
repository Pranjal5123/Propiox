import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Typography,
  Spin,
  Badge,
  Tag,
  notification,
  Select,
  Modal,
  Form,
  InputNumber,
  Input,
  Button,
  Skeleton,
} from 'antd';
import {
  PhoneOutlined,
  UserOutlined,
  ClockCircleOutlined,
  TagsOutlined,
  FireOutlined,
  AlertOutlined,
  PlusCircleOutlined,
  InboxOutlined,
  FileExcelOutlined,
} from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { ExclamationCircleOutlined } from '@ant-design/icons';
import request from '@/request/request';
import { useSelector } from 'react-redux';
import { selectTheme } from '@/redux/theme/selectors';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import {
  PIPELINE_STAGES,
  DISPO_OPTIONS,
  isNotInterestedLead,
  getAssigneeName,
} from '@/constants/leadPipeline';
import LeadDetailDrawer from './LeadDetailDrawer';

const { Title, Text } = Typography;

const formatINRInput = (value) => {
  if (value === undefined || value === null || value === '') return '';
  return `₹ ${String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
};
const parseINRInput = (value) => String(value || '').replace(/[₹,\s]/g, '');
const KANBAN_PAGE_SIZE = 200;

function mergeUniqueLeads(current = [], incoming = []) {
  if (!Array.isArray(incoming) || incoming.length === 0) return current;
  const seen = new Set(current.map((lead) => lead?.id).filter(Boolean));
  const merged = [...current];
  incoming.forEach((lead) => {
    const key = lead?.id;
    if (!key || !seen.has(key)) {
      if (key) seen.add(key);
      merged.push(lead);
    }
  });
  return merged;
}

function KanbanSkeleton() {
  return (
    <div className="kanban-board-viewport">
      <div className="kanban-board--loading">
        {PIPELINE_STAGES.map((stage) => (
          <div key={stage} className="kanban-skeleton-column">
            <Skeleton active paragraph={{ rows: 0 }} title={{ width: '60%' }} />
            <Skeleton active paragraph={{ rows: 3 }} style={{ marginTop: 16 }} />
            <Skeleton active paragraph={{ rows: 2 }} style={{ marginTop: 8 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LeadKanban() {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [drawerLead, setDrawerLead] = useState(null);
  const [availableUnits, setAvailableUnits] = useState([]);
  const [unitsLoading, setUnitsLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [isExportingDispositions, setIsExportingDispositions] = useState(false);
  const [form] = Form.useForm();
  const [searchParams] = useSearchParams();
  const focusedStage = searchParams.get('stage');
  const currentTheme = useSelector(selectTheme);
  const currentAdmin = useSelector(selectCurrentAdmin);
  const isAdmin = ['admin', 'owner'].includes(currentAdmin?.role);
  const isDark = currentTheme === 'dark';
  const hasLoadedRef = useRef(false);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    try {
      const firstPage = await request.list({
        entity: 'lead',
        options: { page: 1, items: KANBAN_PAGE_SIZE, sortKey: 'hot_first' },
      });
      if (!firstPage?.success) {
        setLoading(false);
        return;
      }

      const firstBatch = Array.isArray(firstPage.result) ? firstPage.result : [];
      const total = parseInt(firstPage?.pagination?.count, 10) || firstBatch.length;
      const totalPages = Math.max(1, Math.ceil(total / KANBAN_PAGE_SIZE));

      setLeads(firstBatch);
      setLoading(false);

      if (totalPages <= 1) return;

      for (let page = 2; page <= totalPages; page += 1) {
        const nextPage = await request.list({
          entity: 'lead',
          options: { page, items: KANBAN_PAGE_SIZE, sortKey: 'hot_first' },
        });
        if (!nextPage?.success) break;
        setLeads((prev) => mergeUniqueLeads(prev, nextPage.result || []));
      }
    } catch (error) {
      notification.error({ message: 'Failed to load leads', description: error.message });
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasLoadedRef.current) return;
    hasLoadedRef.current = true;
    fetchLeads();
  }, [fetchLeads]);

  const fetchAvailableUnits = async () => {
    setUnitsLoading(true);
    try {
      const response = await request.filter({ entity: 'unit', options: { filter: 'status', equal: 'available' } });
      if (response.success) {
        setAvailableUnits(response.result || []);
      }
    } catch (error) {
      console.error('Error fetching units:', error);
    }
    setUnitsLoading(false);
  };

  const handleDragStart = (e, lead) => {
    e.dataTransfer.setData('leadId', String(lead.id));
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = async (e, newStage) => {
    e.preventDefault();
    const leadId = e.dataTransfer.getData('leadId');
    if (!leadId) return;

    if (newStage === 'Booked') {
      notification.warning({
        message: 'Use the Book action',
        description: 'Move leads to Booked by creating a booking from the card or detail drawer.',
      });
      return;
    }

    const leadIdInt = parseInt(leadId, 10);
    const lead = leads.find((l) => l.id === leadIdInt);

    if (lead && lead.pipeline_stage !== newStage) {
      setLeads((prev) =>
        prev.map((l) => (l.id === leadIdInt ? { ...l, pipeline_stage: newStage, daysInStage: 0 } : l))
      );

      try {
        const res = await request.update({
          entity: 'lead',
          id: leadIdInt,
          jsonData: { pipeline_stage: newStage },
          notifyOnSuccess: false,
        });
        if (!res.success) fetchLeads();
      } catch (error) {
        notification.error({ message: 'Error updating stage', description: error.message });
        fetchLeads();
      }
    }
  };

  const leadsByStage = useMemo(() => {
    const grouped = {};
    PIPELINE_STAGES.forEach((stage) => {
      grouped[stage] = [];
    });
    leads.forEach((lead) => {
      const stage = lead.pipeline_stage || 'New Lead';
      if (!grouped[stage]) grouped[stage] = [];
      grouped[stage].push(lead);
    });
    Object.keys(grouped).forEach((stage) => {
      grouped[stage].sort((a, b) => {
        if (a.dispo === 'Hot' && b.dispo !== 'Hot') return -1;
        if (a.dispo !== 'Hot' && b.dispo === 'Hot') return 1;
        return 0;
      });
    });
    return grouped;
  }, [leads]);

  const handleDispoChange = async (leadId, newDispo) => {
    setLeads((prev) =>
      prev.map((l) => (l.id === leadId ? { ...l, dispo: newDispo } : l))
    );

    try {
      const res = await request.update({
        entity: 'lead',
        id: leadId,
        jsonData: { dispo: newDispo },
        notifyOnSuccess: false,
      });
      if (!res.success) fetchLeads();
    } catch (error) {
      notification.error({ message: 'Error updating disposition', description: error.message });
      fetchLeads();
    }
  };

  const showBookingModal = (lead) => {
    setSelectedLead(lead);
    form.resetFields();
    setIsModalVisible(true);
    fetchAvailableUnits();
  };

  const handleUnitSelect = (unitId) => {
    const unit = availableUnits.find((u) => u.id === unitId);
    if (unit) {
      form.setFieldsValue({
        unit_id: unitId,
        unit_number: unit.unit_number,
        price: unit.price,
      });
    }
  };

  const handleBookingSubmit = async (values) => {
    const unit = values.unit_id
      ? availableUnits.find((u) => u.id === values.unit_id)
      : null;
    const unitLabel = unit?.unit_number || values.unit_number;

    setIsModalVisible(false);

    Modal.confirm({
      title: 'Confirm Booking',
      icon: <ExclamationCircleOutlined />,
      content: (
        <div>
          <p>
            Create booking for <strong>{selectedLead?.firstName} {selectedLead?.lastName}</strong>?
          </p>
          <p>
            Unit: <strong>{unitLabel}</strong> · Price: <strong>{formatINRInput(values.price)}</strong>
          </p>
          <p style={{ color: '#0d9488', marginBottom: 0 }}>
            The lead will automatically move to the <strong>Booked</strong> pipeline stage.
          </p>
        </div>
      ),
      okText: 'Create Booking',
      cancelText: 'Cancel',
      onCancel: () => setIsModalVisible(true),
      onOk: async () => {
        setSubmitting(true);
        try {
          const response = await request.create({
            entity: 'booking',
            jsonData: {
              ...values,
              unit_number: unitLabel,
              lead_id: selectedLead.id,
              assigned_to: selectedLead.assigned_to?.id,
            },
            notifyOnSuccess: false,
          });

          if (response.success) {
            notification.success({
              message: 'Booking created',
              description: `${selectedLead.firstName} moved to Booked stage.`,
            });
            setLeads((prev) =>
              prev.map((l) =>
                l.id === selectedLead.id
                  ? { ...l, pipeline_stage: 'Booked', daysInStage: 0 }
                  : l
              )
            );
            if (drawerLead?.id === selectedLead.id) {
              setDrawerLead((prev) => ({ ...prev, pipeline_stage: 'Booked', daysInStage: 0 }));
            }
            form.resetFields();
          } else {
            notification.error({ message: 'Error creating booking', description: response.message });
            setIsModalVisible(true);
          }
        } catch (error) {
          notification.error({ message: 'Error creating booking', description: error.message });
          setIsModalVisible(true);
        }
        setSubmitting(false);
      },
    });
  };

  const useManualUnitEntry = !unitsLoading && availableUnits.length === 0;

  const totalLeads = leads.length;
  const hotCount = leads.filter((l) => l.dispo === 'Hot').length;

  const handleExportDispositions = async () => {
    setIsExportingDispositions(true);
    const dateSuffix = new Date().toISOString().slice(0, 10);
    const result = await request.downloadFile({
      entity: 'lead/export-dispositions',
      filename: `lead-dispositions-${dateSuffix}.xlsx`,
    });
    setIsExportingDispositions(false);

    if (!result?.success) {
      notification.error({
        message: 'Export failed',
        description: result?.message || 'Could not export disposition report.',
      });
      return;
    }

    notification.success({
      message: 'Excel exported',
      description: 'Assigned leads with disposition data downloaded.',
    });
  };

  return (
    <div className="kanban-page">
      <div className="kanban-page__header">
        <Title level={3} className="kanban-page__title">
          Pipeline Kanban
          {focusedStage ? (
            <Tag
              color={isDark ? undefined : 'cyan'}
              style={{
                marginLeft: 8,
                verticalAlign: 'middle',
                ...(isDark
                  ? {
                      background: 'rgba(108, 99, 255, 0.16)',
                      borderColor: '#6C63FF',
                      color: '#E8EAF0',
                    }
                  : {}),
              }}
            >
              Focused: {focusedStage}
            </Tag>
          ) : null}
        </Title>
        {!loading && (
          <div className="kanban-page__stats">
            <Tag className="kanban-page__stat-chip kanban-page__stat-chip--total">
              {totalLeads} leads
            </Tag>
            {hotCount > 0 && (
              <Tag color="red" className="kanban-page__stat-chip kanban-page__stat-chip--hot">
                <FireOutlined /> {hotCount} hot
              </Tag>
            )}
            {isAdmin && (
              <Button
                className="kanban-page__export-btn"
                icon={<FileExcelOutlined />}
                loading={isExportingDispositions}
                onClick={handleExportDispositions}
              >
                Export Dispositions
              </Button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <KanbanSkeleton />
      ) : (
        <div className="kanban-board-viewport">
          <div className="kanban-board">
          {PIPELINE_STAGES.map((stage) => {
            const stageLeads = leadsByStage[stage] || [];
            const isFocusedStage = focusedStage === stage;
            return (
              <div
                key={stage}
                className={`kanban-column${isFocusedStage ? ' kanban-column--focused' : ''}`}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, stage)}
              >
                <div className="kanban-column__header">
                  <Text strong className="kanban-column__title">{stage}</Text>
                  <Badge count={stageLeads.length} style={{ backgroundColor: isDark ? '#6C63FF' : '#1890ff' }} />
                </div>

                <div className="kanban-column__body">
                  {stageLeads.map((lead) => {
                    const isHot = lead.dispo === 'Hot';
                    const isNotInterested = isNotInterestedLead(lead);
                    const cardClasses = [
                      'kanban-card',
                      isHot ? 'kanban-card--hot' : '',
                      isNotInterested ? 'kanban-card--not-interested' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');

                    const cardContent = (
                      <div
                        className={cardClasses}
                        draggable
                        onDragStart={(e) => handleDragStart(e, lead)}
                      >
                        <div className="kanban-card__head">
                          <span
                            className="kanban-card__name"
                            onClick={() => setDrawerLead(lead)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => e.key === 'Enter' && setDrawerLead(lead)}
                          >
                            {lead.firstName} {lead.lastName}
                          </span>
                          <Select
                            size="small"
                            value={lead.dispo || undefined}
                            placeholder="Dispo"
                            allowClear={false}
                            onChange={(val) => handleDispoChange(lead.id, val)}
                            onClick={(e) => e.stopPropagation()}
                            className={`kanban-dispo-select${isHot ? ' hot-dispo' : ''}`}
                            popupMatchSelectWidth={false}
                            styles={{ popup: { root: { minWidth: 140 } } }}
                          >
                            {DISPO_OPTIONS.map((opt) => (
                              <Select.Option key={opt.value} value={opt.value}>
                                <Tag color={opt.color}>{opt.label}</Tag>
                              </Select.Option>
                            ))}
                          </Select>
                        </div>

                        {lead.phone && (
                          <div className="kanban-card__meta">
                            <PhoneOutlined style={{ marginRight: 8 }} />
                            {lead.phone}
                          </div>
                        )}

                        <div className="kanban-card__meta">
                          <TagsOutlined style={{ marginRight: 8 }} />
                          Source: {lead.source || 'N/A'}
                        </div>

                        <div className="kanban-card__footer">
                          <Tag color="blue" style={{ margin: 0 }}>
                            <UserOutlined /> {getAssigneeName(lead.assigned_to)}
                          </Tag>
                          <div className="kanban-card__actions">
                            {lead.pipeline_stage !== 'Booked' && lead.pipeline_stage !== 'Closed' && (
                              <Button
                                type="primary"
                                size="small"
                                icon={<PlusCircleOutlined />}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  showBookingModal(lead);
                                }}
                              >
                                Book
                              </Button>
                            )}
                            <Text type="secondary" className="kanban-card__days">
                              <ClockCircleOutlined style={{ marginRight: 4 }} />
                              {lead.daysInStage || 0}d
                            </Text>
                          </div>
                        </div>

                        {lead.isEscalated && (
                          <div className="kanban-card__escalation">
                            <AlertOutlined style={{ color: '#ef4444' }} />
                            <Text type="danger" style={{ fontSize: 11, fontWeight: 'bold' }}>
                              ESCALATED: Idle 48h+
                            </Text>
                          </div>
                        )}
                      </div>
                    );

                    return isHot ? (
                      <Badge.Ribbon text={<><FireOutlined /> HOT</>} color="red" key={lead.id}>
                        {cardContent}
                      </Badge.Ribbon>
                    ) : (
                      <React.Fragment key={lead.id}>{cardContent}</React.Fragment>
                    );
                  })}

                  {stageLeads.length === 0 && (
                    <div className="kanban-column__empty">
                      <InboxOutlined style={{ fontSize: 20, marginBottom: 8, display: 'block' }} />
                      Drop leads here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          </div>
        </div>
      )}

      <LeadDetailDrawer
        lead={drawerLead}
        open={!!drawerLead}
        onClose={() => setDrawerLead(null)}
        onBook={showBookingModal}
      />

      <Modal
        title={`Create Booking — ${selectedLead?.firstName} ${selectedLead?.lastName}`}
        open={isModalVisible}
        onOk={() => form.submit()}
        onCancel={() => setIsModalVisible(false)}
        okText="Review & Book"
        confirmLoading={submitting}
        destroyOnClose
      >
        <div className="booking-confirm-note">
          Creating a booking will automatically move this lead to the <strong>Booked</strong> stage.
        </div>
        <Form form={form} layout="vertical" onFinish={handleBookingSubmit}>
          {useManualUnitEntry ? (
            <>
              <Form.Item
                name="unit_number"
                label="Unit Number"
                rules={[{ required: true, message: 'Please enter unit number' }]}
              >
                <Input placeholder="e.g. A-101" />
              </Form.Item>
              <Form.Item
                name="price"
                label="Price"
                rules={[{ required: true, message: 'Please enter price' }]}
              >
                <InputNumber
                  style={{ width: '100%' }}
                  min={0}
                  controls={false}
                  formatter={formatINRInput}
                  parser={parseINRInput}
                />
              </Form.Item>
            </>
          ) : (
            <>
              <Form.Item
                name="unit_id"
                label="Select Unit"
                rules={[{ required: true, message: 'Please select a unit' }]}
              >
                <Select
                  placeholder="Choose available unit"
                  loading={unitsLoading}
                  showSearch
                  optionFilterProp="label"
                  onChange={handleUnitSelect}
                  options={availableUnits.map((u) => ({
                    value: u.id,
                    label: `${u.unit_number}${u.project?.name ? ` — ${u.project.name}` : ''} (${formatINRInput(u.price)})`,
                  }))}
                  notFoundContent={
                    unitsLoading ? <Spin size="small" /> : 'No available units — add units under Units first'
                  }
                />
              </Form.Item>
              <Form.Item
                name="price"
                label="Price"
                rules={[{ required: true, message: 'Please enter price' }]}
              >
                <InputNumber
                  style={{ width: '100%' }}
                  min={0}
                  controls={false}
                  formatter={formatINRInput}
                  parser={parseINRInput}
                />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>
    </div>
  );
}
