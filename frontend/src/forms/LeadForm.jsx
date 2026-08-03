import { Form, Input, Select } from 'antd';

import useLanguage from '@/locale/useLanguage';

export default function LeadForm() {
  const translate = useLanguage();
  return (
    <>
      <Form.Item
        label={translate('first name')}
        name="firstName"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input />
      </Form.Item>

      <Form.Item
        label={translate('last name')}
        name="lastName"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input />
      </Form.Item>

      <Form.Item
        label={translate('email')}
        name="email"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input />
      </Form.Item>

      <Form.Item
        label={translate('phone')}
        name="phone"
        rules={[
          {
            required: true,
          },
        ]}
      >
        <Input addonBefore="+91" inputMode="numeric" maxLength={10} placeholder="98765 43210" />
      </Form.Item>

      <Form.Item label={translate('address')} name="address">
        <Input />
      </Form.Item>

      <Form.Item
        label="Pipeline Stage"
        name="pipeline_stage"
        initialValue="New Lead"
      >
        <Select
          options={[
            { value: 'New Lead', label: 'New Lead' },
            { value: 'Contacted', label: 'Contacted' },
            { value: 'Qualified', label: 'Qualified' },
            { value: 'Site Visit', label: 'Site Visit' },
            { value: 'Negotiation', label: 'Negotiation' },
            { value: 'Booked', label: 'Booked' },
            { value: 'Closed', label: 'Closed' },
          ]}
        />
      </Form.Item>

      <Form.Item label={translate('notes')} name="notes">
        <Input />
      </Form.Item>

      <Form.Item label={translate('source')} name="source">
        <Input placeholder="ex: linkedin, website, ads..." />
      </Form.Item>
    </>
  );
}
