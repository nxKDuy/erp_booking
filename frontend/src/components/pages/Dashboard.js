import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
    Row, Col, Card, Statistic, Table, Tag, Progress, Typography,
    Spin, Tooltip, Divider, Tabs, Button, Space, DatePicker, Segmented, Descriptions,
} from 'antd';
import {
    AppstoreOutlined, ShoppingCartOutlined, DollarOutlined, RiseOutlined,
    CheckCircleOutlined, SyncOutlined, ExclamationCircleOutlined, CrownOutlined,
    UserOutlined, ClockCircleOutlined, CalendarOutlined, TrophyOutlined,
    WalletOutlined, PieChartOutlined, BarChartOutlined, UnorderedListOutlined,
    DownloadOutlined, FileTextOutlined, TagsOutlined, ContainerOutlined,
    CloseCircleOutlined,
} from '@ant-design/icons';
import { resourceAPI, bookingAPI, invoiceAPI, getUser } from '../../services/api';
import { BOOKING_DOMAIN_SYNC_EVENT } from '../../utils/bookingCrossModule';
import dayjs from 'dayjs';
import './Dashboard.css';

const { Text, Title } = Typography;
const { RangePicker } = DatePicker;

// ─── Tiện ích xuất CSV ─────────────────────────────────────────────────────
function exportCsv(rows, filename) {
    if (!rows?.length) return;
    const headers = Object.keys(rows[0]);
    const csv = [
        headers.join(','),
        ...rows.map(r => headers.map(h => {
            const v = r[h] ?? '';
            return String(v).includes(',') ? `"${v}"` : v;
        }).join(',')),
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
}

// ─── Helpers ───────────────────────────────────────────────────────────────
const fmt = (v) => Number(v || 0).toLocaleString('vi-VN') + 'đ';
const sumLine = (items, types) =>
    (items || []).filter(l => types.includes(l.type)).reduce((s, l) => s + Number(l.amount || l.unitPrice || 0), 0);

const PRESET_OPTIONS = ['Hôm nay', 'Tuần này', 'Tháng này', 'Tuỳ chọn'];

const getPresetRange = (preset) => {
    const now = dayjs();
    if (preset === 'Hôm nay') return [now.startOf('day'), now.endOf('day')];
    if (preset === 'Tuần này') return [now.startOf('week'), now.endOf('week')];
    if (preset === 'Tháng này') return [now.startOf('month'), now.endOf('month')];
    return null;
};

const Dashboard = () => {
    const [loading, setLoading] = useState(true);
    const [resources, setResources] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const currentUser = getUser();
    const isAdmin = currentUser?.roles?.includes('ROLE_ADMIN');

    // Bộ lọc thời gian
    const [preset, setPreset] = useState('Tháng này');
    const [customRange, setCustomRange] = useState(null); // [dayjs, dayjs]

    const dateRange = useMemo(() => {
        if (preset === 'Tuỳ chọn') return customRange;
        return getPresetRange(preset);
    }, [preset, customRange]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [resourceData, bookingData, invoiceData] = await Promise.all([
                resourceAPI.getAll(),
                bookingAPI.getAll(),
                invoiceAPI.getAll(),
            ]);
            setResources(resourceData || []);
            setBookings(bookingData || []);
            setInvoices(invoiceData || []);
        } catch (e) {
            console.error('Lỗi tải dữ liệu:', e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    useEffect(() => {
        const onSync = () => loadData();
        window.addEventListener(BOOKING_DOMAIN_SYNC_EVENT, onSync);
        return () => window.removeEventListener(BOOKING_DOMAIN_SYNC_EVENT, onSync);
    }, [loadData]);

    // ── Hóa đơn đã thanh toán trong khoảng thời gian ─────────────────────
    const paidInvoices = useMemo(() => {
        return invoices.filter(inv => inv.status === 'PAID');
    }, [invoices]);

    const filteredPaidInvoices = useMemo(() => {
        if (!dateRange) return paidInvoices;
        const [start, end] = dateRange;
        return paidInvoices.filter(inv => {
            const d = dayjs(inv.paidAt || inv.updatedAt || inv.createdAt);
            return (d.isAfter(start) || d.isSame(start)) && (d.isBefore(end) || d.isSame(end));
        });
    }, [paidInvoices, dateRange]);

    // ── Thống kê từ hóa đơn trong bộ lọc ────────────────────────────────
    const revenueStats = useMemo(() => {
        const paidRevenue = filteredPaidInvoices.reduce((s, inv) => s + Number(inv.totalAmount || 0), 0);
        const serviceFee = filteredPaidInvoices.reduce((s, inv) => s + sumLine(inv.lineItems, ['SERVICE']), 0);
        const surchargeFee = filteredPaidInvoices.reduce((s, inv) => s + sumLine(inv.lineItems, ['SURCHARGE']), 0);
        const materialFee = filteredPaidInvoices.reduce((s, inv) => s + sumLine(inv.lineItems, ['MATERIAL', 'EXTRA']), 0);
        const discountTotal = filteredPaidInvoices.reduce((s, inv) => s + sumLine(inv.lineItems, ['DISCOUNT']), 0);

        // Cọc giữ lại từ hủy cũng là doanh thu thực sự
        const cancelledInPeriod = invoices.filter(inv => {
            if (!['CANCELLED', 'VOID'].includes(inv.status)) return false;
            if (!dateRange) return true;
            const d = dayjs(inv.cancelledAt || inv.updatedAt || inv.createdAt);
            const [start, end] = dateRange;
            return (d.isAfter(start) || d.isSame(start)) && (d.isBefore(end) || d.isSame(end));
        });
        const retainFee = cancelledInPeriod.reduce((s, inv) => {
            const dep = Number(inv.depositAmount || 0);
            const ref = Number(inv.refundAmount || 0);
            return s + Math.max(dep - ref, 0);
        }, 0);

        const totalRevenue = paidRevenue + retainFee;
        const invoiceCount = filteredPaidInvoices.length;
        const avgPerInvoice = invoiceCount > 0 ? Math.round(paidRevenue / invoiceCount) : 0;

        return { totalRevenue, paidRevenue, retainFee, serviceFee, surchargeFee, materialFee, discountTotal, invoiceCount, avgPerInvoice };
    }, [filteredPaidInvoices, invoices, dateRange]);

    // ── Doanh thu dự kiến (ISSUED – chưa thanh toán) ─────────────────────
    const pendingRevenue = useMemo(() => {
        return invoices.filter(inv => inv.status === 'ISSUED')
            .reduce((s, inv) => s + Number(inv.remainingAmount ?? inv.totalAmount ?? 0), 0);
    }, [invoices]);

    // ── Thống kê hóa đơn đã hủy ──────────────────────────────────────────
    const cancelledStats = useMemo(() => {
        const cancelled = invoices.filter(inv => ['CANCELLED', 'VOID'].includes(inv.status));
        const filtered = !dateRange ? cancelled : cancelled.filter(inv => {
            const d = dayjs(inv.cancelledAt || inv.updatedAt || inv.createdAt);
            const [start, end] = dateRange;
            return (d.isAfter(start) || d.isSame(start)) && (d.isBefore(end) || d.isSame(end));
        });
        const count = filtered.length;
        const totalAmount = filtered.reduce((s, inv) => s + Number(inv.totalAmount || 0), 0);
        // depositAmount trên invoice = tiền đã cọc; refundAmount = tiền đã hoàn
        const totalDeposit = filtered.reduce((s, inv) => s + Number(inv.depositAmount || 0), 0);
        const totalRefund = filtered.reduce((s, inv) => s + Number(inv.refundAmount || 0), 0);
        const totalRetain = filtered.reduce((s, inv) => {
            const dep = Number(inv.depositAmount || 0);
            const ref = Number(inv.refundAmount || 0);
            return s + Math.max(dep - ref, 0);
        }, 0);
        return { count, totalAmount, totalDeposit, totalRefund, totalRetain, rows: filtered };
    }, [invoices, dateRange]);

    // ── Bookings gắn resource ─────────────────────────────────────────────
    const bookingsWithResource = useMemo(() => {
        const rMap = new Map((resources).map(r => [r.id, r]));
        return bookings.map(b => ({ ...b, resource: b.resource || rMap.get(b.resourceId) || null }));
    }, [bookings, resources]);

    // ── Phân bố trạng thái booking ────────────────────────────────────────
    const statusSummary = useMemo(() => {
        const defs = [
            { key: 'COMPLETED', label: 'Hoàn thành', color: '#52c41a' },
            { key: 'CONFIRMED', label: 'Đã xác nhận', color: '#1677ff' },
            { key: 'PENDING', label: 'Chờ xử lý', color: '#faad14' },
            { key: 'CANCELLED', label: 'Đã hủy', color: '#ff4d4f' },
        ];
        const total = bookings.length;
        return defs.map(d => {
            const count = bookings.filter(b => b.status === d.key).length;
            return { ...d, count, percent: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0 };
        });
    }, [bookings]);

    const statusPieGradient = useMemo(() => {
        if (!statusSummary.some(s => s.percent > 0)) return 'conic-gradient(#f0f0f0 0 100%)';
        let cursor = 0;
        const segs = statusSummary.filter(s => s.percent > 0).map(s => {
            const start = cursor; cursor += s.percent;
            return `${s.color} ${start}% ${cursor}%`;
        });
        return `conic-gradient(${segs.join(', ')})`;
    }, [statusSummary]);

    // ── Top 5 resource theo doanh thu ────────────────────────────────────
    const top5Resources = useMemo(() => {
        const map = {};
        filteredPaidInvoices.forEach(inv => {
            const name = inv.resourceName || inv.booking?.resourceName || 'Không xác định';
            map[name] = (map[name] || 0) + Number(inv.totalAmount || 0);
        });
        const entries = Object.entries(map).map(([name, revenue]) => ({ name, revenue })).sort((a, b) => b.revenue - a.revenue).slice(0, 5);
        const max = entries.reduce((m, e) => Math.max(m, e.revenue), 0);
        return entries.map(e => ({ ...e, percent: max > 0 ? Math.round(e.revenue / max * 100) : 0 }));
    }, [filteredPaidInvoices]);

    // ── Hóa đơn chi tiết cho bảng báo cáo (bao gồm cả đã hủy) ──────────
    const reportRows = useMemo(() => {
        const allRelevant = [
            ...filteredPaidInvoices,
            ...cancelledStats.rows,
        ].sort((a, b) => dayjs(b.paidAt || b.cancelledAt || b.updatedAt).diff(dayjs(a.paidAt || a.cancelledAt || a.updatedAt)));

        return allRelevant.map(inv => {
            const svc = sumLine(inv.lineItems, ['SERVICE']);
            const sur = sumLine(inv.lineItems, ['SURCHARGE']);
            const mat = sumLine(inv.lineItems, ['MATERIAL', 'EXTRA']);
            const disc = sumLine(inv.lineItems, ['DISCOUNT']);
            const isCancelled = ['CANCELLED', 'VOID'].includes(inv.status);
            return {
                key: inv.id,
                invoiceNumber: inv.invoiceNumber,
                status: inv.status,
                customer: inv.customerName || inv.booking?.customerName || '—',
                resource: inv.resourceName || inv.booking?.resourceName || '—',
                paidAt: isCancelled
                    ? dayjs(inv.cancelledAt || inv.updatedAt).format('DD/MM/YYYY HH:mm')
                    : dayjs(inv.paidAt || inv.updatedAt).format('DD/MM/YYYY HH:mm'),
                serviceFee: svc,
                surchargeFee: sur,
                materialFee: mat,
                discount: disc,
                total: Number(inv.totalAmount || 0),
                depositAmount: Number(inv.depositAmount || 0),
                refundAmount: Number(inv.refundAmount || 0),
                retainAmount: isCancelled
                    ? Math.max(Number(inv.depositAmount || 0) - Number(inv.refundAmount || 0), 0)
                    : 0,
            };
        });
    }, [filteredPaidInvoices, cancelledStats.rows]);

    // ── Xuất CSV ─────────────────────────────────────────────────────────
    const handleExportCsv = useCallback(() => {
        const rows = reportRows.map(r => ({
            'Số hóa đơn': r.invoiceNumber,
            'Trạng thái': ['CANCELLED', 'VOID'].includes(r.status) ? 'Đã hủy' : 'Đã thanh toán',
            'Khách hàng': r.customer,
            'Tài nguyên': r.resource,
            'Ngày ghi nhận': r.paidAt,
            'Phí dịch vụ (đ)': r.serviceFee,
            'Phụ phí (đ)': r.surchargeFee,
            'Vật tư (đ)': r.materialFee,
            'Giảm giá (đ)': r.discount,
            'Tổng HĐ (đ)': r.total,
            'Cọc giữ lại (đ)': r.retainAmount || 0,
        }));
        const label = preset === 'Tuỳ chọn'
            ? `${dateRange?.[0]?.format('YYYY-MM-DD')}_${dateRange?.[1]?.format('YYYY-MM-DD')}`
            : preset.replace(' ', '_');
        exportCsv(rows, `bao-cao-doanh-thu-${label}.csv`);
    }, [reportRows, preset, dateRange]);

    // ── Trend 7 ngày ─────────────────────────────────────────────────────
    const trend7 = useMemo(() => {
        const cancelledAll = invoices.filter(inv => ['CANCELLED', 'VOID'].includes(inv.status));
        const now = dayjs();
        return Array.from({ length: 7 }, (_, i) => {
            const day = now.subtract(6 - i, 'day');
            const paid = paidInvoices
                .filter(inv => dayjs(inv.paidAt || inv.updatedAt).isSame(day, 'day'))
                .reduce((s, inv) => s + Number(inv.totalAmount || 0), 0);
            const retain = cancelledAll
                .filter(inv => dayjs(inv.cancelledAt || inv.updatedAt).isSame(day, 'day'))
                .reduce((s, inv) => s + Math.max(Number(inv.depositAmount || 0) - Number(inv.refundAmount || 0), 0), 0);
            return { label: day.format('DD/MM'), value: paid + retain };
        });
    }, [paidInvoices, invoices]);
    const trend7Max = Math.max(...trend7.map(d => d.value), 1);

    // ── Columns bảng hóa đơn ─────────────────────────────────────────────
    const reportColumns = [
        {
            title: 'Số HĐ',
            dataIndex: 'invoiceNumber',
            key: 'invoiceNumber',
            render: (v, row) => (
                <Space size={4} direction="vertical" style={{ gap: 2 }}>
                    <Text strong style={{ color: ['CANCELLED', 'VOID'].includes(row.status) ? '#ff4d4f' : '#1677ff' }}>{v}</Text>
                    {['CANCELLED', 'VOID'].includes(row.status) && (
                        <Tag color="error" style={{ fontSize: 10, padding: '0 4px' }}>Đã hủy</Tag>
                    )}
                </Space>
            ),
            width: 150,
        },
        { title: 'Khách hàng', dataIndex: 'customer', key: 'customer', ellipsis: true },
        { title: 'Tài nguyên', dataIndex: 'resource', key: 'resource', ellipsis: true },
        {
            title: 'Phí dịch vụ',
            dataIndex: 'serviceFee',
            key: 'serviceFee',
            align: 'right',
            render: v => <Text>{Number(v).toLocaleString('vi-VN')}đ</Text>,
        },
        {
            title: 'Phụ phí',
            dataIndex: 'surchargeFee',
            key: 'surchargeFee',
            align: 'right',
            render: v => v > 0 ? <Tag color="orange">{Number(v).toLocaleString('vi-VN')}đ</Tag> : <Text type="secondary">—</Text>,
        },
        {
            title: 'Vật tư',
            dataIndex: 'materialFee',
            key: 'materialFee',
            align: 'right',
            render: v => v > 0 ? <Tag color="purple">{Number(v).toLocaleString('vi-VN')}đ</Tag> : <Text type="secondary">—</Text>,
        },
        {
            title: 'Tổng HĐ',
            dataIndex: 'total',
            key: 'total',
            align: 'right',
            render: (v, row) => (
                <Text strong style={{ color: ['CANCELLED', 'VOID'].includes(row.status) ? '#999' : '#52c41a' }}>
                    {Number(v).toLocaleString('vi-VN')}đ
                </Text>
            ),
        },
        {
            title: 'Cọc giữ lại',
            dataIndex: 'retainAmount',
            key: 'retainAmount',
            align: 'right',
            render: (v, row) => ['CANCELLED', 'VOID'].includes(row.status) && v > 0
                ? <Tag color="red">{Number(v).toLocaleString('vi-VN')}đ</Tag>
                : <Text type="secondary">—</Text>,
        },
        {
            title: 'Ngày ghi nhận',
            dataIndex: 'paidAt',
            key: 'paidAt',
            width: 130,
            render: v => <Text type="secondary" style={{ fontSize: 12 }}>{v}</Text>,
        },
    ];

    // ── Columns bảng booking (Tab Đặt lịch) ──────────────────────────────
    const bookingColumns = [
        {
            title: 'Mã đơn',
            dataIndex: 'id',
            key: 'id',
            render: id => <Text strong style={{ color: '#667eea' }}>#{String(id).slice(0, 8)}…</Text>,
        },
        { title: 'Khách hàng', dataIndex: 'customerName', key: 'customerName' },
        {
            title: 'Tài nguyên',
            dataIndex: 'resource',
            key: 'resource',
            render: r => r?.name || '—',
        },
        {
            title: 'Thành tiền',
            dataIndex: 'totalPrice',
            key: 'totalPrice',
            render: (price, record) => (
                <Text strong style={{ color: record.status === 'COMPLETED' ? '#52c41a' : '#faad14' }}>
                    {(price || 0).toLocaleString('vi-VN')}đ
                </Text>
            ),
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            render: status => {
                const cfg = {
                    CONFIRMED: { color: 'processing', icon: <CheckCircleOutlined />, text: 'Đã xác nhận' },
                    PENDING: { color: 'warning', icon: <SyncOutlined spin />, text: 'Chờ xử lý' },
                    COMPLETED: { color: 'success', icon: <TrophyOutlined />, text: 'Hoàn thành' },
                    CANCELLED: { color: 'error', icon: <ExclamationCircleOutlined />, text: 'Đã hủy' },
                };
                const c = cfg[status] || cfg.PENDING;
                return <Tag color={c.color} icon={c.icon}>{c.text}</Tag>;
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

    const { totalRevenue, paidRevenue, retainFee, serviceFee, surchargeFee, materialFee, discountTotal, invoiceCount, avgPerInvoice } = revenueStats;

    // ── Bộ lọc thời gian (dùng chung ở Tab Doanh thu & Báo cáo) ─────────
    const TimeFilterBar = (
        <Space wrap style={{ marginBottom: 16 }}>
            <Segmented
                options={PRESET_OPTIONS}
                value={preset}
                onChange={v => { setPreset(v); if (v !== 'Tuỳ chọn') setCustomRange(null); }}
            />
            {preset === 'Tuỳ chọn' && (
                <RangePicker
                    value={customRange}
                    onChange={r => setCustomRange(r)}
                    format="DD/MM/YYYY"
                    allowClear
                />
            )}
            <Button icon={<DownloadOutlined />} onClick={handleExportCsv} disabled={reportRows.length === 0}>
                Xuất CSV
            </Button>
            <Text type="secondary" style={{ fontSize: 12 }}>
                {invoiceCount} hóa đơn đã thanh toán
                {retainFee > 0 && ` · +${retainFee.toLocaleString('vi-VN')}đ cọc giữ`}
            </Text>
        </Space>
    );

    /* ── 4 thẻ KPI chính ─────────────────────────────────────────────── */
    const StatCards = (
        <Row gutter={[24, 24]} className="stats-row">
            <Col xs={24} sm={12} lg={6}>
                <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.02s' }}>
                    <Statistic
                        title="Tổng tài nguyên"
                        value={resources.length}
                        prefix={<AppstoreOutlined />}
                        styles={{ content: { color: '#667eea' } }}
                    />
                    <Progress percent={Math.min(resources.length * 10, 100)} showInfo={false} strokeColor="#667eea" />
                    <Text type="secondary">Sẵn sàng phục vụ đặt lịch</Text>
                </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
                <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.08s' }}>
                    <Statistic
                        title="Tổng đơn đặt lịch"
                        value={bookings.length}
                        prefix={<ShoppingCartOutlined />}
                        styles={{ content: { color: '#1677ff' } }}
                    />
                    <Progress percent={Math.min(bookings.length * 5, 100)} showInfo={false} strokeColor="#1677ff" />
                    <Text type="secondary">
                        {bookings.filter(b => b.status === 'COMPLETED').length} đơn hoàn thành
                    </Text>
                </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
                <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.14s' }}>
                    <Statistic
                        title={
                            <span>
                                Doanh thu thực tế&nbsp;
                                <Tooltip title={`Hóa đơn PAID: ${paidRevenue.toLocaleString('vi-VN')}đ${retainFee > 0 ? ` + Cọc giữ lại: ${retainFee.toLocaleString('vi-VN')}đ` : ''}`}>
                                    <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 13 }} />
                                </Tooltip>
                            </span>
                        }
                        value={totalRevenue}
                        prefix={<DollarOutlined />}
                        suffix="đ"
                        formatter={v => Number(v).toLocaleString('vi-VN')}
                        styles={{ content: { color: '#52c41a' } }}
                    />
                    <Progress percent={75} showInfo={false} strokeColor="#52c41a" />
                    <Text type="secondary">
                        {paidInvoices.length} hóa đơn thanh toán
                        {retainFee > 0 && (
                            <> · <Text strong style={{ color: '#ff4d4f', fontSize: 12 }}>+{retainFee.toLocaleString('vi-VN')}đ cọc</Text></>
                        )}
                    </Text>
                </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
                <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.20s' }}>
                    <Statistic
                        title={
                            <span>
                                Chờ thu tiền&nbsp;
                                <Tooltip title="Hóa đơn đã ISSUED nhưng chưa PAID">
                                    <ClockCircleOutlined style={{ color: '#faad14', fontSize: 13 }} />
                                </Tooltip>
                            </span>
                        }
                        value={pendingRevenue}
                        prefix={<WalletOutlined />}
                        suffix="đ"
                        formatter={v => Number(v).toLocaleString('vi-VN')}
                        styles={{ content: { color: '#faad14' } }}
                    />
                    <Progress percent={0} showInfo={false} strokeColor="#faad14" />
                    <Text type="secondary">
                        {invoices.filter(inv => inv.status === 'ISSUED').length} hóa đơn chưa thanh toán
                    </Text>
                </Card>
            </Col>
            <Col xs={24} sm={12} lg={6}>
                <Card className="stat-card dashboard-motion" style={{ animationDelay: '0.26s', borderLeft: '3px solid #ff4d4f' }}>
                    <Statistic
                        title={
                            <span>
                                Hóa đơn đã hủy&nbsp;
                                <Tooltip title="Tổng hóa đơn bị hủy (CANCELLED/VOID) – tiền cọc giữ lại vẫn được ghi nhận doanh thu">
                                    <ExclamationCircleOutlined style={{ color: '#ff4d4f', fontSize: 13 }} />
                                </Tooltip>
                            </span>
                        }
                        value={cancelledStats.count}
                        prefix={<CloseCircleOutlined />}
                        suffix="đơn"
                        styles={{ content: { color: '#ff4d4f' } }}
                    />
                    <Progress
                        percent={invoices.length > 0 ? Math.round(cancelledStats.count / invoices.length * 100) : 0}
                        showInfo={false}
                        strokeColor="#ff4d4f"
                    />
                    <Text type="secondary">
                        Giữ cọc:&nbsp;
                        <Text strong style={{ color: '#ff4d4f' }}>
                            {cancelledStats.totalRetain.toLocaleString('vi-VN')}đ
                        </Text>
                        &nbsp;· Hoàn:&nbsp;
                        <Text strong style={{ color: '#1677ff' }}>
                            {cancelledStats.totalRefund.toLocaleString('vi-VN')}đ
                        </Text>
                    </Text>
                </Card>
            </Col>
        </Row>
    );

    /* ── Tab 1: Tổng quan ─────────────────────────────────────────────── */
    const TabOverview = (
        <Row gutter={[24, 24]} style={{ marginTop: 4 }}>
            <Col xs={24} lg={10}>
                <Card title="Phân bố trạng thái booking" className="resource-card dashboard-motion" style={{ animationDelay: '0.10s' }}>
                    <div className="status-pie-wrap">
                        <div className="status-pie-chart" style={{ background: statusPieGradient }}>
                            <div className="status-pie-center">
                                <Text strong>{bookings.length}</Text>
                                <Text type="secondary" style={{ fontSize: 12 }}>booking</Text>
                            </div>
                        </div>
                        <div className="status-legend">
                            {statusSummary.map(item => (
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
                <Card
                    className="table-card dashboard-motion"
                    style={{ animationDelay: '0.16s' }}
                    title={<span><RiseOutlined style={{ marginRight: 8, color: '#722ed1' }} />Xu hướng doanh thu 7 ngày gần nhất</span>}
                >
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 90, marginBottom: 12 }}>
                        {trend7.map(day => {
                            const pct = trend7Max > 0 ? (day.value / trend7Max) * 100 : 0;
                            const isToday = day.label === dayjs().format('DD/MM');
                            return (
                                <Tooltip key={day.label} title={`${day.label}: ${fmt(day.value)}`}>
                                    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                                        <div style={{
                                            width: '100%',
                                            height: Math.max(pct * 0.74, day.value > 0 ? 6 : 3),
                                            maxHeight: 72,
                                            background: isToday ? 'linear-gradient(180deg,#1677ff,#69b1ff)' : day.value > 0 ? 'linear-gradient(180deg,#52c41a,#95de64)' : '#f0f0f0',
                                            borderRadius: '4px 4px 0 0',
                                            transition: 'height .3s ease',
                                        }} />
                                        <Text style={{ fontSize: 9, color: isToday ? '#1677ff' : '#8c8c8c', fontWeight: isToday ? 700 : 400 }}>
                                            {day.label}
                                        </Text>
                                    </div>
                                </Tooltip>
                            );
                        })}
                    </div>
                    <Divider style={{ margin: '8px 0' }} />
                    <div style={{ background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: 8, padding: '8px 12px' }}>
                        <Text style={{ fontSize: 12, color: '#389e0d' }}>
                            <CheckCircleOutlined style={{ marginRight: 6 }} />
                            Doanh thu được ghi nhận từ <strong>hóa đơn đã THANH TOÁN</strong>.
                            Booking CONFIRMED là dự kiến, chưa tính vào doanh thu.
                        </Text>
                    </div>
                </Card>
            </Col>
        </Row>
    );

    /* ── Tab 2: Doanh thu (theo bộ lọc) ──────────────────────────────── */
    const TabRevenue = (
        <>
            {TimeFilterBar}
            <Row gutter={[24, 24]}>
                {/* Tổng quan doanh thu trong kỳ */}
                <Col xs={24} lg={14}>
                    <Card
                        className="table-card dashboard-motion"
                        title={
                            <span>
                                <CalendarOutlined style={{ marginRight: 8, color: '#1677ff' }} />
                                Phân tích doanh thu theo nguồn
                            </span>
                        }
                    >
                        {/* Thẻ tổng */}
                        <div style={{ textAlign: 'center', padding: '12px 0 16px', borderRadius: 10, background: '#f0f9eb', marginBottom: 16 }}>
                            <Title level={3} style={{ color: '#52c41a', margin: 0 }}>{fmt(totalRevenue)}</Title>
                            <Text type="secondary">
                                Tổng doanh thu ({invoiceCount} hóa đơn đã thanh toán
                                {retainFee > 0 && ` + ${cancelledStats.count} đơn hủy có giữ cọc`})
                            </Text>
                            {avgPerInvoice > 0 && (
                                <div><Text type="secondary" style={{ fontSize: 12 }}>Trung bình/hóa đơn: {fmt(avgPerInvoice)}</Text></div>
                            )}
                            {retainFee > 0 && (
                                <div style={{ marginTop: 6 }}>
                                    <Tag color="green">Đã thanh toán: {fmt(paidRevenue)}</Tag>
                                    <Tag color="red">Cọc giữ lại: {fmt(retainFee)}</Tag>
                                </div>
                            )}
                        </div>

                        {/* Breakdown */}
                        {[
                            { label: 'Phí đặt lịch / dịch vụ', value: serviceFee, color: '#1677ff', icon: <CalendarOutlined />, desc: 'Giá thuê tài nguyên × thời gian' },
                            { label: 'Phụ phí', value: surchargeFee, color: '#fa8c16', icon: <TagsOutlined />, desc: 'Phụ phí hệ thống + phụ phí tùy chọn' },
                            { label: 'Vật tư & bán thêm', value: materialFee, color: '#722ed1', icon: <ContainerOutlined />, desc: 'Vật tư theo loại tài nguyên + vật tư độc lập' },
                            ...(retainFee > 0 ? [{ label: 'Phí hủy / cọc giữ lại', value: retainFee, color: '#ff4d4f', icon: <CloseCircleOutlined />, desc: `Tiền cọc giữ lại từ ${cancelledStats.count} đơn hủy` }] : []),
                            ...(discountTotal > 0 ? [{ label: 'Giảm giá', value: -discountTotal, color: '#999', icon: <TagsOutlined />, desc: 'Tổng giảm giá đã áp dụng' }] : []),
                        ].map(({ label, value, color, icon, desc }) => {
                            const pct = totalRevenue > 0 ? Math.abs(Math.round(value / totalRevenue * 100)) : 0;
                            return (
                                <div key={label} style={{ marginBottom: 14 }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                                        <Space size={6}>
                                            <span style={{ color }}>{icon}</span>
                                            <Text strong>{label}</Text>
                                            <Tooltip title={desc}>
                                                <Text type="secondary" style={{ fontSize: 11 }}>(i)</Text>
                                            </Tooltip>
                                        </Space>
                                        <Space>
                                            <Text strong style={{ color }}>{fmt(Math.abs(value))}</Text>
                                            <Tag color={value >= 0 ? 'blue' : 'red'} style={{ fontSize: 11 }}>{pct}%</Tag>
                                        </Space>
                                    </div>
                                    <Progress
                                        percent={pct}
                                        showInfo={false}
                                        strokeColor={color}
                                        trailColor={`${color}20`}
                                    />
                                </div>
                            );
                        })}
                    </Card>
                </Col>

                {/* Top 5 resource */}
                <Col xs={24} lg={10}>
                    <Card
                        className="table-card dashboard-motion"
                        title={<span><TrophyOutlined style={{ marginRight: 8, color: '#fa8c16' }} />Top tài nguyên doanh thu cao nhất</span>}
                        style={{ marginBottom: 16 }}
                    >
                        {top5Resources.length === 0 ? (
                            <Text type="secondary">Chưa có doanh thu trong kỳ này.</Text>
                        ) : (
                            <div className="revenue-bars">
                                {top5Resources.map((item, idx) => (
                                    <div key={item.name} className="revenue-row">
                                        <div className="revenue-labels">
                                            <Text strong>
                                                <span style={{ color: ['#fa8c16', '#722ed1', '#1677ff', '#52c41a', '#13c2c2'][idx], marginRight: 6 }}>#{idx + 1}</span>
                                                {item.name}
                                            </Text>
                                            <Text strong style={{ color: '#52c41a' }}>{fmt(item.revenue)}</Text>
                                        </div>
                                        <div className="revenue-track">
                                            <div className="revenue-fill" style={{
                                                width: `${Math.max(item.percent, 3)}%`,
                                                background: `linear-gradient(90deg,${['#fa8c16', '#722ed1', '#1677ff', '#52c41a', '#13c2c2'][idx]}cc,${['#fa8c16', '#722ed1', '#1677ff', '#52c41a', '#13c2c2'][idx]}55)`,
                                            }} />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </Card>

                    {/* Hóa đơn chưa thanh toán */}
                    <Card
                        size="small"
                        style={{ border: '1px solid #ffe7ba', background: '#fffbe6' }}
                        title={<span><WalletOutlined style={{ color: '#fa8c16', marginRight: 6 }} />Chờ thu tiền</span>}
                    >
                        <Statistic
                            value={pendingRevenue}
                            suffix="đ"
                            formatter={v => Number(v).toLocaleString('vi-VN')}
                            valueStyle={{ color: '#fa8c16', fontSize: 20 }}
                        />
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {invoices.filter(i => i.status === 'ISSUED').length} hóa đơn đã xuất, chưa thanh toán
                        </Text>
                    </Card>
                </Col>
            </Row>
        </>
    );

    /* ── Tab 3: Báo cáo chi tiết ─────────────────────────────────────── */
    const TabReport = (
        <>
            {TimeFilterBar}

            {/* Tóm tắt hóa đơn đã hủy */}
            {cancelledStats.count > 0 && (
                <Card
                    size="small"
                    className="dashboard-motion"
                    style={{ marginBottom: 16, borderLeft: '3px solid #ff4d4f', background: '#fff2f0' }}
                >
                    <Row gutter={[16, 8]} align="middle">
                        <Col flex="auto">
                            <Space>
                                <CloseCircleOutlined style={{ color: '#ff4d4f', fontSize: 16 }} />
                                <Text strong style={{ color: '#cf1322' }}>
                                    Ghi nhận {cancelledStats.count} hóa đơn đã hủy trong kỳ
                                </Text>
                            </Space>
                        </Col>
                        <Col>
                            <Space size={20}>
                                <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#ff4d4f' }}>
                                        {cancelledStats.totalAmount.toLocaleString('vi-VN')}đ
                                    </div>
                                    <Text type="secondary" style={{ fontSize: 11 }}>Giá trị hóa đơn</Text>
                                </div>
                                <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#ff4d4f' }}>
                                        {cancelledStats.totalRetain.toLocaleString('vi-VN')}đ
                                    </div>
                                    <Text type="secondary" style={{ fontSize: 11 }}>Cọc giữ lại</Text>
                                </div>
                                <div style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: 13, fontWeight: 700, color: '#1677ff' }}>
                                        {cancelledStats.totalRefund.toLocaleString('vi-VN')}đ
                                    </div>
                                    <Text type="secondary" style={{ fontSize: 11 }}>Đã hoàn khách</Text>
                                </div>
                            </Space>
                        </Col>
                    </Row>
                </Card>
            )}

            <Card
                className="table-card dashboard-motion"
                title={
                    <Space>
                        <FileTextOutlined style={{ color: '#1677ff' }} />
                        <span>Chi tiết hóa đơn (đã thanh toán + đã hủy)</span>
                    </Space>
                }
                extra={
                    <Space>
                        <Descriptions size="small" column={3} style={{ marginBottom: 0 }}>
                            <Descriptions.Item label="Phí DV"><Text style={{ color: '#1677ff' }}>{fmt(serviceFee)}</Text></Descriptions.Item>
                            <Descriptions.Item label="Phụ phí"><Text style={{ color: '#fa8c16' }}>{fmt(surchargeFee)}</Text></Descriptions.Item>
                            <Descriptions.Item label="Vật tư"><Text style={{ color: '#722ed1' }}>{fmt(materialFee)}</Text></Descriptions.Item>
                        </Descriptions>
                        <Tag color="green" style={{ fontSize: 13, padding: '2px 10px' }}>Thanh toán: {fmt(totalRevenue)}</Tag>
                        {cancelledStats.totalRetain > 0 && (
                            <Tag color="red" style={{ fontSize: 13, padding: '2px 10px' }}>
                                Cọc giữ: {cancelledStats.totalRetain.toLocaleString('vi-VN')}đ
                            </Tag>
                        )}
                    </Space>
                }
            >
                <Table
                    columns={reportColumns}
                    dataSource={reportRows}
                    rowKey="key"
                    pagination={{ pageSize: 15, size: 'small' }}
                    size="small"
                    rowClassName={row => ['CANCELLED', 'VOID'].includes(row.status) ? 'row-cancelled' : ''}
                    summary={pageData => {
                        const paid = pageData.filter(r => !['CANCELLED', 'VOID'].includes(r.status));
                        const cancelled = pageData.filter(r => ['CANCELLED', 'VOID'].includes(r.status));
                        const pageTotal = paid.reduce((s, r) => s + r.total, 0);
                        const pageSvc = paid.reduce((s, r) => s + r.serviceFee, 0);
                        const pageSur = paid.reduce((s, r) => s + r.surchargeFee, 0);
                        const pageMat = paid.reduce((s, r) => s + r.materialFee, 0);
                        const pageRetain = cancelled.reduce((s, r) => s + r.retainAmount, 0);
                        return (
                            <Table.Summary.Row style={{ background: '#fafafa', fontWeight: 700 }}>
                                <Table.Summary.Cell index={0} colSpan={3}><Text strong>Tổng trang này</Text></Table.Summary.Cell>
                                <Table.Summary.Cell index={3} align="right"><Text style={{ color: '#1677ff' }}>{Number(pageSvc).toLocaleString('vi-VN')}đ</Text></Table.Summary.Cell>
                                <Table.Summary.Cell index={4} align="right"><Text style={{ color: '#fa8c16' }}>{Number(pageSur).toLocaleString('vi-VN')}đ</Text></Table.Summary.Cell>
                                <Table.Summary.Cell index={5} align="right"><Text style={{ color: '#722ed1' }}>{Number(pageMat).toLocaleString('vi-VN')}đ</Text></Table.Summary.Cell>
                                <Table.Summary.Cell index={6} align="right"><Text strong style={{ color: '#52c41a' }}>{Number(pageTotal).toLocaleString('vi-VN')}đ</Text></Table.Summary.Cell>
                                <Table.Summary.Cell index={7} align="right">
                                    {pageRetain > 0 && <Text strong style={{ color: '#ff4d4f' }}>{Number(pageRetain).toLocaleString('vi-VN')}đ</Text>}
                                </Table.Summary.Cell>
                                <Table.Summary.Cell index={8} />
                            </Table.Summary.Row>
                        );
                    }}
                />
            </Card>
        </>
    );

    /* ── Tab 4: Đặt lịch ─────────────────────────────────────────────── */
    const TabBookings = (
        <Row gutter={[24, 24]} style={{ marginTop: 4 }}>
            <Col xs={24}>
                <Card
                    className="table-card dashboard-motion"
                    title="Đơn đặt lịch gần đây"
                    extra={<Text type="secondary" style={{ fontSize: 12 }}>Xanh = đã hoàn thành</Text>}
                >
                    <Table
                        columns={bookingColumns}
                        dataSource={bookingsWithResource.slice(0, 20)}
                        rowKey="id"
                        pagination={{ pageSize: 10, size: 'small' }}
                        size="small"
                        rowClassName={record => record.status === 'COMPLETED' ? 'row-completed' : ''}
                    />
                </Card>
            </Col>
        </Row>
    );

    const tabItems = [
        { key: 'overview', label: <span><PieChartOutlined />Tổng quan</span>, children: TabOverview },
        { key: 'revenue', label: <span><BarChartOutlined />Doanh thu</span>, children: TabRevenue },
        { key: 'report', label: <span><FileTextOutlined />Báo cáo chi tiết</span>, children: TabReport },
        { key: 'bookings', label: <span><UnorderedListOutlined />Đặt lịch</span>, children: TabBookings },
    ];

    return (
        <div className="dashboard-container">
            {/* Hero banner */}
            <div className={`dashboard-hero ${isAdmin ? 'hero-admin' : 'hero-user'}`}>
                <div className="hero-content">
                    <div className="hero-badge">
                        {isAdmin ? <CrownOutlined /> : <UserOutlined />}
                        <span>{isAdmin ? 'Không gian quản trị' : 'Không gian người dùng'}</span>
                    </div>
                    <h2>Xin chào, {currentUser?.fullName || 'bạn'}</h2>
                    <p>
                        {isAdmin
                            ? 'Theo dõi vận hành hệ thống, tối ưu lịch đặt và doanh thu theo thời gian thực.'
                            : 'Theo dõi lịch hẹn cá nhân, trạng thái booking và các ưu đãi phù hợp với bạn.'}
                    </p>
                </div>
                <div className="hero-orb hero-orb-1" />
                <div className="hero-orb hero-orb-2" />
            </div>

            {/* 4 thẻ KPI – luôn hiển thị */}
            {StatCards}

            {/* Nội dung tab */}
            <div style={{ marginTop: 24 }}>
                <Tabs
                    defaultActiveKey="overview"
                    size="middle"
                    className="dashboard-tabs"
                    items={tabItems}
                />
            </div>
        </div>
    );
};

export default Dashboard;
