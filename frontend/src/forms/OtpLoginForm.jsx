import React, { useEffect, useState } from 'react';
import { Form, Input, Button, Typography, Space, Alert, message } from 'antd';
import { MobileOutlined, SafetyOutlined } from '@ant-design/icons';

import useLanguage from '@/locale/useLanguage';
import * as authService from '@/auth';

const { Text } = Typography;

function normalizeTenDigit(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
}

export default function OtpLoginForm({ form, onSendOtpLoadingChange, loginOnly = false }) {
  const translate = useLanguage();
  const [sending, setSending] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [registered, setRegistered] = useState(null);
  const [resendIn, setResendIn] = useState(0);
  const [otpConfig, setOtpConfig] = useState(null);

  const phoneVal = Form.useWatch('phone', form);

  useEffect(() => {
    onSendOtpLoadingChange?.(sending);
  }, [sending, onSendOtpLoadingChange]);

  useEffect(() => {
    authService.getOtpConfig().then((data) => {
      if (data?.success) setOtpConfig(data);
    });
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = window.setInterval(() => {
      setResendIn((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendIn]);

  useEffect(() => {
    const ten = normalizeTenDigit(phoneVal);
    if (ten.length !== 10) {
      setRegistered(null);
      setOtpSent(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const data = await authService.lookupOtpPhone(ten);
      if (!cancelled && data?.success) {
        setRegistered(data.registered);
        if (loginOnly && !data.registered) {
          setOtpSent(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [phoneVal, loginOnly]);

  const handleSendOtp = async () => {
    try {
      await form.validateFields(['phone']);
      if (loginOnly && registered === false) {
        message.error(
          translate('This mobile number is not registered. Please contact your administrator.')
        );
        return;
      }
      const phone = form.getFieldValue('phone');
      setSending(true);
      const data = await authService.sendOtp({ phone });
      setSending(false);

      if (data?.success) {
        setOtpSent(true);
        setResendIn(otpConfig?.resendCooldownSec || 60);
        message.success(data.message || 'OTP sent to your mobile number');
        return;
      }

      if (data?.retryAfterSec) {
        setResendIn(data.retryAfterSec);
      }
      if (data?.message) {
        message.error(data.message);
      }
    } catch (e) {
      setSending(false);
      if (e?.errorFields) return;
    }
  };

  const tenDigit = normalizeTenDigit(phoneVal);
  const phoneLooksComplete = tenDigit.length === 10;
  const waitForLookup = phoneLooksComplete && registered === null;
  const isUnregistered = loginOnly && registered === false;
  const resendDisabled = sending || resendIn > 0 || isUnregistered || waitForLookup;

  return (
    <div>
      <Form.Item
        label={translate('Mobile number')}
        name="phone"
        rules={[
          { required: true, message: translate('Please enter your mobile number') },
          {
            validator: (_, v) => {
              const t = normalizeTenDigit(v);
              if (t.length === 10 && /^[6-9]\d{9}$/.test(t)) {
                return Promise.resolve();
              }
              return Promise.reject(
                new Error(translate('Enter a valid 10-digit Indian mobile number'))
              );
            },
          },
        ]}
      >
        <Input
          prefix={<MobileOutlined className="site-form-item-icon" />}
          placeholder="9876543210"
          size="large"
          maxLength={15}
          inputMode="numeric"
        />
      </Form.Item>

      {isUnregistered && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={translate('Mobile number not registered')}
          description={translate(
            'This number is not linked to an account. Registration is not available on this page — contact your administrator.'
          )}
        />
      )}

      <Space wrap style={{ width: '100%', marginBottom: 16 }}>
        <Button
          size="large"
          onClick={handleSendOtp}
          loading={sending}
          disabled={resendDisabled}
          type="default"
        >
          {otpSent ? translate('Resend OTP') : translate('Send OTP')}
        </Button>
        {resendIn > 0 && (
          <Text type="secondary">
            {translate('Resend in')} {resendIn}s
          </Text>
        )}
        {registered === true && !otpSent && (
          <Text type="secondary">{translate('We will send a code to your registered mobile.')}</Text>
        )}
        {otpSent && !resendIn && otpConfig?.otpExpiresMinutes && (
          <Text type="secondary">
            {translate('OTP expires in')} {otpConfig.otpExpiresMinutes} {translate('minutes')}
          </Text>
        )}
      </Space>

      <Form.Item
        label={translate('OTP')}
        name="otp"
        rules={[
          { required: true, message: translate('Enter the OTP') },
          { len: 6, message: translate('Enter the 6-digit OTP') },
        ]}
      >
        <Input
          prefix={<SafetyOutlined className="site-form-item-icon" />}
          placeholder="6-digit OTP"
          size="large"
          maxLength={6}
          inputMode="numeric"
          disabled={isUnregistered}
        />
      </Form.Item>

      {waitForLookup && (
        <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
          {translate('Checking registration…')}
        </Text>
      )}
    </div>
  );
}
