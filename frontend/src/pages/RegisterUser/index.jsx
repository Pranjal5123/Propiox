import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { App, Button, Card, Form, Typography } from 'antd';
import { PageHeader } from '@ant-design/pro-layout';
import { UserAddOutlined, ArrowLeftOutlined } from '@ant-design/icons';

import useLanguage from '@/locale/useLanguage';
import { selectCurrentAdmin } from '@/redux/auth/selectors';
import { request } from '@/request';
import RegisterUserForm from '@/forms/RegisterUserForm';

const { Paragraph } = Typography;

const MANAGER_ROLES = ['admin', 'owner'];

export default function RegisterUser() {
  const translate = useLanguage();
  const { notification } = App.useApp();
  const currentAdmin = useSelector(selectCurrentAdmin);
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);

  if (!MANAGER_ROLES.includes(currentAdmin?.role)) {
    return <Navigate to="/" replace />;
  }

  const normalizePhone = (value) => {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) {
      digits = digits.slice(2);
    }
    return digits;
  };

  const onFinish = async (values) => {
    setSubmitting(true);
    const response = await request.create({
      entity: 'admin',
      jsonData: {
        name: values.name.trim(),
        surname: values.surname.trim(),
        email: values.email.trim(),
        phone: normalizePhone(values.phone),
        password: values.password,
        role: values.role,
        enabled: true,
        email_verified: true,
      },
      notifyOnSuccess: false,
      notifyOnFailed: false,
    });
    setSubmitting(false);

    if (!response?.success) {
      notification.error({
        message: translate('request_failed'),
        description: response?.message || 'Could not register user.',
      });
      return;
    }

    notification.success({
      message: translate('request_success'),
      description: response.message || 'User registered successfully.',
    });
    form.resetFields();
    form.setFieldsValue({ role: 'employee' });
  };

  return (
    <div className="crm-register-user-page">
      <PageHeader
        onBack={() => window.history.back()}
        backIcon={<ArrowLeftOutlined />}
        title="Register User"
        ghost={false}
        style={{ padding: '20px 0' }}
      />

      <Card className="crm-register-user-card" style={{ maxWidth: 560 }}>
        <Paragraph type="secondary" style={{ marginBottom: 24 }}>
          Create a CRM account with the <strong>Admin</strong> or <strong>Salesperson</strong> role.
          The mobile number is used for OTP login.
        </Paragraph>

        <Form
          form={form}
          layout="vertical"
          name="register_user"
          onFinish={onFinish}
          initialValues={{ role: 'employee' }}
        >
          <RegisterUserForm />
          <Form.Item style={{ marginBottom: 0 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={submitting}
              icon={<UserAddOutlined />}
            >
              Register User
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
