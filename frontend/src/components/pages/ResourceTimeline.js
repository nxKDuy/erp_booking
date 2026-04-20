import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    Layout, Typography, Card, Row, Col, Tag, Button, Space, Tooltip,
    Badge, Empty, Spin, message, Modal, Divider, List, Select,
    Alert, Input, InputNumber, Radio, Segmented,
} from 'antd';
import {
    CheckCircleOutlined, CloseCircleOutlined, ClockCircleOutlined,
    ReloadOutlined, CalendarOutlined,
    PhoneOutlined,
    RightCircleOutlined,
    UserOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/vi';
import { resourceAPI, bookingAPI, invoiceAPI } from '../../services/api';
import {
    BOOKING_DOMAIN_SYNC_EVENT,
    dispatchBookingDomainSync,
    navigateToBillPayment,
} from '../../utils/bookingCrossModule';

dayjs.extend(relativeTime);
dayjs.locale('vi');

/** API có thể trả camelCase hoặc snake_case */
const normalizeBookingAudit = (b) => {
    if (!b || typeof b !== 'object') return b;
    return {
        ...b,
        createdByDisplayName: b.createdByDisplayName ?? b.created_by_display_name ?? null,
        cancelledByDisplayName: b.cancelledByDisplayName ?? b.cancelled_by_display_name ?? null,
        cancelledAt: b.cancelledAt ?? b.cancelled_at ?? null,
        cancellationReason: b.cancellationReason ?? b.cancellation_reason ?? null,
    };
};

const { Title, Text } = Typography;
const { confirm } = Modal;

const STATUS_CONFIG = {
    PENDING: { color: 'orange', bg: '#fff7e6', border: '#ffd591', label: 'Chờ xác nhận', icon: <ClockCircleOutlined /> },
    CONFIRMED: { color: '#1677ff', bg: '#e6f4ff', border: '#91caff', label: 'Đã xác nhận', icon: <RightCircleOutlined /> },
    COMPLETED: { color: '#52c41a', bg: '#f6ffed', border: '#b7eb8f', label: 'Hoàn thành', icon: <CheckCircleOutlined /> },
    CANCELLED: { color: '#ff4d4f', bg: '#fff1f0', border: '#ffa39e', label: 'Đã hủy', icon: <CloseCircleOutlined /> },
};

const getResourceStatus = (bookings) => {
    const now = dayjs();
    const active = bookings.find(b =>
        (b.status === 'PENDING' || b.status === 'CONFIRMED') &&
        dayjs(b.startTime).isBefore(now) && dayjs(b.endTime).isAfter(now)
    );
    if (active) return { type: 'busy', booking: active };

    const next = bookings
        .filter(b => (b.status === 'PENDING' || b.status === 'CONFIRMED') && dayjs(b.startTime).isAfter(now))
        .sort((a, b) => dayjs(a.startTime) - dayjs(b.startTime))[0];

    return { type: 'free', next };
};

/** Mini horizontal timeline bar for today's bookings */
const TodayTimeline = ({ bookings }) => {
    const now = dayjs();
    const startOfDay = now.startOf('day');
    const totalMins = 24 * 60;

    const toPercent = (dt) => {
        const mins = dayjs(dt).diff(startOfDay, 'minute');
        return Math.min(100, Math.max(0, (mins / totalMins) * 100));
    };

    const nowPct = toPercent(now);
    const todayBookings = bookings.filter(b =>
        b.status !== 'CANCELLED' &&
        (dayjs(b.startTime).isSame(now, 'day') || dayjs(b.endTime).isSame(now, 'day'))
    );

    // Hiện tick mỗi 3 giờ, label mỗi 6 giờ
    const tickHours = [0, 3, 6, 9, 12, 15, 18, 21, 24];
    const labelHours = [0, 6, 12, 18, 24];

    return (
        <div style={{ marginBottom: 4 }}>
            {/* Bar chính */}
            <div style={{ position: 'relative', height: 28, background: '#f5f5f5', borderRadius: 6, overflow: 'visible' }}>

                {/* Tick lines + zebra nền giờ chẵn */}
                {tickHours.filter(h => h < 24).map(h => (
                    <div key={h} style={{
                        position: 'absolute',
                        left: `${(h / 24) * 100}%`,
                        top: 0, bottom: 0,
                        width: h % 6 === 0 ? 1 : 1,
                        background: h % 6 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.07)',
                        zIndex: 1,
                    }} />
                ))}

                {/* Booking blocks */}
                {todayBookings.map((b, i) => {
                    const left = toPercent(b.startTime);
                    const right = toPercent(b.endTime);
                    const width = Math.max(0.5, right - left);
                    const cfg = STATUS_CONFIG[b.status] || STATUS_CONFIG.PENDING;
                    const isDone = b.status === 'COMPLETED';
                    return (
                        <Tooltip
                            key={b.id || i}
                            title={
                                <span>
                                    <strong>{b.customerName}</strong><br />
                                    {dayjs(b.startTime).format('HH:mm')} – {dayjs(b.endTime).format('HH:mm')}<br />
                                    {cfg.label}
                                </span>
                            }
                        >
                            <div style={{
                                position: 'absolute',
                                left: `${left}%`,
                                width: `${width}%`,
                                top: isDone ? 8 : 3,
                                bottom: isDone ? 8 : 3,
                                background: isDone ? '#bfbfbf' : cfg.color,
                                borderRadius: 3,
                                opacity: isDone ? 0.5 : 0.85,
                                cursor: 'pointer',
                                zIndex: 2,
                                minWidth: 4,
                                backgroundImage: isDone
                                    ? 'repeating-linear-gradient(45deg, transparent, transparent 3px, rgba(255,255,255,0.4) 3px, rgba(255,255,255,0.4) 6px)'
                                    : 'none',
                            }} />
                        </Tooltip>
                    );
                })}

                {/* Đường "bây giờ" + tam giác chỉ */}
                <div style={{
                    position: 'absolute',
                    left: `${nowPct}%`,
                    top: 0, bottom: 0, width: 2,
                    background: '#ff4d4f',
                    zIndex: 10,
                    transform: 'translateX(-1px)',
                }}>
                    {/* Mũi tên trên */}
                    <div style={{
                        position: 'absolute',
                        top: -4, left: '50%',
                        transform: 'translateX(-50%)',
                        width: 0, height: 0,
                        borderLeft: '4px solid transparent',
                        borderRight: '4px solid transparent',
                        borderTop: '5px solid #ff4d4f',
                    }} />
                </div>
            </div>

            {/* Nhãn giờ phía dưới bar */}
            <div style={{ position: 'relative', height: 16, marginTop: 2 }}>
                {labelHours.map(h => (
                    <span key={h} style={{
                        position: 'absolute',
                        left: `${(h / 24) * 100}%`,
                        transform: h === 0 ? 'none' : h === 24 ? 'translateX(-100%)' : 'translateX(-50%)',
                        fontSize: 10,
                        color: '#8c8c8c',
                        whiteSpace: 'nowrap',
                        lineHeight: '16px',
                    }}>
                        {h === 0 ? '00:00' : h === 24 ? '24:00' : `${String(h).padStart(2, '0')}:00`}
                    </span>
                ))}
                {/* Nhãn "Bây giờ" động */}
                <span style={{
                    position: 'absolute',
                    left: `${nowPct}%`,
                    transform: nowPct > 90 ? 'translateX(-100%)' : nowPct < 8 ? 'none' : 'translateX(-50%)',
                    fontSize: 10,
                    color: '#ff4d4f',
                    fontWeight: 600,
                    whiteSpace: 'nowrap',
                    lineHeight: '16px',
                }}>
                    {now.format('HH:mm')}
                </span>
            </div>
        </div>
    );
};

