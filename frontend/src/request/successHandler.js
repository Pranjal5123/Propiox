import codeMessage from './codeMessage';
import { appNotification } from './notificationApi';

const successHandler = (response, options = { notifyOnSuccess: false, notifyOnFailed: true }) => {
  const { data } = response;
  if (data && data.success === true) {
    const message = response.data && data.message;
    const successText = message || codeMessage[response.status];

    if (options.notifyOnSuccess) {
      appNotification.success({
        duration: 2,
        maxCount: 2,
        message: `Request success`,
        description: successText,
      });
    }
  } else if (data?.duplicate) {
    // Caller shows merge / skip UI — no error toast
  } else {
    const message = response.data && data.message;
    const errorText = message || codeMessage[response.status];
    const { status } = response;
    if (options.notifyOnFailed) {
      appNotification.error({
        duration: 4,
        maxCount: 2,
        message: `Request error ${status}`,
        description: errorText,
      });
    }
  }
};

export default successHandler;
