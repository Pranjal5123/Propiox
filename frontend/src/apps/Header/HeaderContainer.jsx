import { useMemo, useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  App,
  Avatar,
  Badge,
  Breadcrumb,
  Button,
  Dropdown,
  Form,
  AutoComplete,
  Input,
  Layout,
  Modal,
  Select,
  Tooltip,
  theme,
} from 'antd';

import {
  BellOutlined,
  CheckCircleOutlined,
  CloseOutlined,
  ClockCircleOutlined,
  DownloadOutlined,
  FireOutlined,
  HomeOutlined,
  LogoutOutlined,
  MoonOutlined,
  PlusOutlined,
  SearchOutlined,
  SunOutlined,
  ToolOutlined,
  UserAddOutlined,
  UserOutlined,
} from '@ant-design/icons';

import { selectCurrentAdmin } from '@/redux/auth/selectors';
import { setTheme } from '@/redux/theme/actions';
import { selectTheme } from '@/redux/theme/selectors';

import { FILE_BASE_URL } from '@/config/serverApiConfig';
import { request } from '@/request';
import LeadDuplicateModal from '@/components/LeadDuplicateModal';
import { isLeadDuplicateResponse, submitLeadCreate } from '@/utils/leadCreate';

import useLanguage from '@/locale/useLanguage';
import { isHotLead, PIPELINE_STAGES, DISPO_OPTIONS as PIPELINE_DISPO_OPTIONS } from '@/constants/leadPipeline';

/* ─── Constants ─────────────────────────────────────────────────────── */

/** Set to true when night/light mode toggle is ready for users */
const SHOW_THEME_TOGGLE = true;

const EXPORTABLE_ENTITY_BY_PATH = {
  '/customer': 'customer',
  '/lead': 'lead',
  '/lead/kanban': 'lead',
  '/booking': 'booking',
  '/project': 'project',
  '/unit': 'unit',
  '/invoice': 'invoice',
  '/quote': 'quote',
  '/payment': 'payment',
  '/payment/mode': 'paymentMode',
  '/taxes': 'taxes',
  '/reports': 'reports',
  '/reports/salesperson': 'salespersonReports',
};

// Breadcrumb label map: pathname segment → human label
const BREADCRUMB_LABELS = {
  '': 'Dashboard',
  customer: 'Customers',
  lead: 'Leads',
  kanban: 'Pipeline',
  booking: 'Bookings',
  project: 'Projects',
  unit: 'Units',
  invoice: 'Invoices',
  quote: 'Quotes',
  payment: 'Payments',
  mode: 'Payment Modes',
  taxes: 'Taxes',
  settings: 'Settings',
  users: 'Users',
  'register-user': 'Register User',
  reports: 'Reports',
  salesperson: 'Salesperson Reports',
  profile: 'Profile',
  about: 'About',
  create: 'Create',
  read: 'Details',
  update: 'Edit',
  pay: 'Record Payment',
};

const DISPO_OPTIONS = PIPELINE_DISPO_OPTIONS.map((o) => o.value);
const SOURCE_OPTIONS = ['Website', 'Referral', 'Social Media', 'Cold Call', 'Walk-in', 'Other'];
const STAGE_OPTIONS = PIPELINE_STAGES;

/* ─── CSV helpers ────────────────────────────────────────────────────── */

