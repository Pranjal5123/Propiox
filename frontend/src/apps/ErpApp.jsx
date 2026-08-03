import { useLayoutEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { selectTheme } from '@/redux/theme/selectors';

import { Layout } from 'antd';

import Navigation from '@/apps/Navigation/NavigationContainer';

import HeaderContent from '@/apps/Header/HeaderContainer';
import PageLoader from '@/components/PageLoader';

import { settingsAction } from '@/redux/settings/actions';

import { selectSettings } from '@/redux/settings/selectors';

import AppRouter from '@/router/AppRouter';

import useResponsive from '@/hooks/useResponsive';

export default function ErpCrmApp() {
  const { Content } = Layout;

  // const { state: stateApp, appContextAction } = useAppContext();
  // // const { app } = appContextAction;
  // const { isNavMenuClose, currentApp } = stateApp;

  const { isMobile } = useResponsive();
  const currentTheme = useSelector(selectTheme);

  const dispatch = useDispatch();

  useLayoutEffect(() => {
    dispatch(settingsAction.list({ entity: 'setting' }));
  }, []);

  // const appSettings = useSelector(selectAppSettings);

  const { isSuccess: settingIsloaded } = useSelector(selectSettings);


  if (settingIsloaded)
    return (
      <Layout
        hasSider
        className={`erp-app-shell${currentTheme === 'dark' ? ' erp-app-shell--dark' : ''}`}
      >
        <Navigation />

        {isMobile ? (
          <Layout style={{ marginLeft: 0, minHeight: '100vh', background: 'transparent' }}>
            <HeaderContent />
            <Content
              style={{
                margin: '18px auto 26px',
                overflow: 'initial',
                width: '100%',
                padding: '0 16px',
                maxWidth: 'none',
              }}
            >
              <AppRouter />
            </Content>
          </Layout>
        ) : (
          <Layout style={{ minHeight: '100vh', background: 'transparent' }}>
            <HeaderContent />
            <Content
              style={{
                margin: '4px auto 32px',
                overflow: 'initial',
                width: '100%',
                padding: '0 28px',
                maxWidth: 1320,
              }}
            >
              <AppRouter />
            </Content>
          </Layout>
        )}
      </Layout>
    );
  else return <PageLoader />;
}
