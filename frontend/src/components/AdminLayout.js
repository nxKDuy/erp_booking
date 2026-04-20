import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Layout, Menu, Avatar, Dropdown, Badge, Typography, Space, Tooltip, Button, message, Tabs, List, Segmented } from 'antd';
import {
    DashboardOutlined,
    AppstoreOutlined,
    CalendarOutlined,
    GiftOutlined,
    FileTextOutlined,
    UserOutlined,
    LogoutOutlined,
    BellOutlined,
    MenuFoldOutlined,
    MenuUnfoldOutlined,
    DatabaseOutlined,
    PercentageOutlined,
    InboxOutlined,
    PushpinOutlined,
    ThunderboltOutlined,
    AuditOutlined,
} from '@ant-design/icons';

// Import Services
import { logout, getUser, USER_UPDATED_EVENT } from '../services/api';

// Import Pages
import Dashboard from './pages/Dashboard';
import ResourceManagement from './pages/ResourceManagement';
import BookingManagement from './pages/BookingManagement';
import ComboManagement from './pages/ComboManagement';
import SystemLogs from './pages/SystemLogs';
import UserSettings from './pages/UserSettings';
import ResourceTypeManagement from './pages/ResourceTypeManagement';
import ResourceTimeline from './pages/ResourceTimeline';
import BillManagement from './pages/BillManagement';
import DecoratorManagement from './pages/DecoratorManagement';
import MaterialManagement from './pages/MaterialManagement';
import AdminAccountManagement from './pages/AdminAccountManagement';
import StaffActivityManagement from './pages/StaffActivityManagement';
import TutorialGuide from './TutorialGuide';
import {
    clearReadPaymentNotifications,
    markAllPaymentNotificationsRead,
    PAYMENT_NOTIFICATION_UPDATED_EVENT,
    readPaymentNotifications,
    writePaymentNotifications,
} from '../utils/paymentNotifications';
import { BILL_NAV_EVENT, BOOKING_DETAIL_NAV_EVENT } from '../utils/bookingCrossModule';

import './AdminLayout.css';

const { Header, Sider, Content, Footer } = Layout;
const { Title, Text } = Typography;
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';
const ADMIN_PAGE_STORAGE_KEY = 'booking.admin.currentPage';
const ADMIN_HASH_PREFIX = '#/admin/';

const parsePageFromHash = () => {
    if (typeof window === 'undefined') return null;
    const rawHash = window.location.hash || '';
    if (!rawHash.startsWith(ADMIN_HASH_PREFIX)) return null;
    const parsed = rawHash.slice(ADMIN_HASH_PREFIX.length).trim();
    return parsed || null;
};

const toAdminHash = (page) => `${ADMIN_HASH_PREFIX}${page}`;