/** Card hiển thị một tài nguyên + timeline */
const ResourceCard = ({ resource, onAction, syncGeneration = 0 }) => {
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [expanded, setExpanded] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await bookingAPI.getByResource(resource.id);
            setBookings(Array.isArray(data) ? data.map(normalizeBookingAudit) : []);
        } catch {
            setBookings([]);
        } finally {
            setLoading(false);
        }
    }, [resource.id]);

    useEffect(() => { load(); }, [load, syncGeneration]);

    const now = dayjs();
    const { type: resStatus, booking: activeBooking, next: nextBooking } = getResourceStatus(bookings);

    const upcoming = bookings
        .filter(b => (b.status === 'PENDING' || b.status === 'CONFIRMED') && dayjs(b.startTime).isAfter(now))
        .sort((a, b) => dayjs(a.startTime) - dayjs(b.startTime))
        .slice(0, 5);

    const todayBookings = bookings.filter(b =>
        b.status !== 'CANCELLED' && dayjs(b.startTime).isSame(now, 'day')
    );

    const isBusy = resStatus === 'busy';

    return (
        <Card
            size="small"
            style={{
                borderLeft: `4px solid ${isBusy ? '#ff7a45' : '#52c41a'}`,
                marginBottom: 12,
                borderRadius: 8,
            }}
            bodyStyle={{ padding: '12px 16px' }}
        >
            {/* Header */}
            <Row align="middle" gutter={8} style={{ marginBottom: 8 }}>
                <Col flex="auto">
                    <Space>
                        <Badge status={isBusy ? 'processing' : 'success'} />
                        <Text strong style={{ fontSize: 15 }}>{resource.name}</Text>
                        <Tag color="default" style={{ fontSize: 11 }}>{resource.type}</Tag>
                    </Space>
                </Col>
                <Col>
                    <Space size={4}>
                        <Tag color={isBusy ? 'orange' : 'green'} style={{ margin: 0 }}>
                            {isBusy ? 'Đang sử dụng' : 'Trống'}
                        </Tag>
                        <Button size="small" icon={<ReloadOutlined />} onClick={load} type="text" />
                        <Button
                            size="small"
                            type="text"
                            onClick={() => setExpanded(v => !v)}
                        >
                            {expanded ? 'Thu gọn' : `Xem ${upcoming.length + (isBusy ? 1 : 0)} lịch`}
                        </Button>
                    </Space>
                </Col>
            </Row>

            {/* Timeline bar */}
            {loading ? <Spin size="small" /> : (
                <TodayTimeline bookings={bookings} />
            )}

            {/* Status info */}
            {!loading && (
                <Row gutter={8} style={{ marginTop: 4 }}>
                    <Col span={24}>
                        {isBusy && activeBooking ? (
                            <Alert
                                type="warning"
                                showIcon
                                style={{ padding: '4px 10px', fontSize: 12 }}
                                message={
                                    <Space size={4} wrap>
                                        <Text strong>{activeBooking.customerName}</Text>
                                        <Text type="secondary">·</Text>
                                        <Text>{dayjs(activeBooking.startTime).format('HH:mm')} - {dayjs(activeBooking.endTime).format('HH:mm')}</Text>
                                        <Text type="secondary">· Còn {dayjs(activeBooking.endTime).fromNow(true)}</Text>
                                        <Button
                                            size="small" type="primary" danger
                                            icon={<CheckCircleOutlined />}
                                            onClick={() => onAction('complete', activeBooking, load)}
                                            style={{ fontSize: 11, height: 22 }}
                                        >
                                            Hoàn thành sớm
                                        </Button>
                                        <Button
                                            size="small" danger
                                            icon={<CloseCircleOutlined />}
                                            onClick={() => onAction('cancel', activeBooking, load)}
                                            style={{ fontSize: 11, height: 22 }}
                                        >
                                            Hủy
                                        </Button>
                                    </Space>
                                }
                            />
                        ) : nextBooking ? (
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                Lịch tiếp theo: <Text strong>{nextBooking.customerName}</Text>
                                {' '}lúc <Text strong>{dayjs(nextBooking.startTime).format('HH:mm DD/MM')}</Text>
                                {' '}({dayjs(nextBooking.startTime).fromNow()})
                            </Text>
                        ) : (
                            <Text type="secondary" style={{ fontSize: 12 }}>Không có lịch sắp tới</Text>
                        )}
                    </Col>
                </Row>
            )}

            {/* Expanded: upcoming bookings */}
            {expanded && !loading && (
                <div style={{ marginTop: 10, borderTop: '1px solid #f0f0f0', paddingTop: 10 }}>
                    <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 6 }}>
                        Hôm nay: {todayBookings.length} lịch &nbsp;|&nbsp; Sắp tới: {upcoming.length} lịch
                    </Text>
                    {upcoming.length === 0 && !isBusy && (
                        <Empty description="Không có lịch sắp tới" image={Empty.PRESENTED_IMAGE_SIMPLE} style={{ margin: '8px 0' }} />
                    )}
                    <List
                        size="small"
                        locale={{ emptyText: <></> }}
                        dataSource={isBusy && activeBooking
                            ? [activeBooking, ...upcoming]
                            : upcoming
                        }
                        renderItem={(b) => {
                            const cfg = STATUS_CONFIG[b.status] || STATUS_CONFIG.PENDING;
                            const isActive = isBusy && b.id === activeBooking?.id;
                            const isPast = dayjs(b.endTime).isBefore(now);
                            const canComplete = !isPast && (b.status === 'PENDING' || b.status === 'CONFIRMED');
                            const canCancel = b.status !== 'CANCELLED' && b.status !== 'COMPLETED';
                            return (
                                <List.Item
                                    style={{
                                        padding: '6px 8px',
                                        borderRadius: 6,
                                        marginBottom: 4,
                                        background: isActive ? '#fff7e6' : 'transparent',
                                        border: `1px solid ${isActive ? '#ffd591' : '#f0f0f0'}`,
                                    }}
                                    actions={[
                                        canComplete && (
                                            <Button
                                                key="complete"
                                                size="small"
                                                type="primary"
                                                icon={<CheckCircleOutlined />}
                                                onClick={() => onAction('complete', b, load)}
                                                style={{ fontSize: 11, height: 22 }}
                                            >
                                                {isActive ? 'Hoàn thành sớm' : 'Hoàn thành'}
                                            </Button>
                                        ),
                                        canCancel && (
                                            <Button
                                                key="cancel"
                                                size="small"
                                                danger
                                                icon={<CloseCircleOutlined />}
                                                onClick={() => onAction('cancel', b, load)}
                                                style={{ fontSize: 11, height: 22 }}
                                            >
                                                Hủy
                                            </Button>
                                        ),
                                    ].filter(Boolean)}
                                >
                                    <List.Item.Meta
                                        avatar={<Tag color={cfg.color} style={{ margin: 0 }}>{cfg.icon}</Tag>}
                                        title={
                                            <Space size={4}>
                                                <Text strong style={{ fontSize: 12 }}>{b.customerName}</Text>
                                                {isActive && <Badge status="processing" text={<Text style={{ fontSize: 11, color: '#fa8c16' }}>Đang diễn ra</Text>} />}
                                            </Space>
                                        }
                                        description={
                                            <Space size={4} wrap style={{ fontSize: 11 }}>
                                                <CalendarOutlined />
                                                <Text style={{ fontSize: 11 }}>{dayjs(b.startTime).format('HH:mm DD/MM')} → {dayjs(b.endTime).format('HH:mm')}</Text>
                                                {b.customerPhone && (
                                                    <><PhoneOutlined /><Text style={{ fontSize: 11 }}>{b.customerPhone}</Text></>
                                                )}
                                                {b.createdByDisplayName && (
                                                    <><UserOutlined /><Text type="secondary" style={{ fontSize: 11 }}>Tạo: {b.createdByDisplayName}</Text></>
                                                )}
                                            </Space>
                                        }
                                    />
                                </List.Item>
                            );
                        }}
                    />
                </div>
            )}
        </Card>
    );
};

