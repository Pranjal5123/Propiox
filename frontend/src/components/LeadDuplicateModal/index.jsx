import { useEffect, useState } from 'react';
import { Alert, Modal, Radio, Space, Tag, Typography } from 'antd';
import { WarningOutlined } from '@ant-design/icons';

const { Text } = Typography;

function matchLabel(reasons = []) {
  if (reasons.includes('email') && reasons.includes('phone')) return 'Email & phone match';
  if (reasons.includes('email')) return 'Email match';
  if (reasons.includes('phone')) return 'Phone match';
  return 'Possible match';
}

export default function LeadDuplicateModal({
  open,
  matches = [],
  hiddenDuplicate = false,
  loading = false,
  onSkip,
  onMerge,
}) {
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    if (matches.length) {
      setSelectedId(matches[0].id);
    } else {
      setSelectedId(null);
    }
  }, [matches, open]);

  return (
    <Modal
      title={
        <Space>
          <WarningOutlined style={{ color: '#faad14' }} />
          <span>Possible duplicate lead</span>
        </Space>
      }
      open={open}
      onCancel={onSkip}
      okText="Merge into selected"
      cancelText="Skip"
      onOk={() => selectedId && onMerge(selectedId)}
      okButtonProps={{ disabled: !selectedId || hiddenDuplicate, loading }}
      cancelButtonProps={{ disabled: loading }}
      width={560}
      destroyOnClose
    >
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message="A lead with this email or phone already exists"
        description={
          hiddenDuplicate
            ? 'This lead belongs to another user. Contact your manager if you need to merge records.'
            : 'Merge to update the existing lead with the new details, or skip to avoid creating a duplicate.'
        }
      />

      {!hiddenDuplicate && matches.length > 0 && (
        <Radio.Group
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          style={{ width: '100%' }}
        >
          <Space direction="vertical" style={{ width: '100%' }}>
            {matches.map((lead) => (
              <Radio key={lead.id} value={lead.id} style={{ alignItems: 'flex-start', width: '100%' }}>
                <div>
                  <Text strong>
                    {lead.firstName} {lead.lastName}
                  </Text>
                  <div>
                    <Text type="secondary">{lead.email}</Text>
                    {lead.phone ? <Text type="secondary"> · {lead.phone}</Text> : null}
                  </div>
                  <Space size={4} style={{ marginTop: 4 }}>
                    <Tag>{lead.pipeline_stage || 'New Lead'}</Tag>
                    <Tag color="orange">{matchLabel(lead.matchReasons)}</Tag>
                  </Space>
                </div>
              </Radio>
            ))}
          </Space>
        </Radio.Group>
      )}
    </Modal>
  );
}
