import { useEffect, useState } from 'react';
import { Drawer, Tag, Button, Descriptions, Timeline, Spin, Empty } from 'antd';
import {
  PhoneOutlined,
  MailOutlined,
  UserOutlined,
  ClockCircleOutlined,
  AlertOutlined,
  PlusCircleOutlined,
  HistoryOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import request from '@/request/request';
import {
  DISPO_OPTIONS,
  PIPELINE_STAGES,
  getAssigneeName,
} from '@/constants/leadPipeline';

function getDispoColor(dispo) {
  return DISPO_OPTIONS.find((o) => o.value === dispo)?.color || 'default';
}

export default function LeadDetailDrawer({ lead, open, onClose, onBook }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !lead?.id) {
      setDetail(null);
      return;
    }

    let mounted = true;
    const loadDetail = async () => {
      setLoading(true);
      try {
        const response = await request.read({ entity: 'lead', id: lead.id });
        if (mounted && response.success) {
          setDetail(response.result);
        }
      } catch {
        if (mounted) setDetail(lead);
      }
      if (mounted) setLoading(false);
    };

    loadDetail();
    return () => {
      mounted = false;
    };
  }, [open, lead?.id]);

  const data = detail || lead;
  if (!data) return null;

  const canBook = data.pipeline_stage !== 'Booked' && data.pipeline_stage !== 'Closed';

  const timelineItems = [];

  (data.pipeline_logs || []).forEach((log) => {
    timelineItems.push({
      sortDate: new Date(log.created_at).getTime(),
      color: 'blue',
      children: (
        <div>
          <strong>Stage: {log.old_stage || '—'} → {log.new_stage}</strong>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            {dayjs(log.created_at).format('DD MMM YYYY, HH:mm')}
            {log.user_name ? ` · ${log.user_name} ${log.user_surname || ''}`.trim() : ''}
          </div>
        </div>
      ),
    });
  });

  (data.dispo_logs || []).forEach((log) => {
    timelineItems.push({
      sortDate: new Date(log.created_at).getTime(),
      color: 'orange',
      children: (
        <div>
          <strong>Dispo: {log.old_dispo || '—'} → {log.new_dispo}</strong>
          <div style={{ fontSize: 12, color: '#64748b' }}>
            {dayjs(log.created_at).format('DD MMM YYYY, HH:mm')}
            {log.user_name ? ` · ${log.user_name} ${log.user_surname || ''}`.trim() : ''}
          </div>
        </div>
      ),
    });
  });

  (data.bookings || []).forEach((booking) => {
    timelineItems.push({
      sortDate: new Date(booking.created_at).getTime(),
      color: 'green',
      children: (
        <div>
          <strong>Booking: {booking.unit_number}</strong> · {booking.status}
          <div style={{ fontSize: 12, color: '#64748b' }}>
            {dayjs(booking.created_at).format('DD MMM YYYY, HH:mm')}
          </div>
        </div>
      ),
    });
  });

  timelineItems.sort((a, b) => b.sortDate - a.sortDate);
  const timelineForRender = timelineItems.map(({ color, children }) => ({ color, children }));

  return (
    <Drawer
      title={`${data.firstName} ${data.lastName}`}
      placement="right"
      width={440}
      onClose={onClose}
      open={open}
      extra={
        canBook ? (
          <Button type="primary" icon={<PlusCircleOutlined />} onClick={() => onBook(data)}>
            Book Unit
          </Button>
        ) : null
      }
    >
      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin />
        </div>
      ) : (
        <>
          <div className="lead-drawer__section">
            <div className="lead-drawer__section-title">Pipeline</div>
            <Descriptions column={1} size="small">
              <Descriptions.Item label="Stage">
                <Tag color="blue">{data.pipeline_stage || 'New Lead'}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Disposition">
                {data.dispo ? (
                  <Tag color={getDispoColor(data.dispo)}>{data.dispo}</Tag>
                ) : (
                  <Tag>Not set</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Days in stage">
                <ClockCircleOutlined style={{ marginRight: 4 }} />
                {data.daysInStage || 0} days
              </Descriptions.Item>
            </Descriptions>
            {data.isEscalated && (
              <div className="kanban-card__escalation" style={{ marginTop: 12 }}>
                <AlertOutlined style={{ color: '#ef4444' }} />
                <span style={{ fontSize: 11, fontWeight: 'bold', color: '#ef4444' }}>
                  ESCALATED: Hot lead idle 48h+
                </span>
              </div>
            )}
          </div>

          <div className="lead-drawer__section">
            <div className="lead-drawer__section-title">Contact</div>
            <div className="lead-drawer__row">
              <span className="lead-drawer__label">
                <PhoneOutlined /> Phone
              </span>
              <span className="lead-drawer__value">{data.phone || '—'}</span>
            </div>
            <div className="lead-drawer__row">
              <span className="lead-drawer__label">
                <MailOutlined /> Email
              </span>
              <span className="lead-drawer__value">{data.email || '—'}</span>
            </div>
            {data.address && (
              <div className="lead-drawer__row">
                <span className="lead-drawer__label">Address</span>
                <span className="lead-drawer__value">{data.address}</span>
              </div>
            )}
          </div>

          <div className="lead-drawer__section">
            <div className="lead-drawer__section-title">Assignment</div>
            <div className="lead-drawer__row">
              <span className="lead-drawer__label">
                <UserOutlined /> Salesperson
              </span>
              <span className="lead-drawer__value">{getAssigneeName(data.assigned_to)}</span>
            </div>
            <div className="lead-drawer__row">
              <span className="lead-drawer__label">Source</span>
              <span className="lead-drawer__value">{data.source || 'N/A'}</span>
            </div>
          </div>

          {data.notes && (
            <div className="lead-drawer__section">
              <div className="lead-drawer__section-title">Notes</div>
              <div className="lead-drawer__notes">{data.notes}</div>
            </div>
          )}

          <div className="lead-drawer__section">
            <div className="lead-drawer__section-title">Stage progression</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {PIPELINE_STAGES.map((stage) => (
                <Tag
                  key={stage}
                  color={stage === data.pipeline_stage ? 'green' : 'default'}
                  style={{ opacity: stage === data.pipeline_stage ? 1 : 0.5 }}
                >
                  {stage}
                </Tag>
              ))}
            </div>
          </div>

          <div className="lead-drawer__section">
            <div className="lead-drawer__section-title">
              <HistoryOutlined style={{ marginRight: 6 }} />
              Activity Timeline
            </div>
            {timelineItems.length > 0 ? (
              <Timeline items={timelineForRender} />
            ) : (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No activity recorded yet" />
            )}
          </div>
        </>
      )}
    </Drawer>
  );
}
