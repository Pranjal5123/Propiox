import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import useLanguage from '@/locale/useLanguage';
import { Form, Button, Alert } from 'antd';
import { verifyOtpLogin } from '@/redux/auth/actions';
import * as authService from '@/auth';
import { selectAuth } from '@/redux/auth/selectors';
import OtpLoginForm from '@/forms/OtpLoginForm';
import Loading from '@/components/Loading';
import AuthModule from '@/modules/AuthModule';

const LoginPage = () => {
  const translate = useLanguage();
  const { isLoading, isSuccess } = useSelector(selectAuth);
  const navigate = useNavigate();
  const [otpForm] = Form.useForm();
  const [sendOtpLoading, setSendOtpLoading] = useState(false);
  const [otpConfig, setOtpConfig] = useState(null);
  const formBusy = isLoading || sendOtpLoading;

  const dispatch = useDispatch();

  useEffect(() => {
    authService.getOtpConfig().then((data) => {
      if (data?.success) setOtpConfig(data);
    });
  }, []);

  const onOtpFinish = (values) => {
    dispatch(
      verifyOtpLogin({
        phone: values.phone,
        otp: values.otp,
      })
    );
  };

  useEffect(() => {
    if (isSuccess) navigate('/');
  }, [isSuccess, navigate]);

  const authContent = (
    <Loading isLoading={formBusy}>
      {!otpConfig?.smsConfigured && (
        <Alert
          type="warning"
          showIcon
          message={translate('SMS not configured')}
          description={translate(
            'Add FAST2SMS_API_KEY to backend/.env to send OTP to mobile numbers.'
          )}
          style={{ marginBottom: 16 }}
        />
      )}
      <Form
        layout="vertical"
        name="otp_login"
        className="login-form"
        form={otpForm}
        onFinish={onOtpFinish}
      >
        <OtpLoginForm form={otpForm} loginOnly onSendOtpLoadingChange={setSendOtpLoading} />
        <Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            className="login-form-button"
            loading={isLoading}
            disabled={sendOtpLoading}
            size="large"
            block
          >
            {translate('Log in with OTP')}
          </Button>
        </Form.Item>
      </Form>
    </Loading>
  );

  return <AuthModule authContent={authContent} AUTH_TITLE="Sign in" />;
};

export default LoginPage;
