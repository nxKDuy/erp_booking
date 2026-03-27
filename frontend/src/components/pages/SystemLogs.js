import React, { useState, useEffect, useCallback } from 'react';
import {
    Card, Table, Tag, Space, Select, Button, Row, Col,
    Typography, Statistic, Badge, Tooltip, message
} from 'antd';
import {
    ReloadOutlined, MailOutlined, DatabaseOutlined, BarChartOutlined,
    ClockCircleOutlined,
    FilterOutlined, EyeOutlined
} from '@ant-design/icons';
import { logAPI } from '../../services/api';
import dayjs from 'dayjs';
import './SystemLogs.css';

const { Text } = Typography;
const { Option } = Select;

/**
 * System Logs Component
 * Hiển thị nhật ký hệ thống
 */
const SystemLogs = () => {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(false);
    const [filterType, setFilterType] = useState('all');
    const [filterActorRole, setFilterActorRole] = useState('all');

    const getLogTimestamp = useCallback((log) => log?.timestamp || log?.createdAt || null, []);
    const getActorRole = useCallback((log) => log?.actorRole || log?.details?.actorRole || 'SYSTEM', []);
    const getActorUsername = useCallback((log) => log?.actorUsername || log?.details?.actorUsername || 'SYSTEM', []);

    // Observer types config
    const OBSERVER_TYPES = {
        EMAIL: {
            label: 'Thông báo Email',
            icon: <MailOutlined />,
            color: '#1890ff',
            description: 'Gửi email thông báo tự động'
        },
        INVENTORY: {
            label: 'Quản lý Kho',
            icon: <DatabaseOutlined />,
            color: '#52c41a',
            description: 'Cập nhật trạng thái tài nguyên'
        },
        ANALYTICS: {
            label: 'Báo cáo Thống kê',
            icon: <BarChartOutlined />,
            color: '#722ed1',
            description: 'Ghi nhận thống kê, báo cáo'
        },
    };

    /**
     * Fetch logs
     */
    const fetchLogs = useCallback(async () => {
        setLoading(true);
        try {
            const filterParam = filterType === 'all' ? null : filterType;
            const data = await logAPI.getAll(filterParam);
            setLogs(Array.isArray(data) ? data : []);
        } catch (error) {
            message.error('Không thể tải nhật ký hệ thống!');
            setLogs([]);
        } finally {
            setLoading(false);
        }
    }, [filterType]);

    /**
     * Filter logs
     */
    const filteredLogs = (logs || []).filter((log) => {
        const matchType = filterType === 'all' || log.type === filterType;
        const matchRole = filterActorRole === 'all' || getActorRole(log) === filterActorRole;
        return matchType && matchRole;
    });

    /**
     * Columns
     */
    const columns = [
        {
            title: 'Thời gian',
            key: 'time',
            width: 150,
            render: (_, record) => {
                const ts = getLogTimestamp(record);
                return (
                <Space>
                    <ClockCircleOutlined style={{ color: '#999' }} />
                    <Text>{ts ? dayjs(ts).format('DD/MM/YYYY HH:mm:ss') : '-'}</Text>
                </Space>
                );
            },
        },
        {
            title: 'Vai trò',
            key: 'actorRole',
            width: 110,
            render: (_, record) => {
                const role = getActorRole(record);
                const color = role === 'ROLE_ADMIN' ? 'gold' : role === 'ROLE_STAFF' ? 'geekblue' : 'default';
                const text = role === 'ROLE_ADMIN' ? 'ADMIN' : role === 'ROLE_STAFF' ? 'STAFF' : role;
                return <Tag color={color}>{text}</Tag>;
            }
        },
        {
            title: 'Người thao tác',
            key: 'actorUsername',
            width: 150,
            render: (_, record) => <Text>{getActorUsername(record)}</Text>,
        },
        {
            title: 'Observer',
            dataIndex: 'observer',
            key: 'observer',
            width: 200,
            render: (observer, record) => {
                const config = OBSERVER_TYPES[record.type];
                const observerNameMap = {
                    'EmailObserver': 'Thông báo Email',
                    'InventoryObserver': 'Quản lý Kho',
                    'AnalyticsObserver': 'Thống kê',
                    'System': 'Hệ thống',
                };
                const displayName = observerNameMap[observer] || observer;
                return (
                    <Space>
                        <span style={{ color: config?.color }}>{config?.icon}</span>
                        <Text strong>{displayName}</Text>
                    </Space>
                );
            },
        },
        {
            title: 'Sự kiện',
            dataIndex: 'event',
            key: 'event',
            width: 150,
            render: (event) => {
                const eventMap = {
                    'BookingConfirmed': { text: 'Xác nhận', color: 'green' },
                    'BookingCreated': { text: 'Tạo mới', color: 'blue' },
                    'BookingCancelled': { text: 'Hủy bỏ', color: 'red' },
                    'DailyReport': { text: 'Báo cáo', color: 'purple' },
                    'SystemStartup': { text: 'Khởi động', color: 'cyan' },
                    'SMTPCheck': { text: 'Kiểm tra', color: 'orange' },
                };
                const config = eventMap[event] || { text: event, color: 'default' };
                return <Tag color={config.color}>{config.text}</Tag>;
            },
        },
        {
            title: 'Booking ID',
            dataIndex: 'bookingId',
            key: 'bookingId',
            width: 100,
            render: (id) => id ? <Text code>{id}</Text> : <Text type="secondary">-</Text>,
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
            width: 100,
            render: (status) => (
                <Badge
                    status={status === 'SUCCESS' ? 'success' : 'error'}
                    text={status === 'SUCCESS' ? 'Thành công' : 'Lỗi'}
                />
            ),
        },
        {
            title: 'Chi tiết',
            key: 'details',
            width: 80,
            render: (_, record) => (
                <Tooltip title={<pre>{JSON.stringify(record.details, null, 2)}</pre>}>
                    <Button size="small" icon={<EyeOutlined />} />
                </Tooltip>
            ),
        },
    ];

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    return (
        <div className="system-logs">
            {/* Observer Stats */}
            <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
                {Object.entries(OBSERVER_TYPES).map(([key, config]) => (
                    <Col xs={24} sm={8} key={key}>
                        <Card className="observer-card" size="small">
                            <Row align="middle" gutter={16}>
                                <Col>
                                    <div className="observer-icon" style={{ backgroundColor: config.color }}>
                                        {config.icon}
                                    </div>
                                </Col>
                                <Col flex={1}>
                                    <Statistic
                                        title={config.label}
                                        value={logs.filter(l => l.type === key).length}
                                        suffix="sự kiện"
                                    />
                                    <Text type="secondary" style={{ fontSize: 11 }}>{config.description}</Text>
                                </Col>
                            </Row>
                        </Card>
                    </Col>
                ))}
            </Row>

            {/* Filter & Actions */}
            <Card className="action-card">
                <Row justify="space-between" align="middle">
                    <Col>
                        <Space>
                            <FilterOutlined />
                            <Select
                                value={filterType}
                                onChange={setFilterType}
                                style={{ width: 180 }}
                            >
                                <Option value="all">Tất cả</Option>
                                <Option value="EMAIL">📧 Email</Option>
                                <Option value="INVENTORY">📦 Kho</Option>
                                <Option value="ANALYTICS">📊 Thống kê</Option>
                            </Select>
                            <Select
                                value={filterActorRole}
                                onChange={setFilterActorRole}
                                style={{ width: 160 }}
                            >
                                <Option value="all">Tất cả vai trò</Option>
                                <Option value="ROLE_ADMIN">Admin</Option>
                                <Option value="ROLE_STAFF">Staff</Option>
                                <Option value="SYSTEM">System</Option>
                            </Select>
                        </Space>
                    </Col>
                    <Col>
                        <Button icon={<ReloadOutlined />} onClick={fetchLogs} loading={loading}>
                            Làm mới
                        </Button>
                    </Col>
                </Row>
            </Card>

            {/* Logs Table */}
            <Card className="table-card">
                <Table
                    columns={columns}
                    dataSource={filteredLogs}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10, showTotal: (t) => `${t} events` }}
                    scroll={{ x: 1000 }}
                />
            </Card>
        </div>
    );
};

export default SystemLogs;
