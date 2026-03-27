import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, Col, Row, Select, Space, Statistic, Table, Tag, Typography, message } from 'antd';
import { BarChartOutlined, CheckCircleOutlined, ClockCircleOutlined, ReloadOutlined, TeamOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { bookingAPI, logAPI } from '../../services/api';

const { Title, Text } = Typography;

const StaffActivityManagement = () => {
    const [bookings, setBookings] = useState([]);
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(false);
    const [actorRoleFilter, setActorRoleFilter] = useState('all');

    const getLogTimestamp = useCallback((log) => log?.timestamp || log?.createdAt || null, []);
    const getActorRole = useCallback((log) => log?.actorRole || log?.details?.actorRole || 'SYSTEM', []);
    const getActorUsername = useCallback((log) => log?.actorUsername || log?.details?.actorUsername || 'SYSTEM', []);

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [bookingData, logData] = await Promise.all([
                bookingAPI.getAll(),
                logAPI.getAll()
            ]);
            setBookings(Array.isArray(bookingData) ? bookingData : []);
            setLogs(Array.isArray(logData) ? logData : []);
        } catch (error) {
            message.error('Không thể tải hoạt động staff: ' + (error.message || 'Lỗi không xác định'));
            setBookings([]);
            setLogs([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const stats = useMemo(() => {
        const pending = bookings.filter((b) => b.status === 'PENDING').length;
        const confirmed = bookings.filter((b) => b.status === 'CONFIRMED').length;
        const completed = bookings.filter((b) => b.status === 'COMPLETED').length;
        const todayEvents = logs.filter((log) => {
            const ts = getLogTimestamp(log);
            return ts && dayjs(ts).isSame(dayjs(), 'day');
        }).length;
        return { pending, confirmed, completed, todayEvents };
    }, [bookings, getLogTimestamp, logs]);

    const filteredLogs = useMemo(() => {
        if (actorRoleFilter === 'all') return logs;
        return logs.filter((log) => getActorRole(log) === actorRoleFilter);
    }, [actorRoleFilter, getActorRole, logs]);

    const activityColumns = [
        {
            title: 'Thời gian',
            key: 'time',
            width: 180,
            render: (_, record) => {
                const value = getLogTimestamp(record);
                return value ? dayjs(value).format('DD/MM/YYYY HH:mm:ss') : '-';
            },
        },
        {
            title: 'Vai trò',
            key: 'actorRole',
            width: 120,
            render: (_, record) => {
                const role = getActorRole(record);
                const color = role === 'ROLE_ADMIN' ? 'gold' : role === 'ROLE_STAFF' ? 'geekblue' : 'default';
                const text = role === 'ROLE_ADMIN' ? 'ADMIN' : role === 'ROLE_STAFF' ? 'STAFF' : role;
                return <Tag color={color}>{text}</Tag>;
            },
        },
        {
            title: 'Người thao tác',
            key: 'actorUsername',
            width: 150,
            render: (_, record) => getActorUsername(record),
        },
        {
            title: 'Nhóm',
            dataIndex: 'type',
            key: 'type',
            width: 140,
            render: (value) => <Tag color={value === 'INVENTORY' ? 'blue' : value === 'EMAIL' ? 'purple' : 'default'}>{value || 'SYSTEM'}</Tag>,
        },
        {
            title: 'Sự kiện',
            dataIndex: 'event',
            key: 'event',
            width: 160,
            render: (value) => value || '-',
        },
        {
            title: 'Thông điệp',
            dataIndex: 'message',
            key: 'message',
            ellipsis: true,
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            width: 120,
            render: (value) => <Tag color={value === 'SUCCESS' ? 'success' : 'error'}>{value || 'Không xác định'}</Tag>,
        },
    ];

    return (
        <div style={{ padding: 16 }}>
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <Card>
                    <Space direction="vertical" size={4}>
                        <Title level={4} style={{ margin: 0 }}>
                            <TeamOutlined /> Hoạt động nhân viên
                        </Title>
                        <Text type="secondary">Theo dõi tiến độ xử lý booking và nhật ký vận hành theo ngày.</Text>
                    </Space>
                </Card>

                <Row gutter={16}>
                    <Col xs={24} sm={12} md={6}>
                        <Card>
                            <Statistic title="Đơn chờ xử lý" value={stats.pending} prefix={<ClockCircleOutlined />} />
                        </Card>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                        <Card>
                            <Statistic title="Đơn đã xác nhận" value={stats.confirmed} prefix={<CheckCircleOutlined />} />
                        </Card>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                        <Card>
                            <Statistic title="Đơn hoàn thành" value={stats.completed} prefix={<BarChartOutlined />} />
                        </Card>
                    </Col>
                    <Col xs={24} sm={12} md={6}>
                        <Card>
                            <Statistic title="Sự kiện hôm nay" value={stats.todayEvents} prefix={<TeamOutlined />} />
                        </Card>
                    </Col>
                </Row>

                <Card
                    title="Nhật ký hoạt động gần đây"
                    extra={(
                        <Space>
                            <Select
                                value={actorRoleFilter}
                                style={{ width: 150 }}
                                onChange={setActorRoleFilter}
                                options={[
                                    { value: 'all', label: 'Tất cả vai trò' },
                                    { value: 'ROLE_ADMIN', label: 'Admin' },
                                    { value: 'ROLE_STAFF', label: 'Staff' },
                                    { value: 'SYSTEM', label: 'System' },
                                ]}
                            />
                            <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>Làm mới</Button>
                        </Space>
                    )}
                >
                    <Table
                        rowKey={(record) => record.id || `${record.createdAt || record.timestamp}-${record.event}`}
                        loading={loading}
                        columns={activityColumns}
                        dataSource={filteredLogs.slice(0, 100)}
                        pagination={{ pageSize: 10 }}
                        scroll={{ x: 1120 }}
                    />
                </Card>
            </Space>
        </div>
    );
};

export default StaffActivityManagement;
