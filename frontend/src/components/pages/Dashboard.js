import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Row, Col, Card, Statistic, Table, Tag, Progress, Typography, Spin } from 'antd';
import {
    AppstoreOutlined,
    ShoppingCartOutlined,
    DollarOutlined,
    RiseOutlined,
    CheckCircleOutlined,
    SyncOutlined,
    ExclamationCircleOutlined,
    CrownOutlined,
    UserOutlined,
} from '@ant-design/icons';
import { resourceAPI, bookingAPI, getUser } from '../../services/api';
import dayjs from 'dayjs';
import './Dashboard.css';

const { Text } = Typography;

/**
 * Dashboard - Trang tổng quan
 * Hiển thị thống kê tổng hợp và hoạt động gần đây
 */
const Dashboard = () => {
    // Trạng thái dữ liệu
    const [loading, setLoading] = useState(true);
    const [resources, setResources] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [stats, setStats] = useState({
        totalResources: 0,
        totalBookings: 0,
        revenue: 0,
        growthRate: 0,
    });
    const currentUser = getUser();
    const isAdmin = currentUser?.roles?.includes('ROLE_ADMIN');

    // Hàm tải dữ liệu từ API
    const loadData = useCallback(async () => {
        const resolveBookingDate = (booking) => {
            const raw = booking?.createdAt || booking?.startTime || booking?.endTime;
            if (!raw) return null;
            const parsed = dayjs(raw);
            return parsed.isValid() ? parsed : null;
        };

        const calculateWeeklyGrowth = (bookingData) => {
            const now = dayjs();
            const currentWeekStart = now.startOf('week');
            const previousWeekStart = currentWeekStart.subtract(1, 'week');
            const previousWeekEnd = currentWeekStart.subtract(1, 'millisecond');

            const currentWeekCount = (bookingData || []).filter((b) => {
                const d = resolveBookingDate(b);
                return d && !d.isBefore(currentWeekStart) && !d.isAfter(now);
            }).length;

            const previousWeekCount = (bookingData || []).filter((b) => {
                const d = resolveBookingDate(b);
                return d && !d.isBefore(previousWeekStart) && !d.isAfter(previousWeekEnd);
            }).length;

            if (previousWeekCount === 0) {
                return currentWeekCount > 0 ? 100 : 0;
            }

            return Number((((currentWeekCount - previousWeekCount) / previousWeekCount) * 100).toFixed(1));
        };

        setLoading(true);
        try {
            const [resourceData, bookingData] = await Promise.all([
                resourceAPI.getAll(),
                bookingAPI.getAll(),
            ]);

            setResources(resourceData);
            setBookings(bookingData);

            // Tính toán thống kê (dữ liệu đã được backend scope theo owner)
            const totalRevenue = bookingData.reduce((sum, b) => sum + (b.totalPrice || 0), 0);
            const growthRate = calculateWeeklyGrowth(bookingData);
            setStats({
                totalResources: resourceData.length,
                totalBookings: bookingData.length,
                revenue: totalRevenue,
                growthRate,
            });
        } catch (error) {
            console.error('Lỗi tải dữ liệu:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    // Tải dữ liệu khi component mount
    useEffect(() => {
        loadData();
    }, [loadData]);

    const bookingsWithResource = useMemo(() => {
        const resourceMap = new Map((resources || []).map((r) => [r.id, r]));
        return (bookings || []).map((b) => ({
            ...b,
            resource: b.resource || resourceMap.get(b.resourceId) || null,
        }));
    }, [bookings, resources]);

    const statusSummary = useMemo(() => {
        const statusOrder = [
            { key: 'CONFIRMED', label: 'Đã xác nhận', color: '#52c41a' },
            { key: 'PENDING', label: 'Chờ xử lý', color: '#faad14' },
            { key: 'COMPLETED', label: 'Hoàn thành', color: '#1890ff' },
            { key: 'CANCELLED', label: 'Đã hủy', color: '#ff4d4f' },
        ];
        const total = bookingsWithResource.length;

        return statusOrder.map((item) => {
            const count = bookingsWithResource.filter((b) => b.status === item.key).length;
            const percent = total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0;
            return { ...item, count, percent };
        });
    }, [bookingsWithResource]);

    const statusPieGradient = useMemo(() => {
        if (!statusSummary.some((s) => s.percent > 0)) {
            return 'conic-gradient(#f0f0f0 0 100%)';
        }

        let cursor = 0;
        const segments = statusSummary
            .filter((s) => s.percent > 0)
            .map((s) => {
                const start = cursor;
                cursor += s.percent;
                return `${s.color} ${start}% ${cursor}%`;
            });

        return `conic-gradient(${segments.join(', ')})`;
    }, [statusSummary]);

    const revenueByResourceTop5 = useMemo(() => {
        const revenueMap = {};
        bookingsWithResource.forEach((b) => {
            if (b.status === 'CANCELLED') return;
            const resourceName = b.resource?.name || 'Không xác định';
            revenueMap[resourceName] = (revenueMap[resourceName] || 0) + Number(b.totalPrice || 0);
        });

        const entries = Object.entries(revenueMap)
            .map(([name, revenue]) => ({ name, revenue }))
            .sort((a, b) => b.revenue - a.revenue)
            .slice(0, 5);

        const maxRevenue = entries.reduce((max, item) => Math.max(max, item.revenue), 0);

        return entries.map((item) => ({
            ...item,
            percent: maxRevenue > 0 ? Math.round((item.revenue / maxRevenue) * 100) : 0,
        }));
    }, [bookingsWithResource]);

    // Cấu hình cột cho bảng đặt lịch gần đây
    const columns = [
        {
            title: 'Mã đơn',
            dataIndex: 'id',
            key: 'id',
            render: (id) => <Text strong style={{ color: '#667eea' }}>#{id}</Text>,
        },
        {
            title: 'Khách hàng',
            dataIndex: 'customerName',
            key: 'customerName',
        },
        {
            title: 'Tài nguyên',
            dataIndex: 'resource',
            key: 'resource',
            render: (resource) => resource?.name || 'Không xác định',
        },
        {
            title: 'Chiến lược giá',
            key: 'strategy',
            render: (_, record) => {
                const strategy = record.resource?.pricingStrategy || 'HOURLY';
                return (
                    <Tag color={strategy === 'HOURLY' ? 'blue' : 'purple'}>
                        {strategy === 'HOURLY' ? 'Theo giờ' : 'Theo ngày'}
                    </Tag>
                );
            },
        },
        {
            title: 'Thành tiền',
            dataIndex: 'totalPrice',
            key: 'totalPrice',
            render: (price) => (
                <Text strong style={{ color: '#52c41a' }}>
                    {(price || 0).toLocaleString('vi-VN')}đ
                </Text>
            ),
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            render: (status) => {
                const config = {
                    CONFIRMED: { color: 'success', icon: <CheckCircleOutlined />, text: 'Đã xác nhận' },
                    PENDING: { color: 'warning', icon: <SyncOutlined spin />, text: 'Chờ xử lý' },
                    COMPLETED: { color: 'default', icon: <CheckCircleOutlined />, text: 'Hoàn thành' },
                    CANCELLED: { color: 'error', icon: <ExclamationCircleOutlined />, text: 'Đã hủy' },
                };
                const statusConfig = config[status] || config.PENDING;
                return <Tag color={statusConfig.color} icon={statusConfig.icon}>{statusConfig.text}</Tag>;
            },
        },
    ];

    if (loading) {
        return (
            <div className="loading-container">
                <Spin size="large" tip="Đang tải dữ liệu...">
                    <div style={{ minHeight: 120, minWidth: 120 }} />
                </Spin>
            </div>
        );
    }

    return (
        <div className="dashboard-container">
            <div className={`dashboard-hero ${isAdmin ? 'hero-admin' : 'hero-user'}`}>
                <div className="hero-content">
                    <div className="hero-badge">
                        {isAdmin ? <CrownOutlined /> : <UserOutlined />}
                        <span>{isAdmin ? 'Không gian quản trị' : 'Không gian người dùng'}</span>
                    </div>
                    <h2>
                        Xin chào, {currentUser?.fullName || 'bạn'} 👋
                    </h2>
                    <p>
                        {isAdmin
                            ? 'Theo dõi vận hành hệ thống, tối ưu lịch đặt và doanh thu theo thời gian thực.'
                            : 'Theo dõi lịch hẹn cá nhân, trạng thái booking và các ưu đãi phù hợp với bạn.'}
                    </p>
                </div>
                <div className="hero-orb hero-orb-1" />
                <div className="hero-orb hero-orb-2" />
            </div>

            {/* Thẻ thống kê */}
            <Row gutter={[24, 24]} className="stats-row">
                <Col xs={24} sm={12} lg={6}>
                    <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.02s' }}>
                        <Statistic
                            title="Tổng tài nguyên"
                            value={stats.totalResources}
                            prefix={<AppstoreOutlined />}
                            styles={{ content: { color: '#667eea' } }}
                        />
                        <Progress
                            percent={Math.min(stats.totalResources * 10, 100)}
                            showInfo={false}
                            strokeColor="#667eea"
                        />
                        <Text type="secondary">Sẵn sàng phục vụ đặt lịch</Text>
                    </Card>
                </Col>
                <Col xs={24} sm={12} lg={6}>
                    <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.08s' }}>
                        <Statistic
                            title="Đơn đặt lịch"
                            value={stats.totalBookings}
                            prefix={<ShoppingCartOutlined />}
                            styles={{ content: { color: '#52c41a' } }}
                        />
                        <Progress
                            percent={Math.min(stats.totalBookings * 5, 100)}
                            showInfo={false}
                            strokeColor="#52c41a"
                        />
                        <Text type="secondary">
                            {bookings.filter(b => b.status === 'CONFIRMED').length} đơn đã xác nhận
                        </Text>
                    </Card>
                </Col>
                <Col xs={24} sm={12} lg={6}>
                    <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.14s' }}>
                        <Statistic
                            title="Tổng doanh thu"
                            value={stats.revenue}
                            prefix={<DollarOutlined />}
                            suffix="đ"
                            formatter={(value) => value.toLocaleString('vi-VN')}
                            styles={{ content: { color: '#fa8c16' } }}
                        />
                        <Progress
                            percent={75}
                            showInfo={false}
                            strokeColor="#fa8c16"
                        />
                        <Text type="secondary">So với tháng trước</Text>
                    </Card>
                </Col>
                <Col xs={24} sm={12} lg={6}>
                    <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.20s' }}>
                        <Statistic
                            title="Tỷ lệ tăng trưởng"
                            value={stats.growthRate}
                            prefix={<RiseOutlined />}
                            suffix="%"
                            precision={1}
                            styles={{ content: { color: stats.growthRate >= 0 ? '#722ed1' : '#ff4d4f' } }}
                        />
                        <Progress
                            percent={Math.min(Math.abs(stats.growthRate) * 2, 100)}
                            showInfo={false}
                            strokeColor={stats.growthRate >= 0 ? '#722ed1' : '#ff4d4f'}
                        />
                        <Text type="secondary">So với tuần trước (dữ liệu thực)</Text>
                    </Card>
                </Col>
            </Row>

            {/* Nội dung chính */}
            <Row gutter={[24, 24]} style={{ marginTop: 24 }}>
                <Col xs={24} lg={10}>
                    <Card title="Biểu đồ tròn trạng thái booking" className="resource-card dashboard-motion" style={{ animationDelay: '0.44s' }}>
                        <div className="status-pie-wrap">
                            <div className="status-pie-chart" style={{ background: statusPieGradient }}>
                                <div className="status-pie-center">
                                    <Text strong>{bookingsWithResource.length}</Text>
                                    <Text type="secondary" style={{ fontSize: 12 }}>booking</Text>
                                </div>
                            </div>
                            <div className="status-legend">
                                {statusSummary.map((item) => (
                                    <div className="status-legend-item" key={item.key}>
                                        <span className="dot" style={{ backgroundColor: item.color }} />
                                        <Text>{item.label}</Text>
                                        <Text type="secondary">{item.count} ({item.percent}%)</Text>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </Card>
                </Col>

                <Col xs={24} lg={14}>
                    <Card title="Biểu đồ doanh thu (Top5)" className="table-card dashboard-motion" style={{ animationDelay: '0.50s' }}>
                        {revenueByResourceTop5.length === 0 ? (
                            <Text type="secondary">Chưa có dữ liệu doanh thu.</Text>
                        ) : (
                            <div className="revenue-bars">
                                {revenueByResourceTop5.map((item) => (
                                    <div key={item.name} className="revenue-row">
                                        <div className="revenue-labels">
                                            <Text strong>{item.name}</Text>
                                            <Text>{item.revenue.toLocaleString('vi-VN')}đ</Text>
                                        </div>
                                        <div className="revenue-track">
                                            <div className="revenue-fill" style={{ width: `${Math.max(item.percent, 3)}%` }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>
                </Col>
            </Row>

            <Row gutter={[24, 24]} style={{ marginTop: 4 }}>
                <Col xs={24}>
                    <Card
                        title="Đơn đặt lịch gần đây"
                        className="table-card dashboard-motion"
                        style={{ animationDelay: '0.56s' }}
                        extra={<a href="#bookings">Xem tất cả</a>}
                    >
                        <Table
                            columns={columns}
                            dataSource={bookingsWithResource.slice(0, 5)}
                            rowKey="id"
                            pagination={false}
                            size="small"
                        />
                    </Card>
                </Col>
            </Row>
        </div>
    );
};

export default Dashboard;
