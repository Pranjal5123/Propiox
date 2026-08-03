import { useEffect, useState } from 'react';
import { Dropdown, InputNumber, Button } from 'antd';
import { DownOutlined } from '@ant-design/icons';

export const MAX_LEAD_PAGE_SIZE = 500;

export default function LeadPageSizeControl({
  value,
  onChange,
  presets = [10, 25, 50, 100],
  max = MAX_LEAD_PAGE_SIZE,
}) {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const commit = (raw) => {
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setDraft(value);
      return;
    }
    const safe = Math.min(max, Math.max(1, parsed));
    setDraft(safe);
    if (safe !== value) {
      onChange(safe);
    }
  };

  const menuItems = presets.map((size) => ({
    key: String(size),
    label: `${size} per page`,
    onClick: () => commit(size),
  }));

  return (
    <div className="crm-list-toolbar__page-size-wrap">
      <InputNumber
        className="crm-list-toolbar__page-size-input"
        min={1}
        max={max}
        value={draft}
        controls={false}
        aria-label="Leads per page"
        onChange={(next) => {
          if (next === null || next === undefined) return;
          setDraft(next);
        }}
        onBlur={() => commit(draft)}
        onPressEnter={() => commit(draft)}
      />
      <span className="crm-list-toolbar__page-size-label">/ page</span>
      <Dropdown menu={{ items: menuItems }} trigger={['click']}>
        <Button
          type="default"
          className="crm-list-toolbar__page-size-preset"
          icon={<DownOutlined />}
          aria-label="Page size presets"
        />
      </Dropdown>
    </div>
  );
}
