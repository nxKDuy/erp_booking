import React, { useState } from 'react';
import { 
  Layout, 
  Menu, 
  theme, 
  Typography 
} from 'antd';
import {
  DashboardOutlined,
  BuildOutlined,
  CalendarOutlined,
  AppstoreOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';

// Import component mình vừa tạo ở bước trước
import ResourceManagement from './pages/ResourceManagement';

const { Header, Content, Footer, Sider } = Layout;
const { Title } = Typography;

const App: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  return (
    <Router>
      <Layout style={{ minHeight: '100vh' }}>
        {/* Sidebar bên trái */}
        <Sider collapsible collapsed={collapsed} onCollapse={(value) => setCollapsed(value)}>
          <div style={{ height: 32, margin: 16, background: 'rgba(255, 255, 255, 0.2)', color: 'white', textAlign: 'center', lineHeight: '32px', fontWeight: 'bold' }}>
            BOOKING ENGINE
          </div>
          <Menu theme="dark" defaultSelectedKeys={['2']} mode="inline">
            <Menu.Item key="1" icon={<DashboardOutlined />}>
              <Link to="/">Dashboard</Link>
            </Menu.Item>
            <Menu.Item key="2" icon={<BuildOutlined />}>
              <Link to="/resources">Quản lý Tài nguyên</Link>
            </Menu.Item>
            <Menu.Item key="3" icon={<AppstoreOutlined />}>
              <Link to="/resource-types">Loại tài nguyên</Link>
            </Menu.Item>
            <Menu.Item key="4" icon={<CalendarOutlined />}>
              <Link to="/bookings">Lịch đặt chỗ</Link>
            </Menu.Item>
            <Menu.Item key="5" icon={<SettingOutlined />}>
              <Link to="/settings">Cài đặt</Link>
            </Menu.Item>
          </Menu>
        </Sider>

        <Layout>
          <Header style={{ padding: 0, background: colorBgContainer, paddingLeft: '24px' }}>
            <Title level={4} style={{ lineHeight: '64px', margin: 0 }}>Hệ thống Quản lý Đặt lịch Dịch vụ Động</Title>
          </Header>

          <Content style={{ margin: '16px' }}>
            <div
              style={{
                padding: 24,
                minHeight: 360,
                background: colorBgContainer,
                borderRadius: borderRadiusLG,
              }}
            >
              {/* PHẦN ĐIỀU HƯỚNG TRANG */}
              <Routes>
                <Route path="/" element={<div><h1>Chào mừng bạn đến với Admin Dashboard</h1><p>Vui lòng chọn mục Quản lý Tài nguyên để xem tính năng Metadata-driven.</p></div>} />
                
                {/* Trang mình đã code */}
                <Route path="/resources" element={<ResourceManagement />} />
                
                {/* Các trang khác (Placeholder) */}
                <Route path="/resource-types" element={<div>Trang Quản lý Loại tài nguyên (Đang phát triển...)</div>} />
                <Route path="/bookings" element={<div>Trang Lịch đặt chỗ (Đang phát triển...)</div>} />
              </Routes>
            </div>
          </Content>

          <Footer style={{ textAlign: 'center' }}>
            Generic Booking Engine ©{new Date().getFullYear()} Created by Your Name
          </Footer>
        </Layout>
      </Layout>
    </Router>
  );
};

export default App;