/** Main page */
const ResourceTimeline = () => {
    const [resources, setResources] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const refreshTimerRef = useRef(null);
    const [lastRefresh, setLastRefresh] = useState(dayjs());
    const [domainSyncGeneration, setDomainSyncGeneration] = useState(0);

    const loadResources = useCallback(async () => {
        try {
            const data = await resourceAPI.getAll();
            setResources(Array.isArray(data) ? data : []);
            setLastRefresh(dayjs());
        } catch {
            message.error('Không thể tải danh sách tài nguyên');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadResources();
        refreshTimerRef.current = setInterval(loadResources, 60000); // auto-refresh mỗi 60s
        return () => clearInterval(refreshTimerRef.current);
    }, [loadResources]);

    useEffect(() => {
        const onSync = () => {
            setDomainSyncGeneration((g) => g + 1);
            loadResources();
        };
        window.addEventListener(BOOKING_DOMAIN_SYNC_EVENT, onSync);
        return () => window.removeEventListener(BOOKING_DOMAIN_SYNC_EVENT, onSync);
    }, [loadResources]);

    // ── Cancel modal state ──────────────────────────────────────────────
    const [cancelModalOpen, setCancelModalOpen] = useState(false);
    const [cancelTarget, setCancelTarget] = useState(null);
    const [cancelReloadFn, setCancelReloadFn] = useState(null);
    const [cancelReason, setCancelReason] = useState('');
    const [depositOption, setDepositOption] = useState('refund');
    const [retainDeposit, setRetainDeposit] = useState(null);
    const [retainMode, setRetainMode] = useState('amount');
    const [retainPercent, setRetainPercent] = useState(null);
    const [cancelDepositOverride, setCancelDepositOverride] = useState(null);
    const [cancelSubmitting, setCancelSubmitting] = useState(false);

    const openCancelModal = useCallback(async (booking, reload) => {
        setCancelTarget(booking);
        setCancelReloadFn(() => reload);
        setCancelReason('');
        setDepositOption('refund');
        setRetainDeposit(null);
        setRetainMode('amount');
        setRetainPercent(null);
        setCancelDepositOverride(null);
        setCancelModalOpen(true);

        // Nếu depositAmount = 0/null, thử lấy từ invoice
        if (!Number(booking.depositAmount)) {
            try {
                const inv = await invoiceAPI.getByBookingId(booking.id);
                if (inv && Number(inv.depositAmount) > 0) {
                    setCancelDepositOverride(Number(inv.depositAmount));
                    setCancelTarget(prev => ({ ...prev, depositAmount: Number(inv.depositAmount) }));
                }
            } catch (_) { /* bỏ qua */ }
        }
    }, []);

    const handleConfirmCancel = useCallback(async () => {
        if (!cancelTarget?.id) return;
        const dep = Number(cancelDepositOverride ?? cancelTarget.depositAmount ?? 0);
        let actualRetain = null;
        if (dep > 0) {
            if (depositOption === 'keep') {
                actualRetain = dep;
            } else if (depositOption === 'partial') {
                if (retainMode === 'percent') {
                    const pct = Math.min(Math.max(Number(retainPercent || 0), 0), 99);
                    actualRetain = Math.round(dep * pct / 100);
                } else {
                    actualRetain = Number(retainDeposit || 0);
                }
            }
        }
        setCancelSubmitting(true);
        try {
            await bookingAPI.cancel(cancelTarget.id, {
                reason: cancelReason || undefined,
                retainDeposit: actualRetain,
            });
            message.success(`Đã hủy đặt lịch của ${cancelTarget.customerName}`);
            setCancelModalOpen(false);
            cancelReloadFn?.();
            dispatchBookingDomainSync({ reason: 'timeline-booking-cancelled' });
        } catch (err) {
            message.error(`Lỗi: ${err.message}`);
        } finally {
            setCancelSubmitting(false);
        }
    }, [cancelTarget, cancelReason, depositOption, retainDeposit, retainMode, retainPercent, cancelDepositOverride, cancelReloadFn]);

    const handleAction = useCallback(async (action, booking, reload) => {
        if (action === 'cancel') {
            openCancelModal(booking, reload);
            return;
        }
        // complete
        confirm({
            title: 'Xác nhận hoàn thành đặt lịch',
            icon: <CheckCircleOutlined style={{ color: '#52c41a' }} />,
            content: (
                <div>
                    <p>Khách hàng: <strong>{booking.customerName}</strong></p>
                    <p>Thời gian: {dayjs(booking.startTime).format('HH:mm DD/MM/YYYY')} → {dayjs(booking.endTime).format('HH:mm')}</p>
                    {dayjs(booking.endTime).isAfter(dayjs()) && (
                        <Alert type="warning" message="Đây là hoàn thành sớm — slot sẽ được mở lại ngay." showIcon style={{ marginTop: 8 }} />
                    )}
                </div>
            ),
            okText: 'Xác nhận hoàn thành',
            okType: 'primary',
            cancelText: 'Không',
            onOk: async () => {
                try {
                    await bookingAPI.complete(booking.id);
                    message.success(`Đã hoàn thành đặt lịch của ${booking.customerName}`);
                    reload();
                    dispatchBookingDomainSync({ reason: 'timeline-booking-completed' });
                    navigateToBillPayment(booking.id, true);
                } catch (err) {
                    message.error(`Lỗi: ${err.message}`);
                }
            },
        });
    }, [openCancelModal]);

    const filteredResources = resources.filter(r => {
        if (search && !r.name?.toLowerCase().includes(search.toLowerCase()) && !r.type?.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
    });

    if (loading) return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 300 }}>
            <Spin size="large" tip="Đang tải..." />
        </div>
    );

    return (
        <Layout style={{ background: 'transparent', padding: 0 }}>
            {/* Header */}
            <div style={{ marginBottom: 16 }}>
                <Row align="middle" justify="space-between" gutter={[16, 8]}>
                    <Col>
                        <Title level={4} style={{ margin: 0 }}>
                            Lịch tài nguyên thời gian thực
                        </Title>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Cập nhật lúc {lastRefresh.format('HH:mm:ss')} · Tự động làm mới sau 60 giây
                        </Text>
                    </Col>
                    <Col>
                        <Space>
                            <Select
                                placeholder="Tìm tài nguyên..."
                                showSearch
                                allowClear
                                style={{ width: 200 }}
                                value={search || undefined}
                                onChange={v => setSearch(v || '')}
                                onSearch={v => setSearch(v || '')}
                                options={resources.map(r => ({ label: r.name, value: r.name }))}
                                filterOption={(input, option) =>
                                    String(option?.label || '').toLowerCase().includes(input.toLowerCase())
                                }
                            />
                            <Button icon={<ReloadOutlined />} onClick={loadResources}>Làm mới</Button>
                        </Space>
                    </Col>
                </Row>

                {/* Legend */}
                <Row gutter={16} style={{ marginTop: 10 }}>
                    <Col>
                        <Space size={4}>
                            <div style={{ width: 12, height: 12, background: '#fa8c16', borderRadius: 2 }} />
                            <Text style={{ fontSize: 12 }}>Đang dùng</Text>
                        </Space>
                    </Col>
                    <Col>
                        <Space size={4}>
                            <div style={{ width: 12, height: 12, background: '#1677ff', borderRadius: 2 }} />
                            <Text style={{ fontSize: 12 }}>Đã xác nhận</Text>
                        </Space>
                    </Col>
                    <Col>
                        <Space size={4}>
                            <div style={{ width: 2, height: 12, background: '#ff4d4f' }} />
                            <Text style={{ fontSize: 12 }}>Hiện tại</Text>
                        </Space>
                    </Col>
                    <Col>
                        <Space size={4}>
                            <div style={{ width: 12, height: 12, background: '#f0f0f0', borderRadius: 2, border: '1px solid #d9d9d9' }} />
                            <Text style={{ fontSize: 12 }}>Trống</Text>
                        </Space>
                    </Col>
                </Row>
            </div>

            <Divider style={{ margin: '8px 0 16px' }} />

            {filteredResources.length === 0 ? (
                <Empty description="Không có tài nguyên nào" />
            ) : (
                filteredResources.map(resource => (
                    <ResourceCard
                        key={resource.id}
                        resource={resource}
                        onAction={handleAction}
                        syncGeneration={domainSyncGeneration}
                    />
                ))
            )}

            {/* ── Cancel Modal ──────────────────────────────────────────────── */}
            {cancelTarget && (
                <Modal
                    open={cancelModalOpen}
                    title={<span><CloseCircleOutlined style={{ color: '#ff4d4f', marginRight: 8 }} />Hủy đặt lịch</span>}
                    okText="Xác nhận hủy"
                    okButtonProps={{ danger: true, loading: cancelSubmitting }}
                    cancelText="Đóng"
                    onCancel={() => setCancelModalOpen(false)}
                    onOk={handleConfirmCancel}
                    width={480}
                    destroyOnClose
                >
                    <Space direction="vertical" style={{ width: '100%' }} size={12}>
                        {/* Thông tin */}
                        <Alert
                            type="error"
                            showIcon
                            message={`${cancelTarget.customerName} · ${dayjs(cancelTarget.startTime).format('HH:mm DD/MM/YYYY')} → ${dayjs(cancelTarget.endTime).format('HH:mm')}`}
                            description="Hành động này không thể hoàn tác."
                        />

                        {/* Lý do */}
                        <div>
                            <Text strong style={{ display: 'block', marginBottom: 4 }}>Lý do hủy</Text>
                            <Input.TextArea
                                rows={2}
                                value={cancelReason}
                                onChange={e => setCancelReason(e.target.value)}
                                placeholder="Nhập lý do hủy (sẽ ghi vào hóa đơn)..."
                            />
                        </div>

                        {/* Xử lý cọc */}
                        {(() => {
                            const hasDeposit = Number(cancelTarget.depositAmount ?? 0) > 0;
                            const dep = Number(cancelDepositOverride ?? cancelTarget.depositAmount ?? 0);
                            const partialVal = depositOption === 'partial'
                                ? (retainMode === 'percent'
                                    ? Math.round(dep * Math.min(Math.max(Number(retainPercent || 0), 0), 99) / 100)
                                    : Number(retainDeposit || 0))
                                : 0;
                            const retained = depositOption === 'keep' ? dep : depositOption === 'partial' ? partialVal : 0;
                            const refunded = Math.max(dep - retained, 0);

                            return (
                                <div style={{ border: '1px solid #d9d9d9', borderRadius: 8, padding: '14px 16px', background: '#fafafa' }}>
                                    <Space style={{ marginBottom: 10 }} align="center">
                                        <Text strong>Xử lý tiền cọc</Text>
                                        {dep > 0
                                            ? <Tag color="orange">{dep.toLocaleString('vi-VN')}đ</Tag>
                                            : <Tag color="default">Chưa có cọc</Tag>
                                        }
                                    </Space>

                                    {!hasDeposit && (
                                        <div style={{ marginBottom: 12 }}>
                                            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                                                Booking này không ghi nhận cọc. Nhập số tiền đã thu thực tế (nếu có):
                                            </Text>
                                            <InputNumber
                                                style={{ width: '100%' }}
                                                min={0}
                                                value={cancelDepositOverride}
                                                onChange={v => { setCancelDepositOverride(v == null ? null : Number(v)); setRetainDeposit(null); setRetainPercent(null); }}
                                                formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                                parser={v => v.replace(/,/g, '')}
                                                addonAfter="đ"
                                                placeholder="0 = không thu cọc"
                                            />
                                        </div>
                                    )}

                                    {dep > 0 && (
                                        <Radio.Group value={depositOption} onChange={e => { setDepositOption(e.target.value); setRetainDeposit(null); }} style={{ width: '100%' }}>
                                            <Space direction="vertical" style={{ width: '100%' }} size={8}>
                                                <div style={{ border: `2px solid ${depositOption === 'refund' ? '#1677ff' : '#d9d9d9'}`, borderRadius: 8, padding: '10px 14px', background: depositOption === 'refund' ? '#e6f4ff' : '#fff', cursor: 'pointer' }}
                                                    onClick={() => { setDepositOption('refund'); setRetainDeposit(null); }}>
                                                    <Radio value="refund"><Text strong>Hoàn lại toàn bộ cho khách</Text></Radio>
                                                    <div style={{ paddingLeft: 24, marginTop: 2 }}>
                                                        <Text type="secondary" style={{ fontSize: 12 }}>Khách nhận lại: <strong style={{ color: '#1677ff' }}>{dep.toLocaleString('vi-VN')}đ</strong> · Hệ thống giữ: <strong>0đ</strong></Text>
                                                    </div>
                                                </div>

                                                <div style={{ border: `2px solid ${depositOption === 'partial' ? '#fa8c16' : '#d9d9d9'}`, borderRadius: 8, padding: '10px 14px', background: depositOption === 'partial' ? '#fff7e6' : '#fff', cursor: 'pointer' }}
                                                    onClick={() => { setDepositOption('partial'); setRetainDeposit(null); }}>
                                                    <Radio value="partial"><Text strong>Giữ một phần (phí hủy)</Text></Radio>
                                                    {depositOption === 'partial' && (
                                                        <div style={{ paddingLeft: 24, marginTop: 10 }}>
                                                            <Segmented size="small"
                                                                options={[{ label: 'Nhập số tiền', value: 'amount' }, { label: 'Nhập %', value: 'percent' }]}
                                                                value={retainMode}
                                                                onChange={v => { setRetainMode(v); setRetainDeposit(null); setRetainPercent(null); }}
                                                                style={{ marginBottom: 8 }}
                                                            />
                                                            {retainMode === 'amount' ? (
                                                                <InputNumber style={{ width: '100%' }} min={1} max={dep - 1} value={retainDeposit}
                                                                    onChange={v => setRetainDeposit(Number(v || 0))}
                                                                    formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                                                    parser={v => v.replace(/,/g, '')}
                                                                    addonAfter="đ" placeholder={`0 – ${(dep - 1).toLocaleString('vi-VN')}đ`} autoFocus />
                                                            ) : (
                                                                <InputNumber style={{ width: '100%' }} min={1} max={99} value={retainPercent}
                                                                    onChange={v => setRetainPercent(Number(v || 0))}
                                                                    addonAfter="%" placeholder="1 – 99%" autoFocus />
                                                            )}
                                                            {partialVal > 0 && (
                                                                <div style={{ marginTop: 6, display: 'flex', gap: 16 }}>
                                                                    <Text type="secondary" style={{ fontSize: 12 }}>Giữ lại: <strong style={{ color: '#fa8c16' }}>{partialVal.toLocaleString('vi-VN')}đ</strong></Text>
                                                                    <Text type="secondary" style={{ fontSize: 12 }}>Hoàn lại: <strong style={{ color: '#1677ff' }}>{Math.max(dep - partialVal, 0).toLocaleString('vi-VN')}đ</strong></Text>
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <div style={{ border: `2px solid ${depositOption === 'keep' ? '#ff4d4f' : '#d9d9d9'}`, borderRadius: 8, padding: '10px 14px', background: depositOption === 'keep' ? '#fff2f0' : '#fff', cursor: 'pointer' }}
                                                    onClick={() => { setDepositOption('keep'); setRetainDeposit(null); }}>
                                                    <Radio value="keep"><Text strong>Giữ toàn bộ (phí hủy)</Text></Radio>
                                                    <div style={{ paddingLeft: 24, marginTop: 2 }}>
                                                        <Text type="secondary" style={{ fontSize: 12 }}>Hệ thống giữ: <strong style={{ color: '#ff4d4f' }}>{dep.toLocaleString('vi-VN')}đ</strong> · Khách nhận lại: <strong>0đ</strong></Text>
                                                    </div>
                                                </div>
                                            </Space>
                                        </Radio.Group>
                                    )}

                                    {dep > 0 && (
                                        <div style={{ marginTop: 12, borderTop: '1px solid #e8e8e8', paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
                                            <div style={{ textAlign: 'center', flex: 1 }}>
                                                <div style={{ fontSize: 18, fontWeight: 700, color: '#ff4d4f' }}>{retained.toLocaleString('vi-VN')}đ</div>
                                                <Text type="secondary" style={{ fontSize: 11 }}>Giữ lại</Text>
                                            </div>
                                            <div style={{ width: 1, background: '#e8e8e8' }} />
                                            <div style={{ textAlign: 'center', flex: 1 }}>
                                                <div style={{ fontSize: 18, fontWeight: 700, color: '#1677ff' }}>{refunded.toLocaleString('vi-VN')}đ</div>
                                                <Text type="secondary" style={{ fontSize: 11 }}>Hoàn lại khách</Text>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })()}
                    </Space>
                </Modal>
            )}
        </Layout>
    );
};

export default ResourceTimeline;
