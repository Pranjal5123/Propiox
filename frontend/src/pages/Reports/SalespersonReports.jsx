import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Button, Card, Col, DatePicker, Divider, Drawer, Row, Space, Spin, Table, Tag, Typography } from 'antd';
import {
  ArrowLeftOutlined,
  DownloadOutlined,
  FireOutlined,
  PhoneOutlined,
  RedoOutlined,
  TeamOutlined,
  TrophyOutlined,
  UserDeleteOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { PageHeader } from '@ant-design/pro-layout';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import dayjs from 'dayjs';

import { request } from '@/request';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import LeadBulkUnassignModal from '@/components/LeadBulkUnassignModal';

const { Text } = Typography;

function formatNumber(value) {
  return new Intl.NumberFormat('en-IN').format(Number(value) || 0);
}

function SummaryCard({ title, value, hint, icon }) {
  return (
    <Col xs={24} sm={12} lg={6}>
      <Card className="crm-reports-summary-card" bordered={false}>
        <div className="crm-reports-summary-card__head">
          <span>{title}</span>
          <span className="crm-reports-summary-card__icon">{icon}</span>
        </div>
        <div className="crm-reports-summary-card__value">{formatNumber(value)}</div>
        {hint ? <Text type="secondary" className="crm-reports-summary-card__hint">{hint}</Text> : null}
      </Card>
    </Col>
  );
}

export default function SalespersonReports() {
  const { notification } = App.useApp();
  const currentAdmin = useSelector(selectCurrentAdmin);
  const isTeamView = currentAdmin?.role !== 'employee';

  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSalesperson, setSelectedSalesperson] = useState(null);
  const [salespersonDetail, setSalespersonDetail] = useState(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [detailDate, setDetailDate] = useState(() => dayjs());
  const [isDownloadingReport, setIsDownloadingReport] = useState(false);
  const [isBulkUnassignOpen, setIsBulkUnassignOpen] = useState(false);

  const fetchReports = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await request.get({ entity: 'lead/salesperson-reports' });
      if (response?.success) {
        setReport(response.result);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const loadSalespersonDetail = useCallback(async (salespersonId, dateValue) => {
    if (!salespersonId) return;
    const date = dayjs(dateValue || dayjs()).format('YYYY-MM-DD');
    setIsDetailLoading(true);
    try {
      const response = await request.get({
        entity: `lead/salesperson/${salespersonId}/metrics?date=${encodeURIComponent(date)}`,
      });
      if (response?.success) {
        setSalespersonDetail(response.result);
      }
    } finally {
      setIsDetailLoading(false);
    }
  }, []);

  const openSalespersonDetail = useCallback(async (record) => {
    if (!record?.id) return;
    const nextDate = dayjs();
    setSelectedSalesperson(record);
    setDetailDate(nextDate);
    setSalespersonDetail(null);
    loadSalespersonDetail(record.id, nextDate);
  }, [loadSalespersonDetail]);

  const downloadSalespersonReport = useCallback(
    async (record, dateValue = dayjs()) => {
      const salespersonId = record?.id || selectedSalesperson?.id;
      if (!salespersonId) return;

      const date = dayjs(dateValue || dayjs()).format('YYYY-MM-DD');
      const code = record?.salespersonCode || selectedSalesperson?.salespersonCode || salespersonId;
      setIsDownloadingReport(true);
      const result = await request.downloadFile({
        entity: `lead/salesperson/${salespersonId}/report-export?date=${encodeURIComponent(date)}`,
        filename: `salesperson-report-${code}-${date}.csv`,
      });
      setIsDownloadingReport(false);

      if (!result?.success) {
        notification.error({
          message: 'Download failed',
          description: result?.message || 'Could not download salesperson report.',
        });
        return;
      }

      notification.success({
        message: 'Report downloaded',
        description: `Latest report for ${date} saved as CSV.`,
      });
    },
    [notification, selectedSalesperson?.id, selectedSalesperson?.salespersonCode]
  );

  const handleBulkUnassignSuccess = useCallback(
    async (response) => {
      notification.success({
        message: 'Leads unassigned',
        description: response?.message || 'Salesperson assignments were cleared.',
      });
      setIsBulkUnassignOpen(false);
      await fetchReports();
      if (selectedSalesperson?.id) {
        await loadSalespersonDetail(selectedSalesperson.id, detailDate);
      }
    },
    [detailDate, fetchReports, loadSalespersonDetail, notification, selectedSalesperson?.id]
  );

  const callActivityCards = useMemo(() => {
    const allTime = salespersonDetail?.callActivity?.allTime;
    const onDate = salespersonDetail?.callActivity?.onSelectedDate;
    const week = salespersonDetail?.callActivity?.last7Days;
    const dateLabel = onDate?.date
      ? dayjs(onDate.date).format('DD MMM YYYY')
      : detailDate.format('DD MMM YYYY');

    return [
      { key: 'allTimeCalls', label: 'Total calls (all time)', value: allTime?.totalCalls ?? 0 },
      { key: 'uniqueLeads', label: 'Unique leads called (all time)', value: allTime?.uniqueLeads ?? 0 },
      { key: 'onDateCalls', label: `Calls on ${dateLabel}`, value: onDate?.totalCalls ?? 0 },
      { key: 'onDateUnique', label: `Unique leads on ${dateLabel}`, value: onDate?.uniqueLeads ?? 0 },
      { key: 'weekCalls', label: 'Calls (last 7 days)', value: week?.totalCalls ?? 0 },
      { key: 'connectedAll', label: 'Connected (all time)', value: allTime?.connectedCalls ?? 0 },
      { key: 'notConnectedAll', label: 'Not connected (all time)', value: allTime?.notConnectedCalls ?? 0 },
    ];
  }, [salespersonDetail, detailDate]);

  const detailCards = useMemo(
    () => [
      {
        key: 'callbackRequests',
        label: 'Call-back requests',
        value: salespersonDetail?.metrics?.callbackRequests ?? 0,
      },
      {
        key: 'siteVisitsScheduled',
        label: 'Site visits scheduled',
        value: salespersonDetail?.metrics?.siteVisitsScheduled ?? 0,
      },
      { key: 'bookings', label: 'Bookings', value: salespersonDetail?.metrics?.bookings ?? 0 },
      { key: 'lostLeads', label: 'Lost leads', value: salespersonDetail?.metrics?.lostLeads ?? 0 },
    ],
    [salespersonDetail]
  );
  const dailyCards = useMemo(
    () => [
      { key: 'assignedToday', label: 'Assigned Today', value: salespersonDetail?.dailyDisposition?.assignedToday ?? 0 },
      {
        key: 'callsMade',
        label: 'Calls made (disposition logs)',
        value: salespersonDetail?.dailyDisposition?.callsMade ?? salespersonDetail?.callActivity?.onSelectedDate?.totalCalls ?? 0,
      },
      { key: 'connected', label: 'Connected', value: salespersonDetail?.dailyDisposition?.connected ?? 0 },
      {
        key: 'notConnected',
        label: 'Not connected calls',
        value: salespersonDetail?.dailyDisposition?.notConnected ?? 0,
      },
      {
        key: 'interestedResponses',
        label: 'Interested responses',
        value: salespersonDetail?.dailyDisposition?.interestedResponses ?? 0,
      },
      {
        key: 'followupsCreated',
        label: 'Follow-ups Created',
        value: salespersonDetail?.dailyDisposition?.followupsCreated ?? 0,
      },
      {
        key: 'siteVisitsScheduled',
        label: 'Site Visits Scheduled',
        value: salespersonDetail?.dailyDisposition?.siteVisitsScheduled ?? 0,
      },
      { key: 'bookingsDone', label: 'Bookings Done', value: salespersonDetail?.dailyDisposition?.bookingsDone ?? 0 },
      { key: 'lostLeads', label: 'Lost Leads', value: salespersonDetail?.dailyDisposition?.lostLeads ?? 0 },
      {
        key: 'pendingFollowups',
        label: 'Pending Follow-ups',
        value: salespersonDetail?.dailyDisposition?.pendingFollowups ?? 0,
      },
    ],
    [salespersonDetail]
  );
  const agingCards = useMemo(
    () => [
      { key: 'age0to1', label: '0-1 days old', value: salespersonDetail?.leadAging?.age0to1 ?? 0 },
      { key: 'age2to3', label: '2-3 days old', value: salespersonDetail?.leadAging?.age2to3 ?? 0 },
      { key: 'age4to7', label: '4-7 days old', value: salespersonDetail?.leadAging?.age4to7 ?? 0 },
      { key: 'age8Plus', label: '8+ days old', value: salespersonDetail?.leadAging?.age8Plus ?? 0 },
    ],
    [salespersonDetail]
  );
  const complianceCards = useMemo(
    () => [
      {
        key: 'followupsDueToday',
        label: 'Follow-ups due today',
        value: salespersonDetail?.followUpCompliance?.followupsDueToday ?? 0,
      },
      {
        key: 'followupsCompleted',
        label: 'Follow-ups completed',
        value: salespersonDetail?.followUpCompliance?.followupsCompleted ?? 0,
      },
      {
        key: 'followupsMissed',
        label: 'Follow-ups missed',
        value: salespersonDetail?.followUpCompliance?.followupsMissed ?? 0,
      },
      {
        key: 'averageDelayTimeDays',
        label: 'Average delay time (days)',
        value: salespersonDetail?.followUpCompliance?.averageDelayTimeDays ?? 0,
      },
      {
        key: 'overdueFollowups',
        label: 'Overdue follow-ups',
        value: salespersonDetail?.followUpCompliance?.overdueFollowups ?? 0,
      },
    ],
    [salespersonDetail]
  );
  const salespeople = report?.salespeople || [];
  const totals = report?.totals || {};

  const columns = useMemo(
    () => [
      {
        title: 'Salesperson ID',
        dataIndex: 'salespersonCode',
        key: 'salespersonCode',
        width: 120,
        render: (code) => code || '—',
      },
      {
        title: 'Name',
        dataIndex: 'name',
        key: 'name',
        width: 300,
        className: 'crm-salesperson-name-col',
        render: (name, record) => (
          <div className="crm-salesperson-name-cell">
            <Button
              type="link"
              className="crm-salesperson-name-link"
              onClick={() => openSalespersonDetail(record)}
            >
              <span className="crm-salesperson-name-cell__name">{name}</span>
            </Button>
            {record.email ? (
              <Text type="secondary" className="crm-salesperson-name-cell__email" title={record.email}>
                {record.email}
              </Text>
            ) : null}
          </div>
        ),
      },
      {
        title: 'Assigned leads',
        dataIndex: 'totalLeads',
        key: 'totalLeads',
        width: 120,
        sorter: (a, b) => a.totalLeads - b.totalLeads,
      },
      {
        title: 'Total calls',
        dataIndex: 'totalCalls',
        key: 'totalCalls',
        width: 100,
        sorter: (a, b) => a.totalCalls - b.totalCalls,
        defaultSortOrder: 'descend',
        render: (n) => formatNumber(n),
      },
      {
        title: 'Calls today',
        dataIndex: 'callsToday',
        key: 'callsToday',
        width: 96,
        sorter: (a, b) => a.callsToday - b.callsToday,
        render: (n) => (n > 0 ? <Tag color="blue">{formatNumber(n)}</Tag> : '0'),
      },
      {
        title: 'Hot',
        dataIndex: 'hotLeads',
        key: 'hotLeads',
        width: 72,
        render: (n) => (n > 0 ? <Tag color="red">{n}</Tag> : '0'),
      },
      {
        title: 'Callback',
        dataIndex: 'callbackLeads',
        key: 'callbackLeads',
        width: 88,
      },
      {
        title: 'Booked',
        dataIndex: 'bookedLeads',
        key: 'bookedLeads',
        width: 80,
      },
      {
        title: 'Closed',
        dataIndex: 'closedLeads',
        key: 'closedLeads',
        width: 80,
      },
      {
        title: 'Won %',
        dataIndex: 'conversionRate',
        key: 'conversionRate',
        width: 80,
        render: (rate) => `${rate}%`,
      },
      {
        title: 'This week',
        dataIndex: 'leadsThisWeek',
        key: 'leadsThisWeek',
        width: 90,
      },
      {
        title: 'Overdue F/U',
        dataIndex: 'overdueFollowups',
        key: 'overdueFollowups',
        width: 100,
        render: (n) => (n > 0 ? <Tag color="orange">{n}</Tag> : '0'),
      },
      {
        title: '',
        key: 'actions',
        width: 180,
        fixed: 'right',
        render: (_, record) => (
          <Space size={4} wrap>
            <Button
              type="link"
              size="small"
              icon={<DownloadOutlined />}
              loading={isDownloadingReport}
              onClick={(event) => {
                event.stopPropagation();
                downloadSalespersonReport(record);
              }}
            >
              Download
            </Button>
            <Link to={isTeamView ? `/lead?assignedTo=${record.id}` : '/lead'}>View leads</Link>
          </Space>
        ),
      },
    ],
    [downloadSalespersonReport, isDownloadingReport, isTeamView, openSalespersonDetail]
  );

  return (
    <>
      <PageHeader
        className="crm-list-page-header crm-reports-page-header"
        onBack={() => window.history.back()}
        backIcon={<ArrowLeftOutlined />}
        title={isTeamView ? 'Salesperson Reports' : 'My performance report'}
        ghost={false}
        extra={
          <Button icon={<RedoOutlined />} onClick={fetchReports} loading={isLoading}>
            Refresh
          </Button>
        }
        style={{ padding: '20px 0px' }}
      />

      <div className="crm-reports-page">
        {isLoading && !report ? (
          <div className="crm-reports-loading">
            <Spin size="large" />
          </div>
        ) : (
          <>
            <Row gutter={[16, 16]} className="crm-reports-summary-row">
              <SummaryCard
                title={isTeamView ? 'Salespeople' : 'Your leads'}
                value={isTeamView ? salespeople.length : totals.totalLeads}
                icon={<TeamOutlined />}
              />
              <SummaryCard
                title="Total assigned leads"
                value={totals.totalLeads}
                icon={<UserOutlined />}
              />
              <SummaryCard
                title="Total calls made"
                value={totals.totalCalls}
                hint={isTeamView ? `${formatNumber(totals.callsToday)} today across team` : `${formatNumber(totals.callsToday)} today`}
                icon={<PhoneOutlined />}
              />
              <SummaryCard
                title="Hot leads"
                value={totals.hotLeads}
                icon={<FireOutlined />}
              />
              <SummaryCard
                title="Booked + closed"
                value={totals.wonLeads}
                icon={<TrophyOutlined />}
              />
            </Row>

            {isTeamView && report?.unassignedLeads > 0 ? (
              <Card className="crm-reports-unassigned-banner" bordered={false}>
                <PhoneOutlined style={{ marginRight: 8 }} />
                <strong>{formatNumber(report.unassignedLeads)}</strong> leads are not assigned to any
                salesperson.{' '}
                <Link to="/lead">Review unassigned leads</Link>
              </Card>
            ) : null}

            <Card className="crm-reports-table-card" bordered={false}>
              <Table
                rowKey="id"
                size="middle"
                scroll={{ x: 1520 }}
                tableLayout="fixed"
                pagination={{
                  pageSize: 25,
                  showSizeChanger: true,
                  showTotal: (total) => `${total} salesperson(s)`,
                }}
                dataSource={salespeople}
                columns={columns}
              />
            </Card>
            <Drawer
              title={salespersonDetail?.salesperson?.name || selectedSalesperson?.name || 'Salesperson details'}
              open={Boolean(selectedSalesperson)}
              onClose={() => {
                setSelectedSalesperson(null);
                setSalespersonDetail(null);
              }}
              width={560}
              extra={
                <Space wrap>
                  <Button
                    icon={<DownloadOutlined />}
                    loading={isDownloadingReport}
                    onClick={() => downloadSalespersonReport(selectedSalesperson, detailDate)}
                  >
                    Download report
                  </Button>
                  {isTeamView && (selectedSalesperson?.totalLeads || 0) > 0 ? (
                    <Button
                      danger
                      icon={<UserDeleteOutlined />}
                      onClick={() => setIsBulkUnassignOpen(true)}
                    >
                      Unassign all leads
                    </Button>
                  ) : null}
                </Space>
              }
            >
              {isDetailLoading ? (
                <div className="crm-reports-loading">
                  <Spin />
                </div>
              ) : (
                <>
                  <Text strong>Call activity — {salespersonDetail?.salesperson?.name || selectedSalesperson?.name}</Text>
                  <Text type="secondary" style={{ display: 'block', marginTop: 4, marginBottom: 8, fontSize: 12 }}>
                    Counted from disposition updates this salesperson saved (same numbers as the reports table).
                  </Text>
                  <Row gutter={[12, 12]}>
                    {callActivityCards.map((item) => (
                      <Col xs={24} sm={12} key={item.key}>
                        <Card bordered={false} className="crm-reports-detail-card crm-reports-detail-card--calls">
                          <Text type="secondary">{item.label}</Text>
                          <div className="crm-reports-detail-card__value">{formatNumber(item.value)}</div>
                        </Card>
                      </Col>
                    ))}
                  </Row>

                  <Divider />
                  <Text strong>Outcome metrics (all time)</Text>
                  <Row gutter={[12, 12]} style={{ marginTop: 8 }}>
                    {detailCards.map((item) => (
                      <Col xs={24} sm={12} key={item.key}>
                        <Card bordered={false} className="crm-reports-detail-card">
                          <Text type="secondary">{item.label}</Text>
                          <div className="crm-reports-detail-card__value">{formatNumber(item.value)}</div>
                        </Card>
                      </Col>
                    ))}
                  </Row>

                  <Divider />
                  <div className="crm-reports-detail-head">
                    <Text strong>Daily report — pick date</Text>
                    <DatePicker
                      value={detailDate}
                      format="DD MMM YYYY"
                      allowClear={false}
                      onChange={(nextDate) => {
                        if (!nextDate || !selectedSalesperson?.id) return;
                        setDetailDate(nextDate);
                        loadSalespersonDetail(selectedSalesperson.id, nextDate);
                      }}
                    />
                  </div>
                  <Row gutter={[12, 12]} style={{ marginTop: 8 }}>
                    {dailyCards.map((item) => (
                      <Col xs={24} sm={12} key={item.key}>
                        <Card bordered={false} className="crm-reports-detail-card">
                          <Text type="secondary">{item.label}</Text>
                          <div className="crm-reports-detail-card__value">{formatNumber(item.value)}</div>
                        </Card>
                      </Col>
                    ))}
                  </Row>

                  <Divider />
                  <Text strong>Lead Aging By Salesperson</Text>
                  <Row gutter={[12, 12]} style={{ marginTop: 8 }}>
                    {agingCards.map((item) => (
                      <Col xs={24} sm={12} key={item.key}>
                        <Card bordered={false} className="crm-reports-detail-card">
                          <Text type="secondary">{item.label}</Text>
                          <div className="crm-reports-detail-card__value">{formatNumber(item.value)}</div>
                        </Card>
                      </Col>
                    ))}
                  </Row>

                  <Divider />
                  <Text strong>Follow-Up Compliance</Text>
                  <Row gutter={[12, 12]} style={{ marginTop: 8 }}>
                    {complianceCards.map((item) => (
                      <Col xs={24} sm={12} key={item.key}>
                        <Card bordered={false} className="crm-reports-detail-card">
                          <Text type="secondary">{item.label}</Text>
                          <div className="crm-reports-detail-card__value">{formatNumber(item.value)}</div>
                        </Card>
                      </Col>
                    ))}
                  </Row>
                </>
              )}
            </Drawer>
            {isTeamView ? (
              <LeadBulkUnassignModal
                open={isBulkUnassignOpen}
                onClose={() => setIsBulkUnassignOpen(false)}
                onSuccess={handleBulkUnassignSuccess}
                fixedSalespersonId={selectedSalesperson?.id}
                fixedSalespersonLabel={selectedSalesperson?.name}
                fixedAssignedCount={selectedSalesperson?.totalLeads}
              />
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
