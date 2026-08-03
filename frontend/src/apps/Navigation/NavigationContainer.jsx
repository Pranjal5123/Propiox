import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, Drawer, Layout, Menu } from 'antd';
import { MenuOutlined } from '@ant-design/icons';

import { useAppContext } from '@/context/appContext';
import useLanguage from '@/locale/useLanguage';
import useResponsive from '@/hooks/useResponsive';
import { useSelector } from 'react-redux';
import { selectTheme } from '@/redux/theme/selectors';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import BrandLogo from '@/components/BrandLogo/BrandLogo';

import {
  buildNavigationItems,
  filterNavigationItems,
  getHiddenNavKeysForRole,
  pathToMenuKey,
  pathToOpenKeys,
} from './navigationMenu';

const { Sider } = Layout;
const HOVER_CLOSE_DELAY_MS = 280;

function getSubmenuKey(element) {
  const submenu = element?.closest?.('.ant-menu-submenu');
  if (!submenu) return null;
  return submenu.querySelector('[data-submenu-key]')?.getAttribute('data-submenu-key') || null;
}

export default function Navigation() {
  const { isMobile } = useResponsive();
  return isMobile ? <MobileSidebar /> : <Sidebar collapsible={false} />;
}

function Sidebar({ collapsible, isMobile = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const translate = useLanguage();

  const { state: stateApp, appContextAction } = useAppContext();
  const { isNavMenuClose } = stateApp;
  const { navMenu } = appContextAction;

  const currentTheme = useSelector(selectTheme);
  const currentAdmin = useSelector(selectCurrentAdmin);

  const menuWrapRef = useRef(null);
  const closeTimerRef = useRef(null);
  const submenuHandlersRef = useRef(new Map());

  const menuItems = useMemo(() => buildNavigationItems(translate), [translate]);
  const hiddenKeys = useMemo(
    () => getHiddenNavKeysForRole(currentAdmin?.role),
    [currentAdmin?.role]
  );
  const filteredItems = useMemo(
    () => filterNavigationItems(menuItems, hiddenKeys),
    [menuItems, hiddenKeys]
  );

  const selectedKey = pathToMenuKey(location.pathname);
  const routeOpenKeys = useMemo(() => pathToOpenKeys(location.pathname), [location.pathname]);
  const [openKeys, setOpenKeys] = useState(() => routeOpenKeys);

  useEffect(() => {
    setOpenKeys((prev) => {
      const merged = [...new Set([...prev, ...routeOpenKeys])];
      return merged.length === prev.length && merged.every((k) => prev.includes(k)) ? prev : merged;
    });
  }, [routeOpenKeys]);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const openSubmenuOnHover = useCallback(
    (key) => {
      if (!key || isMobile) return;
      clearCloseTimer();
      setOpenKeys([...new Set([...routeOpenKeys, key])]);
    },
    [clearCloseTimer, isMobile, routeOpenKeys]
  );

  const scheduleCloseSubmenu = useCallback(
    (submenuEl, key) => {
      if (!key || isMobile || !submenuEl) return;
      clearCloseTimer();
      closeTimerRef.current = setTimeout(() => {
        if (submenuEl.matches(':hover')) return;
        setOpenKeys((prev) => {
          if (routeOpenKeys.includes(key)) {
            return prev.includes(key) ? prev : [...prev, key];
          }
          return prev.filter((k) => k !== key);
        });
      }, HOVER_CLOSE_DELAY_MS);
    },
    [clearCloseTimer, isMobile, routeOpenKeys]
  );

  const detachSubmenuHoverListeners = useCallback(() => {
    submenuHandlersRef.current.forEach(({ el, onEnter, onLeave }) => {
      el.removeEventListener('mouseenter', onEnter);
      el.removeEventListener('mouseleave', onLeave);
    });
    submenuHandlersRef.current.clear();
  }, []);

  const attachSubmenuHoverListeners = useCallback(() => {
    if (isMobile) return;
    const root = menuWrapRef.current;
    if (!root) return;

    detachSubmenuHoverListeners();

    root.querySelectorAll('.ant-menu-submenu').forEach((submenuEl) => {
      const key = getSubmenuKey(submenuEl);
      if (!key) return;

      const onEnter = () => openSubmenuOnHover(key);

      const onLeave = (event) => {
        const related = event.relatedTarget;
        if (related && submenuEl.contains(related)) return;
        if (related && root.contains(related) && related.closest('.ant-menu-submenu')) {
          clearCloseTimer();
          return;
        }
        scheduleCloseSubmenu(submenuEl, key);
      };

      submenuEl.addEventListener('mouseenter', onEnter);
      submenuEl.addEventListener('mouseleave', onLeave);
      submenuHandlersRef.current.set(key, { el: submenuEl, onEnter, onLeave });
    });
  }, [
    detachSubmenuHoverListeners,
    isMobile,
    openSubmenuOnHover,
    scheduleCloseSubmenu,
    clearCloseTimer,
  ]);

  useEffect(() => {
    if (isMobile) {
      detachSubmenuHoverListeners();
      return undefined;
    }

    const root = menuWrapRef.current;
    if (!root) return undefined;

    let rafId = 0;
    const scheduleAttach = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => attachSubmenuHoverListeners());
    };

    scheduleAttach();

    const observer = new MutationObserver((mutations) => {
      const needsRebind = mutations.some((m) => m.type === 'childList');
      if (needsRebind) {
        scheduleAttach();
      }
    });
    observer.observe(root, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      detachSubmenuHoverListeners();
      clearCloseTimer();
    };
  }, [
    attachSubmenuHoverListeners,
    detachSubmenuHoverListeners,
    clearCloseTimer,
    filteredItems,
    isMobile,
  ]);

  const handleOpenChange = useCallback(
    (keys) => {
      if (isMobile) {
        setOpenKeys(keys);
        return;
      }
      setOpenKeys([...new Set([...routeOpenKeys, ...keys])]);
    },
    [isMobile, routeOpenKeys]
  );

  const onCollapse = () => {
    navMenu.collapse();
  };

  return (
    <Sider
      collapsible={collapsible}
      collapsed={collapsible ? isNavMenuClose : collapsible}
      onCollapse={onCollapse}
      className={`navigation navigation--${currentTheme}`}
      width={220}
      style={{
        overflow: 'hidden',
        position: isMobile ? 'absolute' : 'sticky',
      }}
      theme={currentTheme}
    >
      <div
        className={`logo logo--crm ${isNavMenuClose ? 'logo--collapsed' : ''}`}
        onClick={() => navigate('/')}
        onKeyDown={(e) => e.key === 'Enter' && navigate('/')}
        role="button"
        tabIndex={0}
        aria-label={translate('dashboard')}
      >
        <BrandLogo ariaHidden compact={!isMobile && isNavMenuClose} themeMode={currentTheme} />
      </div>
      <div ref={menuWrapRef} className="navigation-menu-wrap">
        <Menu
          items={filteredItems}
          mode="inline"
          theme={currentTheme}
          selectedKeys={[selectedKey]}
          openKeys={isNavMenuClose && collapsible ? [] : openKeys}
          onOpenChange={handleOpenChange}
          style={{
            width: '100%',
            borderRight: 0,
            background: 'transparent',
          }}
        />
      </div>
    </Sider>
  );
}

function MobileSidebar() {
  const [visible, setVisible] = useState(false);

  return (
    <>
      <Button
        type="text"
        size="large"
        onClick={() => setVisible(true)}
        className="mobile-sidebar-btn"
        style={{ marginLeft: 25 }}
      >
        <MenuOutlined style={{ fontSize: 18 }} />
      </Button>
      <Drawer width={250} placement="left" closable={false} onClose={() => setVisible(false)} open={visible}>
        <Sidebar collapsible={false} isMobile />
      </Drawer>
    </>
  );
}
