import { useLayoutEffect } from 'react';
import { App } from 'antd';

import { registerAntdNotification } from '@/request/notificationApi';

/**
 * Registers App.useApp().notification for axios handlers (avoids static notification + theme warning).
 */
export default function AntdNotificationBridge() {
  const { notification } = App.useApp();

  useLayoutEffect(() => {
    registerAntdNotification(notification);
    return () => registerAntdNotification(null);
  }, [notification]);

  return null;
}
