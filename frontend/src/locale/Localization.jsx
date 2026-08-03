import { useEffect } from 'react';
import { App, ConfigProvider, theme } from 'antd';
import { useSelector } from 'react-redux';
import { selectTheme } from '@/redux/theme/selectors';

import AntdNotificationBridge from './AntdNotificationBridge';

export default function Localization({ children }) {
  const currentTheme = useSelector(selectTheme);
  const { defaultAlgorithm, darkAlgorithm } = theme;
  const isDark = currentTheme === 'dark';

  const lightToken = {
    colorPrimary: '#0d9488',
    colorLink: '#0f766e',
    colorSuccess: '#059669',
    colorInfo: '#0284c7',
    fontFamily:
      'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  };

  const darkToken = {
    colorPrimary: '#00D4AA',
    colorLink: '#00D4AA',
    colorSuccess: '#00E5A0',
    colorWarning: '#FFB547',
    colorError: '#FF6B35',
    colorInfo: '#6C63FF',
    colorBgBase: '#0F1117',
    colorBgContainer: '#1A1D27',
    colorBgElevated: '#1A1D27',
    colorBorder: '#2A2D3E',
    colorBorderSecondary: '#2A2D3E',
    colorText: '#E8EAF0',
    colorTextSecondary: '#8B8FA8',
    colorTextTertiary: '#5C6078',
    colorTextLightSolid: '#0F1117',
    fontFamily:
      '"Plus Jakarta Sans", Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  return (
    <ConfigProvider
      theme={{
        token: {
          borderRadius: isDark ? 12 : 7,
          fontSize: 13,
          controlHeight: 34,
          controlHeightSM: 28,
          controlHeightLG: 38,
          margin: 12,
          marginMD: 16,
          padding: 12,
          paddingMD: 16,
          ...(isDark ? darkToken : lightToken),
        },
        components: {
          Layout: {
            headerPadding: '0 24px',
            headerHeight: 64,
          },
          Menu: {
            itemHeight: 34,
            itemBorderRadius: isDark ? 8 : 7,
            iconSize: 16,
          },
          Button: {
            controlHeight: 34,
            paddingInline: 14,
            ...(isDark ? { borderRadius: 8 } : {}),
          },
          Table: {
            cellPaddingBlock: 9,
            cellPaddingInline: 12,
            headerBorderRadius: 8,
          },
          Form: {
            itemMarginBottom: 14,
          },
          ...(isDark
            ? {
                Card: { borderRadiusLG: 12 },
                Tag: { borderRadiusSM: 6 },
              }
            : {}),
        },
        algorithm: isDark ? darkAlgorithm : defaultAlgorithm,
      }}
    >
      <App>
        <AntdNotificationBridge />
        {children}
      </App>
    </ConfigProvider>
  );
}
