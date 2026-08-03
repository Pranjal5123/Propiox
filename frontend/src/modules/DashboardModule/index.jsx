import { useState } from 'react';
import { Avatar, Button, Col, Row, Spin, Tag } from 'antd';
import {
  ArrowUpOutlined,
  ClockCircleOutlined,
  CrownOutlined,
  FireOutlined,
  IdcardOutlined,
  RightOutlined,
  TeamOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import useLanguage from '@/locale/useLanguage';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import { selectTheme } from '@/redux/theme/selectors';

import { useMoney } from '@/settings';

import { request } from '@/request';
import useFetch from '@/hooks/useFetch';
import { FILE_BASE_URL } from '@/config/serverApiConfig';
import { getRoleDisplay } from '@/utils/roleDisplay';

import AnimatedCount from './components/AnimatedCount';
import RecentTable from './components/RecentTable';
import { FUNNEL_STAGES } from '@/constants/leadPipeline';

const funnelStages = FUNNEL_STAGES;
const ENTER_STAGGER_MS = 50;

function enterDelay(index) {
  return { '--enter-delay': `${index * ENTER_STAGGER_MS}ms` };
}

function formatNumber(value) {
  return new Intl.NumberFormat('en-IN').format(value || 0);
}

function LeadMetricCard({ title, value, accent, icon, children, variant = 'teal', enterIndex = 0 }) {
  return (
    <Col className="gutter-row" xs={{ span: 24 }} sm={{ span: 12 }} lg={{ span: 6 }}>
      <div
        className={`crm-dashboard-card crm-dashboard-card--${variant} crm-dashboard-enter`}
        style={enterDelay(enterIndex)}
      >
        <div className="crm-dashboard-card__topline">
          <span>{title}</span>
          <span className="crm-dashboard-card__icon">{icon}</span>
        </div>
        <div className="crm-dashboard-card__value">{value}</div>
        <div className="crm-dashboard-card__accent">{accent}</div>
        {children ? <div className="crm-dashboard-card__meta">{children}</div> : null}
      </div>
    </Col>
  );
}

export default function DashboardModule() {
  const translate = useLanguage();
  const { moneyFormatter } = useMoney();
  const navigate = useNavigate();
  const currentAdmin = useSelector(selectCurrentAdmin);
  const currentTheme = useSelector(selectTheme);
  const isDark = currentTheme === 'dark';
  const [selectedFunnelKey, setSelectedFunnelKey] = useState('new');

  const roleDisplay = getRoleDisplay(currentAdmin?.role);
  const adminName = [currentAdmin?.name, currentAdmin?.surname].filter(Boolean).join(' ').trim();
  const adminInitial = currentAdmin?.name?.charAt(0)?.toUpperCase() || '?';
  const isSalesperson = currentAdmin?.role === 'employee';

  const { result: dashboardStats, isLoading: leadLoading } = useFetch(() =>
    request.get({ entity: 'lead/dashboard-stats' })
  );

  const summary = dashboardStats?.summary || {};
  const stageCounts = dashboardStats?.stageCounts || {};
  const funnelSamples = dashboardStats?.funnelSamples || {};

  const totalLeads = Number(summary.total) || 0;
  const todaysLeads = Number(summary.todays) || 0;
  const currentWeekLeads = Number(summary.current_week) || 0;
  const previousWeekLeads = Number(summary.previous_week) || 0;
  const weeklyGrowth =
    previousWeekLeads > 0
      ? Math.round(((currentWeekLeads - previousWeekLeads) / previousWeekLeads) * 100)
      : currentWeekLeads > 0
        ? 100
        : 0;
  const hotLeadsCount = Number(summary.hot_count) || 0;
  const totalCalls = Number(summary.total_calls) || 0;
  const callsToday = Number(summary.calls_today) || 0;
  const dailyCallTarget = isSalesperson ? 30 : 150;
  const callProgressPercentage = dailyCallTarget > 0 ? Math.min(100, Math.round((callsToday / dailyCallTarget) * 100)) : 0;
  const followUpsDueCount = Number(summary.follow_ups_due) || 0;
  const overdueFollowUpsCount = Number(summary.overdue_followups) || 0;
  const completedFollowUpsToday = Number(summary.completed_followups_today) || 0;
  const scheduledFollowUpsToday = Math.max(
    followUpsDueCount + completedFollowUpsToday,
    completedFollowUpsToday
  );
  const followUpCompletionRate =
    scheduledFollowUpsToday > 0
      ? Math.round((completedFollowUpsToday / scheduledFollowUpsToday) * 100)
      : 0;
  const bookedDealsCount = Number(summary.booked) || 0;
  const closedDealsCount = Number(summary.closed) || 0;
  const wonDeals = bookedDealsCount + closedDealsCount;
  const conversionRate = totalLeads > 0 ? ((wonDeals / totalLeads) * 100).toFixed(1) : '0.0';
  const bestSalesperson = summary.best_salesperson || 'No closed deals yet';
  const metricsReady = !leadLoading && Boolean(dashboardStats);
  const countUpDuration = 1000;

  const funnelCounts = funnelStages.map((stage, index) => {
    const count = stageCounts[stage.key] || 0;
    const previousCount =
      index === 0 ? totalLeads : stageCounts[funnelStages[index - 1].key] || 0;
    return {
      ...stage,
      count,
      dropOff: Math.max(previousCount - count, 0),
      share: totalLeads > 0 ? Math.round((count / totalLeads) * 100) : 0,
    };
  });
  const maxFunnelCount = Math.max(...funnelCounts.map((stage) => stage.count), 1);
  const selectedFunnelStage =
    funnelCounts.find((stage) => stage.key === selectedFunnelKey) || funnelCounts[0];
  const selectedStageLeads = funnelSamples[selectedFunnelStage.key] || [];

  const dataTableColumns = [
    {
      title: translate('number'),
      dataIndex: 'number',
    },
    {
      title: translate('Client'),
      dataIndex: 'client',
      render: (_, record) => record.client?.company || record.clientName || '—',
    },

    {
      title: translate('Total'),
      dataIndex: 'total',
      onCell: () => {
        return {
          style: {
            textAlign: 'right',
            whiteSpace: 'nowrap',
            direction: 'ltr',
          },
        };
      },
      render: (total, record) => moneyFormatter({ amount: total, currency_code: record.currency }),
    },
    {
      title: translate('Status'),
      dataIndex: 'status',
    },
  ];

  return (
    <div className="crm-dashboard">
      <div className="crm-dashboard__hero crm-dashboard-enter" style={enterDelay(0)}>
        <div className="crm-dashboard__hero-main">
          <div className="crm-dashboard__identity">
            <Avatar
              className={`crm-dashboard__identity-avatar crm-dashboard__identity-avatar--${roleDisplay.tone}`}
              src={currentAdmin?.photo ? FILE_BASE_URL + currentAdmin.photo : undefined}
            >
              {adminInitial}
            </Avatar>
            <div className="crm-dashboard__identity-copy">
              <div className="crm-dashboard__identity-topline">
                <span className="crm-dashboard__eyebrow">
                  {isSalesperson ? 'Salesperson workspace' : 'Admin workspace'}
                </span>
                <span
                  className={`crm-dashboard__role-badge crm-dashboard__role-badge--${roleDisplay.tone}`}
                >
                  {roleDisplay.tone === 'admin' ? <CrownOutlined /> : <IdcardOutlined />}
                  {roleDisplay.label}
                </span>
              </div>
              <h2>{adminName ? `Welcome back, ${adminName}` : 'Sales Pipeline Dashboard'}</h2>
              <p>{roleDisplay.scope}</p>
              {roleDisplay.permissions.length > 0 ? (
                <div className="crm-dashboard__permission-list">
                  {roleDisplay.permissions.map((permission) => (
                    <span className="crm-dashboard__permission-chip" key={permission}>
                      {permission}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
        <Button type="primary" className="crm-dashboard__hero-action" onClick={() => navigate('/lead')}>
          {isSalesperson ? 'My Leads' : 'Open Leads'} <RightOutlined />
        </Button>
      </div>

      {leadLoading ? (
        <div className="crm-dashboard__loading">
          <Spin />
        </div>
      ) : (
        <>
          <Row gutter={[14, 14]}>
            <LeadMetricCard
              title="Total Leads"
              enterIndex={1}
              value={
                <AnimatedCount
                  value={totalLeads}
                  enabled={metricsReady}
                  duration={countUpDuration}
                  format={formatNumber}
                />
              }
              accent={`+${todaysLeads} Today`}
              icon={<TeamOutlined />}
            >
              <Tag color={weeklyGrowth >= 0 ? 'green' : 'red'} icon={<ArrowUpOutlined />}>
                {weeklyGrowth >= 0 ? '+' : ''}
                {weeklyGrowth}% this week
              </Tag>
            </LeadMetricCard>

            <LeadMetricCard
              title="Hot Leads"
              enterIndex={2}
              value={
                <AnimatedCount
                  value={hotLeadsCount}
                  enabled={metricsReady}
                  duration={countUpDuration}
                  format={formatNumber}
                />
              }
              accent={`${formatNumber(followUpsDueCount)} Need Follow-up`}
              icon={<FireOutlined />}
              variant="amber"
            >
              Interested, site visit, negotiation, and hot disposition leads.
            </LeadMetricCard>

            <LeadMetricCard
              title="Pending Follow-ups"
              enterIndex={3}
              value={
                <AnimatedCount
                  value={followUpsDueCount}
                  enabled={metricsReady}
                  duration={countUpDuration}
                  format={formatNumber}
                />
              }
              accent={`${formatNumber(overdueFollowUpsCount)} Overdue`}
              icon={<ClockCircleOutlined />}
              variant="rose"
            >
              <Button type="link" danger className="crm-dashboard-card__link" onClick={() => navigate('/lead')}>
                View All <RightOutlined />
              </Button>
            </LeadMetricCard>

            <LeadMetricCard
              title="Conversions"
              enterIndex={4}
              value={
                <>
                  <AnimatedCount
                    value={bookedDealsCount}
                    enabled={metricsReady}
                    duration={countUpDuration}
                    format={formatNumber}
                  />{' '}
                  Booked ·{' '}
                  <AnimatedCount
                    value={closedDealsCount}
                    enabled={metricsReady}
                    duration={countUpDuration}
                    format={formatNumber}
                  />{' '}
                  Closed
                </>
              }
              accent={
                <>
                  <AnimatedCount
                    value={Number(conversionRate)}
                    enabled={metricsReady}
                    duration={countUpDuration}
                    decimals={1}
                  />
                  % Win Rate
                </>
              }
              icon={<TrophyOutlined />}
              variant="violet"
            >
              Best closer: {bestSalesperson}
            </LeadMetricCard>
          </Row>

          <Row gutter={[14, 14]} className="crm-dashboard__section">
            <Col className="gutter-row w-full" xs={{ span: 24 }} lg={{ span: 16 }}>
              <div
                className="whiteBox shadow crm-dashboard-funnel crm-dashboard-enter"
                style={enterDelay(5)}
              >
                <div className="crm-dashboard-panel-heading">
                  <div>
                    <span>Lead Funnel</span>
                    <h3>Pipeline Snapshot: New Lead → Booked → Closed</h3>
                  </div>
                  <Tag color="cyan">
                    <AnimatedCount
                      value={totalLeads}
                      enabled={metricsReady}
                      duration={countUpDuration}
                      format={formatNumber}
                    />{' '}
                    total leads
                  </Tag>
                </div>

                <div className="crm-dashboard-funnel__flow">
                  {funnelCounts.map((stage, index) => {
                    const width = Math.max(26, Math.round((stage.count / maxFunnelCount) * 100));
                    return (
                      <button
                        type="button"
                        className={`crm-dashboard-funnel__stage${selectedFunnelStage.key === stage.key ? ' crm-dashboard-funnel__stage--active' : ''
                          }`}
                        key={stage.label}
                        onClick={() => setSelectedFunnelKey(stage.key)}
                      >
                        <div className="crm-dashboard-funnel__label">
                          <span>{stage.label}</span>
                          <strong>
                            <AnimatedCount
                              value={stage.count}
                              enabled={metricsReady}
                              duration={countUpDuration}
                              format={formatNumber}
                            />
                          </strong>
                        </div>
                        <div className="crm-dashboard-funnel__bar-wrap">
                          <div
                            className="crm-dashboard-funnel__bar"
                            style={{
                              width: `${width}%`,
                              background: isDark
                                ? `linear-gradient(90deg, color-mix(in srgb, ${stage.darkColor} 48%, transparent), ${stage.darkColor})`
                                : `linear-gradient(90deg, ${stage.color}, rgba(13, 148, 136, 0.7))`,
                            }}
                          />
                        </div>
                        <div className="crm-dashboard-funnel__stats">
                          <span>{stage.share}% of total</span>
                          {index > 0 ? (
                            <strong>{formatNumber(stage.dropOff)} fewer</strong>
                          ) : (
                            <strong>entry stage</strong>
                          )}
                        </div>
                        {index < funnelCounts.length - 1 ? (
                          <RightOutlined className="crm-dashboard-funnel__arrow" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

                <div className="crm-dashboard-funnel__insights">
                  <div className="crm-dashboard-funnel__insight-heading">
                    <div>
                      <span>Selected Stage</span>
                      <h4>{selectedFunnelStage.label}</h4>
                    </div>
                    <Tag color="blue">
                      <AnimatedCount
                        value={selectedFunnelStage.count}
                        enabled={metricsReady}
                        duration={countUpDuration}
                        format={formatNumber}
                      />{' '}
                      leads
                    </Tag>
                  </div>

                  <div className="crm-dashboard-funnel__insight-grid">
                    <div>
                      <span>Share</span>
                      <strong>{selectedFunnelStage.share}%</strong>
                    </div>
                    <div>
                      <span>Drop-off vs prior stage</span>
                      <strong>
                        <AnimatedCount
                          value={selectedFunnelStage.dropOff}
                          enabled={metricsReady}
                          duration={countUpDuration}
                          format={formatNumber}
                        />
                      </strong>
                    </div>
                  </div>

                  <div className="crm-dashboard-funnel__lead-list">
                    {selectedStageLeads.length > 0 ? (
                      selectedStageLeads.slice(0, 4).map((lead) => (
                        <div className="crm-dashboard-funnel__lead" key={lead.id}>
                          <span>
                            {lead.firstName} {lead.lastName}
                          </span>
                          <small>{lead.source || lead.email || lead.phone || 'Lead opportunity'}</small>
                        </div>
                      ))
                    ) : (
                      <div className="crm-dashboard-funnel__empty">No leads currently in this stage.</div>
                    )}
                  </div>

                  <Button
                    className="crm-dashboard-funnel__kanban"
                    onClick={() =>
                      navigate(`/lead/kanban?stage=${encodeURIComponent(selectedFunnelStage.kanbanStage)}`)
                    }
                  >
                    View in Kanban <RightOutlined />
                  </Button>
                </div>
              </div>
            </Col>

            <Col className="gutter-row w-full" xs={{ span: 24 }} lg={{ span: 8 }}>
              <div className="crm-dashboard-side-stack">
                <div
                  className="whiteBox shadow crm-dashboard-call-meter crm-dashboard-enter"
                  style={enterDelay(6)}
                >
                  <div className="crm-dashboard-panel-heading">
                    <div>
                      <span>Call Activity</span>
                      <h3>Total Calls Made</h3>
                    </div>
                    <Tag color="cyan">
                      <AnimatedCount
                        value={totalCalls}
                        enabled={metricsReady}
                        duration={countUpDuration}
                        format={formatNumber}
                      />{' '}
                      calls
                    </Tag>
                  </div>

                  <div className="crm-dashboard-call-meter__body">
                    <div
                      className="crm-dashboard-call-meter__dial"
                      style={{
                        '--call-meter-percent': `${callProgressPercentage * 3.6}deg`,
                      }}
                    >
                      <span>
                        <AnimatedCount
                          value={callProgressPercentage}
                          enabled={metricsReady}
                          duration={countUpDuration}
                        />
                        %
                      </span>
                    </div>
                    <div>
                      <strong>
                        <AnimatedCount
                          value={callsToday}
                          enabled={metricsReady}
                          duration={countUpDuration}
                          format={formatNumber}
                        />{' '}
                        Calls Today
                      </strong>
                      <p>
                        Target: {dailyCallTarget} daily calls. Tracks all-time and daily call disposition logs.
                      </p>
                    </div>
                  </div>
                </div>

                <div
                  className="whiteBox shadow crm-dashboard-completion-meter crm-dashboard-enter"
                  style={enterDelay(7)}
                >
                  <div className="crm-dashboard-panel-heading">
                    <div>
                      <span>Follow-Up Completion</span>
                      <h3>Today&apos;s Activity</h3>
                    </div>
                    <Tag color="green">
                      <AnimatedCount
                        value={followUpCompletionRate}
                        enabled={metricsReady}
                        duration={countUpDuration}
                      />
                      %
                    </Tag>
                  </div>

                  <div className="crm-dashboard-completion-meter__body">
                    <div className="crm-dashboard-completion-meter__bar">
                      <span style={{ width: `${followUpCompletionRate}%` }} />
                    </div>
                    <div className="crm-dashboard-completion-meter__stats">
                      <strong>
                        <AnimatedCount
                          value={completedFollowUpsToday}
                          enabled={metricsReady}
                          duration={countUpDuration}
                          format={formatNumber}
                        />{' '}
                        /{' '}
                        <AnimatedCount
                          value={scheduledFollowUpsToday}
                          enabled={metricsReady}
                          duration={countUpDuration}
                          format={formatNumber}
                        />{' '}
                        Completed
                      </strong>
                      <p>Tracks today&apos;s completed follow-up activity against pending follow-up workload.</p>
                    </div>
                  </div>
                </div>

                <div
                  className="whiteBox shadow crm-dashboard-followups crm-dashboard-enter"
                  style={enterDelay(8)}
                >
                  <div className="crm-dashboard-panel-heading">
                    <div>
                      <span>Daily Focus</span>
                      <h3>Follow-up Priority</h3>
                    </div>
                    {overdueFollowUpsCount > 0 ? (
                      <span className="crm-dashboard-followups__alert">
                        <AnimatedCount
                          value={overdueFollowUpsCount}
                          enabled={metricsReady}
                          duration={countUpDuration}
                          format={formatNumber}
                        />
                      </span>
                    ) : null}
                  </div>
                  <div className="crm-dashboard-followups__number">
                    <AnimatedCount
                      value={followUpsDueCount}
                      enabled={metricsReady}
                      duration={countUpDuration}
                      format={formatNumber}
                    />
                  </div>
                  <p>Callbacks and hot leads that need attention today.</p>
                  <div className="crm-dashboard-followups__split">
                    <span>Due Today</span>
                    <strong>
                      <AnimatedCount
                        value={Math.max(followUpsDueCount - overdueFollowUpsCount, 0)}
                        enabled={metricsReady}
                        duration={countUpDuration}
                        format={formatNumber}
                      />
                    </strong>
                  </div>
                  <div className="crm-dashboard-followups__split crm-dashboard-followups__split--danger">
                    <span>Overdue</span>
                    <strong>
                      <AnimatedCount
                        value={overdueFollowUpsCount}
                        enabled={metricsReady}
                        duration={countUpDuration}
                        format={formatNumber}
                      />
                    </strong>
                  </div>
                  <Button block className="crm-dashboard-followups__button" onClick={() => navigate('/lead')}>
                    View All Follow-ups
                  </Button>
                </div>
              </div>
            </Col>
          </Row>
        </>
      )}

      <Row gutter={[14, 14]} className="crm-dashboard__section">
        <Col className="gutter-row w-full" sm={{ span: 24 }} lg={{ span: 12 }}>
          <div
            className="whiteBox shadow pad20 crm-dashboard-table-card crm-dashboard-enter"
            style={enterDelay(9)}
          >
            <h3>{translate('Recent Invoices')}</h3>
            <RecentTable entity={'invoice'} dataTableColumns={dataTableColumns} />
          </div>
        </Col>

        <Col className="gutter-row w-full" sm={{ span: 24 }} lg={{ span: 12 }}>
          <div
            className="whiteBox shadow pad20 crm-dashboard-table-card crm-dashboard-enter"
            style={enterDelay(10)}
          >
            <h3>{translate('Recent Quotes')}</h3>
            <RecentTable entity={'quote'} dataTableColumns={dataTableColumns} />
          </div>
        </Col>
      </Row>
    </div>
  );
}