const resolveAvatarUrl = (avatar) => {
    if (!avatar) return undefined;
    if (/^https?:\/\//i.test(avatar)) return avatar;
    return `${API_BASE_URL}${avatar}`;
};

const formatNotificationTime = (value) => {
    if (!value) return 'Vừa xong';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('vi-VN');
};

/**
 * AdminLayout - Giao diện quản trị chính
 * Sidebar có thể thu gọn bằng nút hamburger menu
 */
const AdminLayout = () => {
    // Trạng thái thu gọn sidebar
    const [collapsed, setCollapsed] = useState(false);
    // Trang hiện tại đang hiển thị
    const [currentPage, setCurrentPage] = useState(() => {
        try {
            const fromHash = parsePageFromHash();
            if (fromHash) return fromHash;
            return localStorage.getItem(ADMIN_PAGE_STORAGE_KEY) || 'dashboard';
        } catch {
            return 'dashboard';
        }
    });
    const [currentUser, setCurrentUser] = useState(getUser());

    const isAdmin = currentUser?.roles?.includes('ROLE_ADMIN');
    const isStaff = currentUser?.roles?.includes('ROLE_STAFF');

    useEffect(() => {
        const syncUser = () => setCurrentUser(getUser());
        window.addEventListener(USER_UPDATED_EVENT, syncUser);
        window.addEventListener('storage', syncUser);
        return () => {
            window.removeEventListener(USER_UPDATED_EVENT, syncUser);
            window.removeEventListener('storage', syncUser);
        };
    }, []);

    // Tutorial hiển thị khi user chưa hoàn thành tutorial (lần đầu đăng nhập)
    const [showTutorial, setShowTutorial] = useState(
        currentUser && currentUser.tutorialCompleted === false
    );
    const [paymentNotifications, setPaymentNotifications] = useState([]);
    const [notificationOpen, setNotificationOpen] = useState(false);
    const [notificationFilter, setNotificationFilter] = useState('all');

    const loadPaymentNotifications = useCallback(() => {
        setPaymentNotifications(readPaymentNotifications());
    }, []);

    const unreadPaymentCount = useMemo(
        () => paymentNotifications.filter((item) => !item.read).length,
        [paymentNotifications]
    );

    const visibleNotifications = useMemo(() => {
        const sorted = [...paymentNotifications].sort((a, b) => {
            const pinnedA = a?.pinned ? 1 : 0;
            const pinnedB = b?.pinned ? 1 : 0;
            if (pinnedA !== pinnedB) return pinnedB - pinnedA;
            return new Date(b?.createdAt || 0).getTime() - new Date(a?.createdAt || 0).getTime();
        });

        if (notificationFilter === 'unread') {
            return sorted.filter((item) => !item.read);
        }
        if (notificationFilter === 'read') {
            return sorted.filter((item) => item.read);
        }
        return sorted;
    }, [notificationFilter, paymentNotifications]);

    const togglePinnedNotification = useCallback((id) => {
        const next = paymentNotifications.map((item) =>
            item.id === id ? { ...item, pinned: !item.pinned } : item
        );
        setPaymentNotifications(next);
        writePaymentNotifications(next);
    }, [paymentNotifications]);

    const adminMenuItems = [
        {
            key: 'dashboard',
            icon: <DashboardOutlined />,
            label: 'Tổng quan',
        },
        {
            key: 'bookings',
            icon: <CalendarOutlined />,
            label: 'Đặt lịch',
        },
        {
            key: 'bills',
            icon: <AuditOutlined />,
            label: 'Hóa đơn',
        },
        {
            key: 'resources',
            icon: <AppstoreOutlined />,
            label: 'Tài nguyên',
        },
        {
            key: 'resource-timeline',
            icon: <ThunderboltOutlined />,
            label: 'Lịch tài nguyên',
        },
        {
            key: 'resource-types',
            icon: <DatabaseOutlined />,
            label: 'Loại tài nguyên',
        },
        {
            key: 'combos',
            icon: <GiftOutlined />,
            label: 'Combo',
        },
        {
            key: 'decorators',
            icon: <PercentageOutlined />,
            label: 'Phụ phí',
        },
        {
            key: 'materials',
            icon: <InboxOutlined />,
            label: 'Vật tư',
        },
        {
            key: 'workforce',
            icon: <UserOutlined />,
            label: 'Nhân sự',
        },
        {
            key: 'logs',
            icon: <FileTextOutlined />,
            label: 'Nhật ký',
        },
    ];

    const userMenuItems = [
        {
            key: 'dashboard',
            icon: <DashboardOutlined />,
            label: 'Tổng quan',
        },
        {
            key: 'bookings',
            icon: <CalendarOutlined />,
            label: 'Đặt lịch',
        },
    ];

    /**
     * Staff: vận hành hàng ngày — không quản trị catalog (tài nguyên / combo / vật tư).
     * Xem thêm comment ở forbiddenForStaff bên dưới.
     */
    const staffMenuItems = [
        {
            key: 'dashboard',
            icon: <DashboardOutlined />,
            label: 'Tổng quan',
        },
        {
            key: 'bookings',
            icon: <CalendarOutlined />,
            label: 'Đặt lịch',
        },
        {
            key: 'bills',
            icon: <AuditOutlined />,
            label: 'Hóa đơn',
        },
        {
            key: 'resource-timeline',
            icon: <ThunderboltOutlined />,
            label: 'Lịch tài nguyên',
        },
    ];

    useEffect(() => {
        loadPaymentNotifications();
        const handleUpdated = () => loadPaymentNotifications();
        window.addEventListener(PAYMENT_NOTIFICATION_UPDATED_EVENT, handleUpdated);
        return () => window.removeEventListener(PAYMENT_NOTIFICATION_UPDATED_EVENT, handleUpdated);
    }, [loadPaymentNotifications]);

    const menuItems = isAdmin ? adminMenuItems : (isStaff ? staffMenuItems : userMenuItems);

    useEffect(() => {
        const allowedKeys = new Set(menuItems.map(item => item.key));
        if (currentPage !== 'settings' && !allowedKeys.has(currentPage)) {
            setCurrentPage('dashboard');
        }
    }, [currentPage, menuItems]);

    useEffect(() => {
        try {
            localStorage.setItem(ADMIN_PAGE_STORAGE_KEY, currentPage);
        } catch {
            // ignore storage errors
        }

        if (typeof window !== 'undefined') {
            const targetHash = toAdminHash(currentPage);
            if (window.location.hash !== targetHash) {
                window.location.hash = targetHash;
            }
        }
    }, [currentPage]);

    useEffect(() => {
        const handleHashChange = () => {
            const nextPage = parsePageFromHash();
            if (!nextPage) return;
            setCurrentPage((prev) => (prev === nextPage ? prev : nextPage));
        };

        window.addEventListener('hashchange', handleHashChange);
        return () => window.removeEventListener('hashchange', handleHashChange);
    }, []);

    useEffect(() => {
        const handleNavigateToBillPayment = () => {
            setCurrentPage('bills');
        };
        window.addEventListener(BILL_NAV_EVENT, handleNavigateToBillPayment);
        return () => window.removeEventListener(BILL_NAV_EVENT, handleNavigateToBillPayment);
    }, []);

    useEffect(() => {
        const handleNavigateToBookingDetail = () => {
            setCurrentPage('bookings');
        };
        window.addEventListener(BOOKING_DETAIL_NAV_EVENT, handleNavigateToBookingDetail);
        return () => window.removeEventListener(BOOKING_DETAIL_NAV_EVENT, handleNavigateToBookingDetail);
    }, []);

    const getCurrentPageTitle = useCallback(() => {
        if (currentPage === 'settings') {
            return 'Tài khoản cá nhân';
        }
        const item = menuItems.find(m => m.key === currentPage);
        return item ? item.label : 'Trang tổng quan';
    }, [currentPage, menuItems]);

    useEffect(() => {
        const title = getCurrentPageTitle();
        document.title = `${title} | Đặt lịch dịch vụ`;
    }, [getCurrentPageTitle]);

    // Xử lý menu người dùng
    const handleUserMenuClick = ({ key }) => {
        if (key === 'logout') {
            message.success('Đăng xuất thành công!');
            logout();
        } else if (key === 'account') {
            setCurrentPage('settings');
        }
    };

    const handleGoDashboard = useCallback(() => {
        setCurrentPage('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }, []);

    // Menu dropdown cho người dùng
    const profileMenuItems = [
        { key: 'account', icon: <UserOutlined />, label: 'Tài khoản cá nhân' },
        { type: 'divider' },
        { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true },
    ];

    // Render nội dung trang theo menu được chọn
    const renderContent = () => {
        /** Staff không được: cấu hình hệ thống + CRUD tài nguyên / combo / vật tư (chỉ Admin/Owner). */
        const forbiddenForStaff = [
            'resource-types',
            'decorators',
            'workforce',
            'logs',
            'resources',
            'combos',
            'materials',
        ];
        const forbiddenForUser = ['resources', 'resource-types', 'combos', 'decorators', 'materials', 'workforce', 'logs', 'bills'];

        const blockedForCurrentRole = isAdmin
            ? false
            : (isStaff ? forbiddenForStaff.includes(currentPage) : forbiddenForUser.includes(currentPage));

        if (blockedForCurrentRole) {
            return <Dashboard onNavigate={setCurrentPage} />;
        }

        switch (currentPage) {
            case 'dashboard':
                return <Dashboard onNavigate={setCurrentPage} />;
            case 'resources':
                return <ResourceManagement />;
            case 'resource-timeline':
                return <ResourceTimeline />;
            case 'bookings':
                return <BookingManagement />;
            case 'bills':
                return <BillManagement />;
            case 'combos':
                return <ComboManagement />;
            case 'decorators':
                return <DecoratorManagement />;
            case 'workforce':
                return (
                    <Tabs
                        defaultActiveKey="accounts"
                        items={[
                            {
                                key: 'accounts',
                                label: 'Tài khoản',
                                children: <AdminAccountManagement />,
                            },
                            {
                                key: 'staffActivity',
                                label: 'Hoạt động nhân viên',
                                children: <StaffActivityManagement />,
                            },
                        ]}
                    />
                );
            case 'logs':
                return <SystemLogs />;
            case 'settings':
                return <UserSettings />;
            case 'resource-types':
                return <ResourceTypeManagement />;
            case 'materials':
                return <MaterialManagement />;
            default:
                return <Dashboard onNavigate={setCurrentPage} />;
        }
    };

    return (
        <Layout className="admin-layout">
            {/* Tutorial cho lần đầu đăng nhập */}
            <TutorialGuide
                visible={showTutorial}
                onComplete={() => setShowTutorial(false)}
            />
            {/* Sidebar - Thanh điều hướng bên trái */}
            <Sider
                trigger={null}
                collapsible
                collapsed={collapsed}
                className="admin-sider"
                width={240}
                collapsedWidth={80}
            >
                {/* Logo và tên hệ thống */}
                <div className="logo" onClick={handleGoDashboard} role="button" tabIndex={0}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            handleGoDashboard();
                        }
                    }}
                >
                    <div className="logo-icon-box">DL</div>
                    {!collapsed && (
                        <div className="logo-text">
                            <Title level={5} className="logo-title">Đặt lịch dịch vụ</Title>
                            <Text className="logo-subtitle">Quản lý dịch vụ</Text>
                        </div>
                    )}
                </div>

                {/* Menu điều hướng */}
                <Menu
                    theme="dark"
                    mode="inline"
                    selectedKeys={[currentPage]}
                    onClick={({ key }) => setCurrentPage(key)}
                    items={menuItems}
                />

                {/* Thông tin nhóm*/}
                {!collapsed && (
                    <div className="version-info">
                        <Text className="version-text">Nhóm 3</Text>
                    </div>
                )}
            </Sider>

            {/* Phần nội dung chính */}
            <Layout className="site-layout">
                {/* Header - Thanh tiêu đề */}
                <Header className="admin-header">
                    <Space>
                        {/* Nút thu gọn/mở rộng sidebar */}
                        <Button
                            type="text"
                            icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                            onClick={() => setCollapsed(!collapsed)}
                            className="trigger-button"
                        />
                        {/* Tiêu đề trang */}
                        <Title level={4} className="header-title" onClick={handleGoDashboard} style={{ cursor: 'pointer' }}>
                            {getCurrentPageTitle()}
                        </Title>
                    </Space>

                    <Space size="middle">
                        {/* Thông báo */}
                        <Dropdown
                            trigger={['click']}
                            placement="bottomRight"
                            open={notificationOpen}
                            onOpenChange={(open) => {
                                setNotificationOpen(open);
                                if (open) {
                                    const next = markAllPaymentNotificationsRead();
                                    setPaymentNotifications(next);
                                    setNotificationFilter('all');
                                }
                            }}
                            popupRender={() => (
                                <div className="notification-dropdown">
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                                        <Text strong>Thông báo thanh toán</Text>
                                        <Space size={4}>
                                            <Button
                                                size="small"
                                                type="link"
                                                onClick={() => {
                                                    const next = markAllPaymentNotificationsRead();
                                                    setPaymentNotifications(next);
                                                }}
                                            >
                                                Đọc tất cả
                                            </Button>
                                            <Button
                                                size="small"
                                                type="link"
                                                danger
                                                onClick={() => {
                                                    const next = clearReadPaymentNotifications();
                                                    setPaymentNotifications(next);
                                                }}
                                            >
                                                Xóa đã đọc
                                            </Button>
                                        </Space>
                                    </div>
                                    <Segmented
                                        size="small"
                                        value={notificationFilter}
                                        onChange={setNotificationFilter}
                                        style={{ marginBottom: 8 }}
                                        options={[
                                            { label: `Tất cả (${paymentNotifications.length})`, value: 'all' },
                                            { label: `Chưa đọc (${unreadPaymentCount})`, value: 'unread' },
                                            { label: 'Đã đọc', value: 'read' },
                                        ]}
                                    />
                                    <List
                                        size="small"
                                        locale={{ emptyText: 'Chưa có thông báo mới' }}
                                        dataSource={visibleNotifications.slice(0, 12)}
                                        renderItem={(item) => (
                                            <List.Item key={item.id} className="notification-item">
                                                <div style={{ width: '100%' }}>
                                                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                                        <Space size={6}>
                                                            {item.pinned && <PushpinOutlined style={{ color: '#1677ff' }} />}
                                                            <Text strong={!item.read}>{item.title}</Text>
                                                        </Space>
                                                        <Space size={0}>
                                                            <Button
                                                                size="small"
                                                                type="link"
                                                                icon={<PushpinOutlined />}
                                                                onClick={() => togglePinnedNotification(item.id)}
                                                            >
                                                                {item.pinned ? 'Bỏ ghim' : 'Ghim'}
                                                            </Button>
                                                            <Button
                                                                size="small"
                                                                type="link"
                                                                onClick={() => {
                                                                    const next = paymentNotifications.map((n) => n.id === item.id ? { ...n, read: true } : n);
                                                                    setPaymentNotifications(next);
                                                                    writePaymentNotifications(next);
                                                                    setCurrentPage('bills');
                                                                    window.dispatchEvent(new CustomEvent(BILL_NAV_EVENT, {
                                                                        detail: {
                                                                            bookingId: item.bookingId,
                                                                            autoOpenPayment: false,
                                                                        }
                                                                    }));
                                                                    setNotificationOpen(false);
                                                                }}
                                                            >
                                                                Xem
                                                            </Button>
                                                        </Space>
                                                    </div>
                                                    <Text type="secondary" style={{ fontSize: 12 }}>{item.description}</Text>
                                                    <br />
                                                    <Text type="secondary" style={{ fontSize: 11 }}>{formatNotificationTime(item.createdAt)}</Text>
                                                </div>
                                            </List.Item>
                                        )}
                                    />
                                </div>
                            )}
                        >
                            <Tooltip title="Thông báo">
                                <Badge count={unreadPaymentCount} size="small" offset={[-2, 4]} className="badge-pulse">
                                    <Button type="text" icon={<BellOutlined />} className="header-icon-btn" />
                                </Badge>
                            </Tooltip>
                        </Dropdown>

                        {/* Dropdown người dùng */}
                        <Dropdown menu={{ items: profileMenuItems, onClick: handleUserMenuClick }} placement="bottomRight">
                            <Space className="user-dropdown">
                                <Avatar size="small" src={resolveAvatarUrl(currentUser?.avatar)} icon={<UserOutlined />} className="user-avatar" />
                                <Text className="user-name">{currentUser?.fullName || 'Người dùng'}</Text>
                            </Space>
                        </Dropdown>
                    </Space>
                </Header>

                {/* Nội dung chính */}
                <Content className="admin-content">
                    {renderContent()}
                </Content>

                {/* Footer */}
                <Footer className="admin-footer">
                    <Text type="secondary">
                        Hệ thống đặt lịch dịch vụ © 52300013 - 52300019 - 52100800
                    </Text>
                </Footer>
            </Layout>
        </Layout>
    );
};

export default AdminLayout;