function normalizeCsvValue(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function toCsv(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return '';
  const headers = Array.from(
    rows.reduce((acc, row) => {
      Object.keys(row || {}).forEach((key) => acc.add(key));
      return acc;
    }, new Set())
  );
  const escapeCell = (value) => `"${normalizeCsvValue(value).replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((header) => escapeCell(row?.[header])).join(',')),
  ];
  return lines.join('\n');
}

function downloadCsvFile(content, filename) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/* ─── Dynamic Breadcrumb ─────────────────────────────────────────────── */

function NavBreadcrumb() {
  const location = useLocation();

  const crumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);

    const items = [
      {
        title: (
          <Link to="/">
            <HomeOutlined style={{ fontSize: 13 }} />
          </Link>
        ),
        key: 'home',
      },
    ];

    // Skip dynamic ID segments (UUIDs / numbers)
    const isDynamic = (seg) => /^\d+$/.test(seg) || /^[0-9a-f-]{24,}$/i.test(seg);

    parts.forEach((seg, idx) => {
      if (isDynamic(seg)) return;
      const label = BREADCRUMB_LABELS[seg] ?? seg.charAt(0).toUpperCase() + seg.slice(1);
      const path = '/' + parts.slice(0, idx + 1).join('/');
      const isLast = idx === parts.length - 1 || isDynamic(parts[idx + 1]);
      items.push({
        title: isLast ? (
          <span style={{ fontWeight: 600 }}>{label}</span>
        ) : (
          <Link to={path}>{label}</Link>
        ),
        key: path,
      });
    });

    return items;
  }, [location.pathname]);

  return (
    <Breadcrumb
      className="crm-breadcrumb"
      items={crumbs}
      separator={<span style={{ color: 'rgba(15,23,42,0.3)', fontSize: 11 }}>/</span>}
    />
  );
}

/* ─── Notification Panel ─────────────────────────────────────────────── */

const fallbackNotifications = [
  {
    id: 'pipeline-overview',
    type: 'success',
    title: 'Pipeline ready',
    desc: 'Open leads to review today\'s active opportunities.',
    time: 'Now',
    read: true,
    path: '/lead',
  },
];

function leadName(lead) {
  return [lead?.firstName, lead?.lastName].filter(Boolean).join(' ') || 'Lead';
}

function leadNotificationIcon(type) {
  if (type === 'hot') return <FireOutlined style={{ color: '#ef4444' }} />;
  if (type === 'success') return <CheckCircleOutlined style={{ color: '#10b981' }} />;
  return <ClockCircleOutlined style={{ color: '#f59e0b' }} />;
}

function ProfileDropdownSummary({ admin, token, onNavigate }) {
  return (
    <div className="profileDropdown" onClick={() => onNavigate('/profile')}>
      <Avatar
        size="large"
        className="last"
        src={admin?.photo ? FILE_BASE_URL + admin.photo : undefined}
        style={{
          color: token.colorPrimary,
          backgroundColor: admin?.photo ? 'none' : token.colorPrimaryBg,
          border: `1px solid ${token.colorBorderSecondary}`,
        }}
      >
        {admin?.name?.charAt(0)?.toUpperCase()}
      </Avatar>
      <div className="profileDropdownInfo">
        <p>
          {admin?.name} {admin?.surname}
        </p>
        <p>{admin?.email}</p>
      </div>
    </div>
  );
}

function ProfileMenuLabel({ text }) {
  return <span>{text}</span>;
}

function buildLeadNotifications(leads = []) {
  const hotLeads = leads
    .filter(isHotLead)
    .slice(0, 2)
    .map((lead) => ({
      id: `hot-${lead.id}`,
      type: 'hot',
      title: 'Hot lead needs attention',
      desc: `${leadName(lead)} is marked high intent.`,
      time: lead.daysInStage ? `${lead.daysInStage}d in stage` : 'Active now',
      read: false,
      path: '/lead/kanban',
    }));

  const followUps = leads
    .filter((lead) => lead.dispo === 'Callback' || lead.isEscalated)
    .slice(0, 2)
    .map((lead) => ({
      id: `followup-${lead.id}`,
      type: 'time',
      title: lead.isEscalated ? 'Escalated follow-up' : 'Follow-up reminder',
      desc: `${leadName(lead)} is waiting for a callback.`,
      time: lead.daysInStage ? `${lead.daysInStage}d pending` : 'Due today',
      read: false,
      path: '/lead',
    }));

  return [...hotLeads, ...followUps].slice(0, 4);
}

function NotificationDropdown() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState(fallbackNotifications);
  const [loading, setLoading] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;

  useEffect(() => {
    let mounted = true;

    const loadNotifications = async () => {
      setLoading(true);
      try {
        const response = await request.get({ entity: 'lead/notification-feed' });
        if (!mounted) return;

        if (response?.success && Array.isArray(response.result)) {
          const leadNotifications = buildLeadNotifications(response.result);
          setNotifications(leadNotifications.length ? leadNotifications : fallbackNotifications);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    loadNotifications();
    return () => {
      mounted = false;
    };
  }, []);

  const markAllRead = (e) => {
    e.stopPropagation();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleNotifClick = (notif) => {
    setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
    navigate(notif.path);
  };

  const dismissNotification = (e, notifId) => {
    e.stopPropagation();
    setNotifications((prev) => prev.filter((n) => n.id !== notifId));
  };

  const clearRead = (e) => {
    e.stopPropagation();
    setNotifications((prev) => prev.filter((n) => !n.read));
  };

  const dropdownContent = (
    <div className="notif-panel">
      <div className="notif-panel__header">
        <div>
          <span className="notif-panel__eyebrow">Today</span>
          <span className="notif-panel__title">Smart Alerts</span>
        </div>
        <div className="notif-panel__actions">
          {notifications.some((n) => n.read) && (
            <button className="notif-panel__mark-all" onClick={clearRead}>
              Clear read
            </button>
          )}
          {unreadCount > 0 && (
            <button className="notif-panel__mark-all" onClick={markAllRead}>
              Mark all read
            </button>
          )}
        </div>
      </div>
      <div className="notif-panel__list">
        {loading ? (
          <div className="notif-panel__empty">Checking active leads...</div>
        ) : notifications.length === 0 ? (
          <div className="notif-panel__empty">All caught up.</div>
        ) : (
          notifications.map((notif) => (
            <div
              key={notif.id}
              className={`notif-item${notif.read ? '' : ' notif-item--unread'}`}
              onClick={() => handleNotifClick(notif)}
            >
              <div className={`notif-item__icon notif-item__icon--${notif.type}`}>
                {leadNotificationIcon(notif.type)}
              </div>
              <div className="notif-item__body">
                <div className="notif-item__title">{notif.title}</div>
                <div className="notif-item__desc">{notif.desc}</div>
                <div className="notif-item__time">{notif.time}</div>
              </div>
              <button
                type="button"
                className="notif-item__dismiss"
                aria-label="Dismiss notification"
                onClick={(e) => dismissNotification(e, notif.id)}
              >
                <CloseOutlined />
              </button>
              {!notif.read && <span className="notif-item__dot" />}
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <Dropdown
      dropdownRender={() => dropdownContent}
      trigger={['click']}
      placement="bottomRight"
      overlayClassName="notif-dropdown-overlay"
    >
      <Tooltip title="Notifications" placement="bottom">
        <button
          type="button"
          className={`header-icon-btn header-icon-btn--notif${unreadCount ? ' header-icon-btn--active' : ''}`}
          aria-label={`${unreadCount} unread notifications`}
        >
          <span className="header-icon-btn__glow" aria-hidden />
          <Badge count={unreadCount} size="small" offset={[-2, 2]}>
            <BellOutlined className="header-icon-btn__icon" />
          </Badge>
        </button>
      </Tooltip>
    </Dropdown>
  );
}

/* ─── Quick Add Lead Modal ───────────────────────────────────────────── */

function QuickAddLeadButton() {
  const { notification } = App.useApp();
  const navigate = useNavigate();
  const currentTheme = useSelector(selectTheme);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm();
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [duplicateMatches, setDuplicateMatches] = useState([]);
  const [hiddenDuplicate, setHiddenDuplicate] = useState(false);
  const [pendingValues, setPendingValues] = useState(null);

  const completeCreate = (values, merged = false) => {
    notification.success({
      message: merged ? 'Lead merged' : 'Lead created!',
      description: merged
        ? 'New details were merged into the existing lead.'
        : `${values.firstName} ${values.lastName} has been added.`,
    });
    form.resetFields();
    setOpen(false);
    setDuplicateOpen(false);
    setPendingValues(null);
    navigate('/lead');
  };

  const submitLead = async (values, mergeIntoId = null) => {
    setLoading(true);
    try {
      const res = await submitLeadCreate({ values, mergeIntoId });
      if (isLeadDuplicateResponse(res)) {
        setPendingValues(values);
        setDuplicateMatches(res.matches || []);
        setHiddenDuplicate(Boolean(res.hiddenDuplicate));
        setDuplicateOpen(true);
        return;
      }
      if (res?.success) {
        completeCreate(values, Boolean(res.merged));
      } else {
        notification.error({ message: 'Failed to create lead', description: res?.message });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      await submitLead(values);
    } catch {
      // validation errors
    }
  };

  const handleDuplicateSkip = () => {
    setDuplicateOpen(false);
    setPendingValues(null);
    setDuplicateMatches([]);
    setHiddenDuplicate(false);
  };

  const handleDuplicateMerge = async (leadId) => {
    if (!pendingValues) return;
    await submitLead(pendingValues, leadId);
  };

  return (
    <>
      <Tooltip title="Quick Add Lead" placement="bottom">
        <Button
          type="primary"
          icon={<UserAddOutlined />}
          className="header-quick-add-btn"
          onClick={() => setOpen(true)}
        >
          <span className="header-quick-add-btn__label">Add Lead</span>
        </Button>
      </Tooltip>

      <Modal
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <PlusOutlined style={{ color: currentTheme === 'dark' ? '#00D4AA' : '#0d9488' }} />
            <span>Quick Add Lead</span>
          </div>
        }
        open={open}
        onOk={handleSubmit}
        onCancel={() => { setOpen(false); form.resetFields(); }}
        okText="Create Lead"
        confirmLoading={loading}
        okButtonProps={{ className: 'header-modal-ok-btn' }}
        width={520}
        destroyOnClose
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
            <Form.Item
              name="firstName"
              label="First Name"
              rules={[{ required: true, message: 'Required' }]}
            >
              <Input placeholder="e.g. Rahul" />
            </Form.Item>
            <Form.Item
              name="lastName"
              label="Last Name"
              rules={[{ required: true, message: 'Required' }]}
            >
              <Input placeholder="e.g. Sharma" />
            </Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
            <Form.Item
              name="phone"
              label="Phone"
              rules={[{ required: true, message: 'Phone is required' }]}
            >
              <Input placeholder="+91 9XXXXXXXXX" />
            </Form.Item>
            <Form.Item
              name="email"
              label="Email"
              rules={[
                { required: true, message: 'Email is required' },
                { type: 'email', message: 'Enter a valid email' },
              ]}
            >
              <Input type="email" placeholder="email@example.com" />
            </Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
            <Form.Item name="pipeline_stage" label="Pipeline Stage" initialValue="New Lead">
              <Select options={STAGE_OPTIONS.map((s) => ({ value: s, label: s }))} />
            </Form.Item>
            <Form.Item name="dispo" label="Disposition" initialValue="Warm">
              <Select options={DISPO_OPTIONS.map((d) => ({ value: d, label: d }))} />
            </Form.Item>
          </div>
          <Form.Item name="source" label="Source">
            <Select
              placeholder="Select source"
              options={SOURCE_OPTIONS.map((s) => ({ value: s, label: s }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      <LeadDuplicateModal
        open={duplicateOpen}
        matches={duplicateMatches}
        hiddenDuplicate={hiddenDuplicate}
        loading={loading}
        onSkip={handleDuplicateSkip}
        onMerge={handleDuplicateMerge}
      />
    </>
  );
}

/* ─── Main Header ────────────────────────────────────────────────────── */

export default function HeaderContent() {
  const { token } = theme.useToken();
  const currentAdmin = useSelector(selectCurrentAdmin);
  const currentTheme = useSelector(selectTheme);
  const dispatch = useDispatch();
  const { Header } = Layout;
  const { notification } = App.useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState('');
  const [exporting, setExporting] = useState(false);

  const translate = useLanguage();
  const currentEntity = EXPORTABLE_ENTITY_BY_PATH[location.pathname];
  const canExportCurrentView = Boolean(currentEntity);

  const toggleTheme = () => {
    dispatch(setTheme(currentTheme === 'dark' ? 'light' : 'dark'));
  };

  const navSearchOptions = useMemo(
    () => [
      { path: '/', label: translate('dashboard') },
      { path: '/customer', label: translate('customers') },
      { path: '/lead', label: translate('leads') },
      { path: '/invoice', label: translate('invoices') },
      { path: '/quote', label: translate('quote') },
      { path: '/payment', label: translate('payments') },
      { path: '/payment/mode', label: translate('payments_mode') },
      { path: '/taxes', label: translate('taxes') },
      { path: '/settings', label: translate('settings') },
      { path: '/about', label: translate('about') },
      { path: '/profile', label: translate('profile_settings') },
    ],
    [translate]
  );
  const autoCompleteOptions = useMemo(
    () =>
      navSearchOptions.map((item) => ({
        value: item.label,
        label: item.label,
        path: item.path,
      })),
    [navSearchOptions]
  );

  const filteredSearchOptions = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    if (!query) return autoCompleteOptions.slice(0, 8);
    return autoCompleteOptions
      .filter((item) => item.value.toLowerCase().includes(query))
      .slice(0, 8);
  }, [searchText, autoCompleteOptions]);

  const profileMenuItems = useMemo(
    () => [
      {
        label: (
          <ProfileDropdownSummary
            admin={currentAdmin}
            token={token}
            onNavigate={navigate}
          />
        ),
        key: 'ProfileDropdown',
      },
      { type: 'divider' },
      {
        icon: <UserOutlined />,
        key: 'settingProfile',
        label: (
          <Link to="/profile">
            <ProfileMenuLabel text={translate('profile_settings')} />
          </Link>
        ),
      },
      {
        icon: <ToolOutlined />,
        key: 'settingApp',
        label: <Link to="/settings">{translate('app_settings')}</Link>,
      },
      { type: 'divider' },
      {
        icon: <LogoutOutlined />,
        key: 'logout',
        label: <Link to="/logout">{translate('logout')}</Link>,
      },
    ],
    [currentAdmin, token, navigate, translate]
  );

  const handleSearchSubmit = async (value) => {
    const query = value.trim().toLowerCase();
    if (!query) { setSearchText(''); return; }

    const directMatch = autoCompleteOptions.find((item) => item.value.toLowerCase() === query);
    if (directMatch) { navigate(directMatch.path); setSearchText(''); return; }

    const fuzzyMatch = autoCompleteOptions.find((item) => item.value.toLowerCase().includes(query));
    if (fuzzyMatch) { navigate(fuzzyMatch.path); setSearchText(''); return; }

    const leadSearch = await request.search({
      entity: 'lead',
      options: { q: value.trim(), fields: 'firstName,lastName,email,phone' },
    });

    if (leadSearch?.success && Array.isArray(leadSearch.result) && leadSearch.result.length > 0) {
      navigate(`/lead?q=${encodeURIComponent(value.trim())}`);
      notification.success({
        message: 'Lead results found',
        description: `${leadSearch.result.length} matching lead(s) found.`,
      });
    } else {
      notification.info({
        message: 'No matching records',
        description: 'No module or lead matched your search. Try name, email, phone, or module names.',
      });
    }
    setSearchText('');
  };

  const handleExportCsv = async () => {
    if (!canExportCurrentView) {
      notification.info({
        message: 'CSV export unavailable',
        description: 'This page does not have tabular records to export.',
      });
      return;
    }

    setExporting(true);
    const result = await request.listAll({ entity: currentEntity });
    setExporting(false);

    if (!result?.success) {
      notification.error({
        message: 'CSV export failed',
        description: result?.message || 'Could not fetch records for export.',
      });
      return;
    }

    const rows = Array.isArray(result.result) ? result.result : [];
    if (rows.length === 0) {
      notification.info({ message: 'No data to export', description: 'There are no records in this module yet.' });
      return;
    }

    const csv = toCsv(rows);
    const dateSuffix = new Date().toISOString().slice(0, 10);
    downloadCsvFile(csv, `${currentEntity}-${dateSuffix}.csv`);
    notification.success({
      message: 'CSV exported',
      description: `${rows.length} records downloaded successfully.`,
    });
  };

  return (
    <Header
      className="crm-navbar"
      style={{
        ['--crm-navbar-bg']: token.colorBgContainer,
        ['--crm-navbar-border']: token.colorBorderSecondary,
        display: 'flex',
        alignItems: 'center',
        gap: 0,
        padding: '0 16px',
      }}
    >
      {/* ── Left: Breadcrumb ─────────────────────── */}
      <div className="crm-navbar__left">
        <NavBreadcrumb />
      </div>

      {/* ── Centre: Search ──────────────────────── */}
      <div className="header-search-wrap">
        <AutoComplete
          value={searchText}
          options={filteredSearchOptions}
          onSelect={(_, option) => {
            if (option.path) navigate(option.path);
            setSearchText('');
          }}
          onChange={setSearchText}
          style={{ width: '100%' }}
        >
          <Input
            allowClear
            onPressEnter={(e) => handleSearchSubmit(e.target.value)}
            placeholder="Search modules..."
            prefix={<SearchOutlined style={{ color: token.colorTextDescription }} />}
            className="header-search"
          />
        </AutoComplete>
      </div>

      {/* ── Right: Actions ──────────────────────── */}
      <div className="header-actions">
        {/* Quick Add Lead */}
        {currentAdmin?.role !== 'employee' && <QuickAddLeadButton />}

        {/* Notifications */}
        <NotificationDropdown />

        {/* Theme jewel — hidden until SHOW_THEME_TOGGLE is enabled */}
        {SHOW_THEME_TOGGLE && (
        <button
          type="button"
          className={`navbar-theme-jewel navbar-theme-jewel--${currentTheme}`}
          onClick={toggleTheme}
          aria-label={`Switch to ${currentTheme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${currentTheme === 'dark' ? 'light' : 'dark'} mode`}
        >
          <span className="navbar-theme-jewel__surface" aria-hidden>
            <span className="navbar-theme-jewel__halo" />
            <SunOutlined className="navbar-theme-jewel__icon navbar-theme-jewel__icon--sun" />
            <MoonOutlined className="navbar-theme-jewel__icon navbar-theme-jewel__icon--moon" />
            <span className="navbar-theme-jewel__core" />
            <span className="navbar-theme-jewel__spark navbar-theme-jewel__spark--one" />
            <span className="navbar-theme-jewel__spark navbar-theme-jewel__spark--two" />
          </span>
        </button>
        )}

        {/* Export CSV */}
        <Button
          icon={<DownloadOutlined />}
          className="header-export-btn"
          onClick={handleExportCsv}
          loading={exporting}
          disabled={!canExportCurrentView}
        >
          Export CSV
        </Button>

        {/* Avatar / profile dropdown */}
        <Dropdown
          menu={{ items: profileMenuItems, style: { minWidth: 260 } }}
          trigger={['click']}
          placement="bottomRight"
        >
          <Avatar
            className="last"
            src={currentAdmin?.photo ? FILE_BASE_URL + currentAdmin?.photo : undefined}
            style={{
              color: token.colorPrimary,
              backgroundColor: currentAdmin?.photo ? 'none' : token.colorPrimaryBg,
              border: `1px solid ${token.colorBorderSecondary}`,
              cursor: 'pointer',
            }}
            size="large"
          >
            {currentAdmin?.name?.charAt(0)?.toUpperCase()}
          </Avatar>
        </Dropdown>
      </div>
    </Header>
  );
}
