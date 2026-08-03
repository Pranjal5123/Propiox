import { Link } from 'react-router-dom';
import {
  SettingOutlined,
  TeamOutlined,
  ContainerOutlined,
  FileSyncOutlined,
  DashboardOutlined,
  UserOutlined,
  ShopOutlined,
  WalletOutlined,
  ReconciliationOutlined,
  CalendarOutlined,
  HomeOutlined,
  BuildOutlined,
  BarChartOutlined,
} from '@ant-design/icons';

const iconStyle = { fontSize: '16px' };

export const NAV_SUBMENU_KEYS = ['paymentsGroup', 'usersGroup', 'reportsGroup'];

/** Marks submenu titles for sidebar hover-open (inline Menu ignores triggerSubMenuAction). */
export function submenuHoverLabel(key, text) {
  return (
    <span className="crm-nav-submenu__label" data-submenu-key={key}>
      {text}
    </span>
  );
}

/** Leaf key for Ant Design Menu selectedKeys from current path. */
export function pathToMenuKey(pathname) {
  const path = pathname === '/' ? '' : pathname.replace(/^\//, '');
  if (!path || path === 'dashboard') return 'dashboard';
  if (path.startsWith('payment/mode')) return 'paymentMode';
  if (path.startsWith('payment')) return 'payment';
  if (path.startsWith('settings')) return 'generalSettings';
  if (path.startsWith('users')) return 'users';
  if (path.startsWith('register-user')) return 'registerUser';
  if (path.startsWith('reports/salesperson')) return 'salespersonReports';
  if (path.startsWith('reports')) return 'reports';
  const root = path.split('/')[0];
  const bySegment = {
    customer: 'customer',
    lead: path === 'lead/kanban' ? 'leadKanban' : 'lead',
    booking: 'booking',
    project: 'project',
    unit: 'unit',
    invoice: 'invoice',
    quote: 'quote',
    taxes: 'taxes',
    about: 'about',
  };
  return bySegment[root] || root;
}

/** Parent submenu keys to expand for the active route. */
export function pathToOpenKeys(pathname) {
  const selected = pathToMenuKey(pathname);
  if (selected === 'payment' || selected === 'paymentMode') return ['paymentsGroup'];
  if (selected === 'users' || selected === 'registerUser') return ['usersGroup'];
  if (selected === 'salespersonReports' || selected === 'reports') return ['reportsGroup'];
  return [];
}

export function buildNavigationItems(translate) {
  return [
    {
      key: 'dashboard',
      icon: <DashboardOutlined style={iconStyle} />,
      label: <Link to="/">{translate('dashboard')}</Link>,
    },
    {
      key: 'lead',
      icon: <ShopOutlined style={iconStyle} />,
      label: <Link to="/lead">{translate('leads')}</Link>,
    },
    {
      key: 'leadKanban',
      icon: <ContainerOutlined style={iconStyle} />,
      label: <Link to="/lead/kanban">Pipeline</Link>,
    },
    {
      key: 'booking',
      icon: <CalendarOutlined style={iconStyle} />,
      label: <Link to="/booking">Bookings</Link>,
    },
    {
      key: 'project',
      icon: <HomeOutlined style={iconStyle} />,
      label: <Link to="/project">Projects</Link>,
    },
    {
      key: 'unit',
      icon: <BuildOutlined style={iconStyle} />,
      label: <Link to="/unit">Units</Link>,
    },
    {
      key: 'customer',
      icon: <TeamOutlined style={iconStyle} />,
      label: <Link to="/customer">{translate('customers')}</Link>,
    },
    {
      key: 'invoice',
      icon: <ReconciliationOutlined style={iconStyle} />,
      label: <Link to="/invoice">{translate('invoices')}</Link>,
    },
    {
      key: 'quote',
      icon: <FileSyncOutlined style={iconStyle} />,
      label: <Link to="/quote">{translate('quote')}</Link>,
    },
    {
      key: 'paymentsGroup',
      icon: <WalletOutlined style={iconStyle} />,
      label: submenuHoverLabel('paymentsGroup', translate('payments') || 'Payments'),
      children: [
        {
          key: 'payment',
          label: <Link to="/payment">{translate('payments') || 'Payments'}</Link>,
        },
        {
          key: 'paymentMode',
          label: (
            <Link to="/payment/mode">{translate('payment_modes') || translate('payments_mode') || 'Payment Modes'}</Link>
          ),
        },
      ],
    },
    {
      key: 'taxes',
      label: <Link to="/taxes">{translate('taxes')}</Link>,
      icon: <ContainerOutlined style={iconStyle} />,
    },
    {
      key: 'usersGroup',
      icon: <UserOutlined style={iconStyle} />,
      label: submenuHoverLabel('usersGroup', translate('users') || 'Users'),
      children: [
        {
          key: 'users',
          label: <Link to="/users">{translate('all_users') || translate('users_list') || 'All Users'}</Link>,
        },
        {
          key: 'registerUser',
          label: <Link to="/register-user">{translate('register_user') || 'Register User'}</Link>,
        },
      ],
    },
    {
      key: 'reportsGroup',
      icon: <BarChartOutlined style={iconStyle} />,
      label: submenuHoverLabel('reportsGroup', translate('reports') || 'Reports'),
      children: [
        {
          key: 'salespersonReports',
          label: (
            <Link to="/reports/salesperson">
              {translate('salesperson_reports') || 'Salesperson Reports'}
            </Link>
          ),
        },
      ],
    },
    {
      key: 'generalSettings',
      label: <Link to="/settings">{translate('settings')}</Link>,
      icon: <SettingOutlined style={iconStyle} />,
    },
  ];
}

/** Remove items (and empty groups) hidden for the current role. */
export function filterNavigationItems(items, hiddenKeys) {
  if (!hiddenKeys?.length) return items;

  return items
    .map((item) => {
      if (hiddenKeys.includes(item.key)) return null;
      if (item.children?.length) {
        const children = filterNavigationItems(item.children, hiddenKeys);
        if (!children.length) return null;
        return { ...item, children };
      }
      return hiddenKeys.includes(item.key) ? null : item;
    })
    .filter(Boolean);
}

export function getHiddenNavKeysForRole(role) {
  if (role === 'employee') {
    return [
      'taxes',
      'paymentMode',
      'generalSettings',
      'about',
      'users',
      'registerUser',
      'usersGroup',
    ];
  }
  if (!['admin', 'owner'].includes(role)) {
    return ['users', 'registerUser', 'usersGroup'];
  }
  return [];
}
