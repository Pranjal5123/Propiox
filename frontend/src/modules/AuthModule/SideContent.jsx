import { Layout, Typography } from 'antd';

import BrandLogo from '@/components/BrandLogo/BrandLogo';
import { useSelector } from 'react-redux';
import { selectTheme } from '@/redux/theme/selectors';

const { Content } = Layout;
const { Title, Text } = Typography;

export default function SideContent() {
  const currentTheme = useSelector(selectTheme);

  return (
    <Content
      style={{
        padding: '120px 30px 40px',
        width: '100%',
        maxWidth: '480px',
        margin: '0 auto',
      }}
      className="sideContent"
    >
      <div style={{ width: '100%' }}>
        <div className="sideContent-brand" style={{ margin: '0 0 32px' }}>
          <BrandLogo themeMode={currentTheme} />
        </div>

        <div className="sideContent-copy">
          <Title level={1} style={{ fontSize: 28, marginBottom: 12, letterSpacing: '-0.02em' }}>
            Real estate operations, simplified
          </Title>
          <Text style={{ fontSize: 15, lineHeight: 1.6 }}>
            Manage clients, listings, quotes, and payments in one place — built with React and Ant Design.
          </Text>
        </div>

        <div className="space20"></div>
      </div>
    </Content>
  );
}
