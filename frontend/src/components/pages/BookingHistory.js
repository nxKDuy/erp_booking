import React, { useState, useEffect, useCallback } from 'react';
import {
    Card, Table, Tag, Space, Typography, Statistic, Row, Col,
    Button, Modal, Descriptions, message, Alert, Empty
} from 'antd';
import {
    CalendarOutlined, ClockCircleOutlined,
    CheckCircleOutlined, CloseCircleOutlined, SyncOutlined,
    EyeOutlined, ReloadOutlined, MailOutlined, DownloadOutlined, PrinterOutlined
} from '@ant-design/icons';
import { bookingAPI } from '../../services/api';
import { BOOKING_DOMAIN_SYNC_EVENT } from '../../utils/bookingCrossModule';
import { getUser } from '../../services/api';
import dayjs from 'dayjs';
import './BookingHistory.css';

const { Title, Text } = Typography;

/**
 * BookingHistory - Lịch sử đặt hẹn cho người dùng
 * User xem các booking của mình theo email
 */
const BookingHistory = () => {
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(false);
    const [detailModal, setDetailModal] = useState(false);
    const [selectedBooking, setSelectedBooking] = useState(null);
    const currentUser = getUser();

    // Load bookings của user hiện tại (backend đã scope theo owner)
    const fetchMyBookings = useCallback(async () => {
        setLoading(true);
        try {
            const data = await bookingAPI.getAll();
            setBookings(data);
        } catch (error) {
            message.error('Không thể tải lịch sử đặt hẹn!');
            setBookings([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchMyBookings();
    }, [fetchMyBookings]);

    useEffect(() => {
        const onSync = () => fetchMyBookings();
        window.addEventListener(BOOKING_DOMAIN_SYNC_EVENT, onSync);
        return () => window.removeEventListener(BOOKING_DOMAIN_SYNC_EVENT, onSync);
    }, [fetchMyBookings]);

    // Hiển thị modal chi tiết
    const showDetail = (booking) => {
        setSelectedBooking(booking);
        setDetailModal(true);
    };

    // Cấu hình status
    const STATUS_CONFIG = {
        PENDING: { color: 'warning', text: 'Chờ xử lý', icon: <SyncOutlined spin /> },
        CONFIRMED: { color: 'success', text: 'Đã xác nhận', icon: <CheckCircleOutlined /> },
        COMPLETED: { color: 'default', text: 'Hoàn thành', icon: <CheckCircleOutlined /> },
        CANCELLED: { color: 'error', text: 'Đã hủy', icon: <CloseCircleOutlined /> },
    };

    // Cột bảng
    const columns = [
        {
            title: 'Mã đơn',
            dataIndex: 'id',
            key: 'id',
            width: 80,
            render: (id) => (
                <Text code style={{ fontSize: 11 }}>
                    #{id.toString().substring(0, 8)}
                </Text>
            ),
        },
        {
            title: 'Tài nguyên',
            dataIndex: 'resource',
            key: 'resource',
            render: (resource) => (
                <Text strong>{resource?.name || 'Không xác định'}</Text>
            ),
        },
        {
            title: 'Thời gian',
            key: 'time',
            width: 180,
            render: (_, record) => (
                <Space direction="vertical" size={0}>
                    <Text style={{ fontSize: 12 }}>
                        <CalendarOutlined /> {dayjs(record.startTime).format('DD/MM/YYYY')}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                        <ClockCircleOutlined /> {dayjs(record.startTime).format('HH:mm')} - {dayjs(record.endTime).format('HH:mm')}
                    </Text>
                </Space>
            ),
        },
        {
            title: 'Tổng tiền',
            dataIndex: 'totalPrice',
            key: 'totalPrice',
            width: 120,
            render: (price) => (
                <Text strong style={{ color: '#52c41a' }}>
                    {price?.toLocaleString('vi-VN')}đ
                </Text>
            ),
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            width: 120,
            render: (status) => {
                const config = STATUS_CONFIG[status] || STATUS_CONFIG.PENDING;
                return (
                    <Tag color={config.color} icon={config.icon}>
                        {config.text}
                    </Tag>
                );
            },
        },
        {
            title: 'Thao tác',
            key: 'actions',
            width: 100,
            render: (_, record) => (
                <Button
                    type="link"
                    icon={<EyeOutlined />}
                    onClick={() => showDetail(record)}
                >
                    Chi tiết
                </Button>
            ),
        },
    ];

    // Thống kê
    const stats = {
        total: bookings.length,
        confirmed: bookings.filter(b => b.status === 'CONFIRMED').length,
        completed: bookings.filter(b => b.status === 'COMPLETED').length,
        cancelled: bookings.filter(b => b.status === 'CANCELLED').length,
    };

    const handleExportCsv = () => {
        if (!bookings.length) {
            message.warning('Không có dữ liệu để xuất CSV');
            return;
        }

        const rows = bookings.map((b) => ({
            id: b.id,
            resource: b.resource?.name || 'Không xác định',
            startTime: dayjs(b.startTime).format('YYYY-MM-DD HH:mm'),
            endTime: dayjs(b.endTime).format('YYYY-MM-DD HH:mm'),
            totalPrice: Number(b.totalPrice || 0),
            status: b.status || '',
        }));

        const headers = Object.keys(rows[0]);
        const csv = [
            headers.join(','),
            ...rows.map((row) => headers.map((key) => `"${String(row[key] ?? '').replace(/"/g, '""')}"`).join(','))
        ].join('\n');

        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `booking-history-${dayjs().format('YYYYMMDD-HHmmss')}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        message.success('Đã xuất CSV lịch sử đặt hẹn');
    };

    const handlePrint = () => {
        const w = window.open('', '_blank', 'width=1000,height=700');
        if (!w) {
            message.error('Trình duyệt chặn popup in báo cáo');
            return;
        }

        const rows = bookings.map((b, i) => `
            <tr>
                <td>${i + 1}</td>
                <td>${b.resource?.name || 'Không xác định'}</td>
                <td>${dayjs(b.startTime).format('DD/MM/YYYY HH:mm')}</td>
                <td>${dayjs(b.endTime).format('DD/MM/YYYY HH:mm')}</td>
                <td>${Number(b.totalPrice || 0).toLocaleString('vi-VN')}đ</td>
                <td>${b.status || ''}</td>
            </tr>
        `).join('');

        w.document.write(`
            <html><head><title>Lịch sử đặt hẹn</title>
            <style>body{font-family:Arial;padding:24px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;font-size:12px}th{background:#fafafa}</style>
            </head><body>
            <h2>Lịch sử đặt hẹn</h2>
            <table><thead><tr><th>#</th><th>Tài nguyên</th><th>Bắt đầu</th><th>Kết thúc</th><th>Tổng tiền</th><th>Trạng thái</th></tr></thead><tbody>${rows}</tbody></table>
            </body></html>
        `);
        w.document.close();
        w.focus();
        w.print();
    };

    return (
        <div className="booking-history">
            <Title level={3}>
                <CalendarOutlined /> Lịch sử đặt hẹn
            </Title>

            {/* Alert thông tin user */}
            <Alert
                message={
                    <Space>
                        <MailOutlined />
                        <Text>Đang hiển thị các đơn đặt hẹn của: <Text strong>{currentUser?.fullName}</Text></Text>
                    </Space>
                }
                type="info"
                showIcon
                style={{ marginBottom: 16 }}
            />

            {/* Thống kê */}
            <Row gutter={16} style={{ marginBottom: 16 }}>
                <Col xs={12} sm={6}>
                    <Card>
                        <Statistic
                            title="Tổng đơn"
                            value={stats.total}
                            prefix={<CalendarOutlined />}
                        />
                    </Card>
                </Col>
                <Col xs={12} sm={6}>
                    <Card>
                        <Statistic
                            title="Đã xác nhận"
                            value={stats.confirmed}
                            valueStyle={{ color: '#52c41a' }}
                            prefix={<CheckCircleOutlined />}
                        />
                    </Card>
                </Col>
                <Col xs={12} sm={6}>
                    <Card>
                        <Statistic
                            title="Hoàn thành"
                            value={stats.completed}
                            valueStyle={{ color: '#1890ff' }}
                            prefix={<CheckCircleOutlined />}
                        />
                    </Card>
                </Col>
                <Col xs={12} sm={6}>
                    <Card>
                        <Statistic
                            title="Đã hủy"
                            value={stats.cancelled}
                            valueStyle={{ color: '#ff4d4f' }}
                            prefix={<CloseCircleOutlined />}
                        />
                    </Card>
                </Col>
            </Row>

            {/* Actions */}
            <Card style={{ marginBottom: 16 }}>
                <Space>
                    <Button
                        icon={<ReloadOutlined />}
                        onClick={fetchMyBookings}
                        loading={loading}
                    >
                        Làm mới
                    </Button>
                    <Button icon={<DownloadOutlined />} onClick={handleExportCsv}>
                        Xuất CSV
                    </Button>
                    <Button icon={<PrinterOutlined />} onClick={handlePrint}>
                        In báo cáo
                    </Button>
                </Space>
            </Card>

            {/* Bảng lịch sử */}
            <Card>
                <Table
                    columns={columns}
                    dataSource={bookings}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10, showTotal: (t) => `Tổng ${t} đơn` }}
                    locale={{
                        emptyText: (
                            <Empty
                                description="Bạn chưa có đơn đặt hẹn nào"
                            />
                        )
                    }}
                />
            </Card>

            {/* Modal chi tiết */}
            <Modal
                title={
                    <Space>
                        <EyeOutlined />
                        Chi tiết đặt hẹn
                    </Space>
                }
                open={detailModal}
                onCancel={() => setDetailModal(false)}
                footer={null}
                width={700}
            >
                {selectedBooking && (
                    <Space direction="vertical" style={{ width: '100%' }} size="large">
                        <Descriptions bordered column={2}>
                            <Descriptions.Item label="Mã đơn" span={2}>
                                <Text code>{selectedBooking.id}</Text>
                            </Descriptions.Item>
                            <Descriptions.Item label="Tài nguyên" span={2}>
                                <Text strong>{selectedBooking.resource?.name}</Text>
                            </Descriptions.Item>
                            <Descriptions.Item label="Ngày">
                                {dayjs(selectedBooking.startTime).format('DD/MM/YYYY')}
                            </Descriptions.Item>
                            <Descriptions.Item label="Giờ">
                                {dayjs(selectedBooking.startTime).format('HH:mm')} - {dayjs(selectedBooking.endTime).format('HH:mm')}
                            </Descriptions.Item>
                            <Descriptions.Item label="Chiến lược giá">
                                <Tag color={selectedBooking.pricingStrategy === 'HOURLY' ? 'blue' : selectedBooking.pricingStrategy === 'DAILY' ? 'purple' : 'gold'}>
                                    {selectedBooking.pricingStrategy === 'HOURLY'
                                        ? 'Theo giờ'
                                        : selectedBooking.pricingStrategy === 'DAILY'
                                            ? 'Theo ngày'
                                            : selectedBooking.pricingStrategy === 'CUSTOM_UNIT'
                                                ? 'Đơn vị tùy chỉnh'
                                                : selectedBooking.pricingStrategy}
                                </Tag>
                            </Descriptions.Item>
                            <Descriptions.Item label="Tổng tiền">
                                <Text strong style={{ color: '#52c41a', fontSize: 16 }}>
                                    {selectedBooking.totalPrice?.toLocaleString('vi-VN')}đ
                                </Text>
                            </Descriptions.Item>
                            <Descriptions.Item label="Trạng thái" span={2}>
                                {(() => {
                                    const config = STATUS_CONFIG[selectedBooking.status] || STATUS_CONFIG.PENDING;
                                    return (
                                        <Tag color={config.color} icon={config.icon}>
                                            {config.text}
                                        </Tag>
                                    );
                                })()}
                            </Descriptions.Item>
                            {selectedBooking.notes && (
                                <Descriptions.Item label="Ghi chú" span={2}>
                                    {selectedBooking.notes}
                                </Descriptions.Item>
                            )}
                        </Descriptions>

                        <Alert
                            message="Lưu ý"
                            description={
                                <ul style={{ margin: 0, paddingLeft: 20 }}>
                                    <li>Vui lòng đến đúng giờ đã đặt</li>
                                    <li>Mang theo mã đơn để xác nhận</li>
                                    <li>Liên hệ hotline nếu cần hỗ trợ</li>
                                </ul>
                            }
                            type="info"
                            showIcon
                        />
                    </Space>
                )}
            </Modal>
        </div>
    );
};

export default BookingHistory;
