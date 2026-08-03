import { Form, Input, Select } from 'antd';
import { UserOutlined, MailOutlined, LockOutlined, MobileOutlined } from '@ant-design/icons';

import useLanguage from '@/locale/useLanguage';

const ROLE_OPTIONS = [
  { value: 'employee', label: 'Salesperson' },
  { value: 'admin', label: 'Admin' },
];

export default function RegisterUserForm() {
  const translate = useLanguage();

  return (
    <>
      <Form.Item
        label={translate('first name')}
        name="name"
        rules={[{ required: true, message: translate('First name is required') }]}
      >
        <Input prefix={<UserOutlined />} size="large" autoComplete="off" />
      </Form.Item>

      <Form.Item
        label={translate('last name')}
        name="surname"
        rules={[{ required: true, message: translate('Last name is required') }]}
      >
        <Input prefix={<UserOutlined />} size="large" autoComplete="off" />
      </Form.Item>

      <Form.Item
        label={translate('email')}
        name="email"
        rules={[
          { required: true, message: translate('Email is required') },
          { type: 'email', message: translate('Enter a valid email') },
        ]}
      >
        <Input prefix={<MailOutlined />} type="email" size="large" autoComplete="off" />
      </Form.Item>

      <Form.Item
        label={translate('Mobile number')}
        name="phone"
        rules={[
          { required: true, message: translate('Mobile number is required') },
          {
            validator: (_, value) => {
              const digits = String(value || '').replace(/\D/g, '');
              const ten =
                digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
              if (ten.length === 10 && /^[6-9]\d{9}$/.test(ten)) {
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
          prefix={<MobileOutlined />}
          placeholder="9876543210"
          size="large"
          maxLength={15}
          inputMode="numeric"
        />
      </Form.Item>

      <Form.Item
        label={translate('password')}
        name="password"
        rules={[
          { required: true, message: translate('Password is required') },
          { min: 6, message: translate('At least 6 characters') },
        ]}
      >
        <Input.Password prefix={<LockOutlined />} size="large" autoComplete="new-password" />
      </Form.Item>

      <Form.Item
        label={translate('Role')}
        name="role"
        rules={[{ required: true, message: translate('Select a role') }]}
        initialValue="employee"
      >
        <Select size="large" options={ROLE_OPTIONS} />
      </Form.Item>
    </>
  );
}
