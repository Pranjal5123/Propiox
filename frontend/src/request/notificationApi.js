import { notification as staticNotification } from 'antd';

/** Set from `<App>` via `App.useApp().notification` so toasts respect ConfigProvider theme. */
let instance = null;

export function registerAntdNotification(notificationFromApp) {
  instance = notificationFromApp ?? null;
}

const defaults = { duration: 4, maxCount: 2 };

export const appNotification = {
  success(config) {
    if (instance) instance.success({ ...defaults, ...config });
    else staticNotification.success({ ...defaults, ...config });
  },
  error(config) {
    if (instance) instance.error({ ...defaults, ...config });
    else staticNotification.error({ ...defaults, ...config });
  },
  warning(config) {
    if (instance) instance.warning({ ...defaults, ...config });
    else staticNotification.warning({ ...defaults, ...config });
  },
  info(config) {
    if (instance) instance.info({ ...defaults, ...config });
    else staticNotification.info({ ...defaults, ...config });
  },
};
