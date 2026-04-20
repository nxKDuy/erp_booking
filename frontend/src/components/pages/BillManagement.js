import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    Table, Card, Button, Modal, Tag, Typography, Row, Col, Divider,
    Input, DatePicker, Space, Statistic, Form,
    Select, InputNumber, message, Alert, Popconfirm, Segmented, Spin,
    Radio, Checkbox,
} from 'antd';
import {
    PrinterOutlined, SearchOutlined, ReloadOutlined, FileTextOutlined,
    CheckCircleOutlined, PlusOutlined, CreditCardOutlined,
    DeleteOutlined, AppstoreOutlined, EditOutlined,
    QrcodeOutlined, MailOutlined, ClockCircleOutlined,
} from '@ant-design/icons';
import { appendPaymentNotificationStore } from '../../utils/paymentNotifications';
import {
    BILL_NAV_EVENT,
    BILL_NAV_STORAGE_KEY,
    BOOKING_DOMAIN_SYNC_EVENT,
    dispatchBookingDomainSync,
} from '../../utils/bookingCrossModule';
import { invoiceAPI, materialAPI, materialCategoryAPI, paymentAPI, getUser } from '../../services/api';
import dayjs from 'dayjs';

const { Text, Title } = Typography;
const { RangePicker } = DatePicker;
const { Option } = Select;
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';
const BILL_PAGE_CACHE_KEY = 'booking.invoice.cache.v1';
const BILL_PAGE_CACHE_TTL_MS = 60 * 1000;

let billPageMemoryCache = { timestamp: 0, data: [] };

const writeBillPageCache = (invoices) => {
    const snapshot = {
        timestamp: Date.now(),
        data: Array.isArray(invoices) ? invoices : [],
    };
    billPageMemoryCache = snapshot;
    try {
        sessionStorage.setItem(BILL_PAGE_CACHE_KEY, JSON.stringify(snapshot));
    } catch {
        // ignore
    }
};

const readBillPageCache = () => {
    if (Array.isArray(billPageMemoryCache?.data) && billPageMemoryCache.timestamp) {
        return billPageMemoryCache;
    }
    try {
        const raw = sessionStorage.getItem(BILL_PAGE_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed?.data)) return null;
        billPageMemoryCache = parsed;
        return parsed;
    } catch {
        return null;
    }
};
const toAbsoluteAssetUrl = (url) => {
    if (!url) return null;
    const s = String(url).trim().replace(/\\+/g, '/');
    if (/^https?:\/\//i.test(s)) return s;
    return `${API_BASE_URL}${s.startsWith('/') ? '' : '/'}${s}`;
};

// =====================================================================
// Helpers
// =====================================================================

const STATUS_CONFIG = {
    DRAFT: { label: 'Ước tính', color: 'default' },
    ISSUED: { label: 'Chờ thanh toán', color: 'warning' },
    PAID: { label: 'Đã thanh toán', color: 'success' },
    CANCELLED: { label: 'Đã hủy (có cọc)', color: 'error' },
    VOID: { label: 'Đã hủy', color: 'default' },
};

const ITEM_TYPE_CONFIG = {
    SERVICE: { label: 'Phí dịch vụ', color: '#1677ff', bg: '#e6f4ff' },
    MATERIAL: { label: 'Vật tư (tự động)', color: '#722ed1', bg: '#f9f0ff' },
    EXTRA: { label: 'Vật tư/DV ngoài', color: '#08979c', bg: '#e6fffb' },
    SURCHARGE: { label: 'Phụ phí', color: '#fa8c16', bg: '#fff7e6' },
    DISCOUNT: { label: 'Giảm giá', color: '#f5222d', bg: '#fff1f0' },
    DEPOSIT: { label: 'Tiền cọc', color: '#13c2c2', bg: '#e6fffb' },
    PENALTY: { label: 'Phí hủy', color: '#a8071a', bg: '#fff1f0' },
};

const fmtMoney = (v) => Number(v || 0).toLocaleString('vi-VN') + 'đ';

// Phụ phí hệ thống (Decorator Pattern - các loại phí có sẵn)
const SYSTEM_SURCHARGES = [
    { key: 'VAT', label: 'Thuế VAT 10%', pct: 10, fixed: null, description: 'Áp dụng 10% trên tổng phí dịch vụ' },
    { key: 'ServiceFee', label: 'Phí dịch vụ 5%', pct: 5, fixed: null, description: 'Phí vận hành dịch vụ' },
    { key: 'PeakHour', label: 'Giờ cao điểm +20%', pct: 20, fixed: null, description: 'Phụ thu giờ cao điểm' },
    { key: 'Holiday', label: 'Ngày lễ / Cuối tuần +30%', pct: 30, fixed: null, description: 'Phụ thu ngày lễ, cuối tuần' },
    { key: 'Custom', label: 'Tùy chỉnh...', pct: null, fixed: null, description: '' },
];

// =====================================================================
// BillPrintView – nội dung hóa đơn để hiện thị và in
// =====================================================================

const BillPrintView = ({ invoice, showStaffAudit }) => {
    if (!invoice) return null;

    const issueDate = dayjs(invoice.updatedAt || invoice.createdAt);
    const lineItems = invoice.lineItems || [];

    // Nhóm theo itemType
    const groupedItems = lineItems.reduce((acc, item) => {
        const t = item.itemType || 'OTHER';
        if (!acc[t]) acc[t] = [];
        acc[t].push(item);
        return acc;
    }, {});

    const renderGroup = (type, items) => {
        const cfg = ITEM_TYPE_CONFIG[type] || { label: type, color: '#666', bg: '#f5f5f5' };
        const groupTotal = items.reduce((s, it) => s + Number(it.subtotal || 0), 0);
        return (
            <React.Fragment key={type}>
                <tr>
                    <td colSpan={4} style={{
                        background: cfg.bg,
                        borderLeft: `3px solid ${cfg.color}`,
                        padding: '5px 10px',
                    }}>
                        <Text strong style={{ fontSize: 12, color: cfg.color }}>{cfg.label.toUpperCase()}</Text>
                    </td>
                </tr>
                {items.map((item, i) => (
                    <tr key={i}>
                        <td style={{ padding: '4px 10px 4px 16px', fontSize: 13 }}>{item.name}</td>
                        <td style={{ padding: '4px 8px', fontSize: 12, color: '#666', textAlign: 'center' }}>
                            {item.quantity && item.unit ? `${item.quantity} ${item.unit}` : ''}
                        </td>
                        <td style={{ padding: '4px 8px', fontSize: 12, color: '#888', textAlign: 'right' }}>
                            {item.unitPrice && Number(item.unitPrice) > 0 ? fmtMoney(item.unitPrice) : ''}
                        </td>
                        <td style={{ padding: '4px 10px', fontSize: 13, textAlign: 'right', fontWeight: 600, color: cfg.color }}>
                            {item.amountText || (Number(item.subtotal || 0) >= 0
                                ? `+${fmtMoney(item.subtotal)}`
                                : fmtMoney(item.subtotal))}
                        </td>
                    </tr>
                ))}
                <tr>
                    <td colSpan={3} style={{ padding: '2px 10px', textAlign: 'right', fontSize: 12, color: '#888' }}>
                        Cộng nhóm:
                    </td>
                    <td style={{ padding: '2px 10px', fontWeight: 700, textAlign: 'right', color: cfg.color }}>
                        {fmtMoney(groupTotal)}
                    </td>
                </tr>
            </React.Fragment>
        );
    };

    const ORDER = ['SERVICE', 'MATERIAL', 'EXTRA', 'DISCOUNT', 'SURCHARGE', 'DEPOSIT', 'PENALTY'];

    return (
        <div id="bill-print-area" style={{ fontFamily: 'Arial, sans-serif', maxWidth: 700, margin: '0 auto' }}>
            {/* Tiêu đề */}
            <div style={{ textAlign: 'center', marginBottom: 20, borderBottom: '2px solid #1677ff', paddingBottom: 12 }}>
                <Title level={4} style={{ margin: 0, color: '#1677ff', letterSpacing: 2 }}>
                    HÓA ĐƠN DỊCH VỤ
                </Title>
                <Text type="secondary" style={{ fontSize: 12 }}>SERVICE INVOICE</Text>
            </div>

            {/* Thông tin hóa đơn và khách */}
            <Row gutter={16} style={{ marginBottom: 16 }}>
                <Col span={12}>
                    <div style={{ background: '#f8f9fa', borderRadius: 6, padding: '10px 14px', height: '100%' }}>
                        <Text strong style={{ fontSize: 11, color: '#888', display: 'block', marginBottom: 5, textTransform: 'uppercase' }}>
                            Thông tin hóa đơn
                        </Text>
                        {[
                            ['Mã hóa đơn', <Text strong style={{ color: '#1677ff', fontFamily: 'monospace' }}>{invoice.invoiceNumber}</Text>],
                            ['Ngày xuất', issueDate.format('DD/MM/YYYY HH:mm')],
                            ['Trạng thái', <Tag color={(STATUS_CONFIG[invoice.status] || {}).color}>{(STATUS_CONFIG[invoice.status] || {}).label || invoice.status}</Tag>],
                            ...(showStaffAudit && invoice.lastHandledByDisplayName
                                ? [['Xử lý bởi', <Tag color="geekblue">{invoice.lastHandledByDisplayName}</Tag>]]
                                : []),
                        ].map(([k, v]) => (
                            <div key={k} style={{ display: 'flex', gap: 6, marginBottom: 3 }}>
                                <Text style={{ fontSize: 12, color: '#888', minWidth: 90 }}>{k}:</Text>
                                <Text style={{ fontSize: 12 }}>{v}</Text>
                            </div>
                        ))}
                    </div>
                </Col>
                <Col span={12}>
                    <div style={{ background: '#f8f9fa', borderRadius: 6, padding: '10px 14px', height: '100%' }}>
                        <Text strong style={{ fontSize: 11, color: '#888', display: 'block', marginBottom: 5, textTransform: 'uppercase' }}>
                            Thông tin khách hàng
                        </Text>
                        {[
                            ['Họ tên', invoice.customerName || '-'],
                            ['SĐT', invoice.customerPhone || '-'],
                            ['Email', invoice.customerEmail || '-'],
                        ].map(([k, v]) => (
                            <div key={k} style={{ display: 'flex', gap: 6, marginBottom: 3 }}>
                                <Text style={{ fontSize: 12, color: '#888', minWidth: 50 }}>{k}:</Text>
                                <Text strong style={{ fontSize: 12 }}>{v}</Text>
                            </div>
                        ))}
                    </div>
                </Col>
            </Row>

            {/* Thông tin dịch vụ */}
            <div style={{ background: '#e6f4ff', borderRadius: 6, padding: '8px 14px', marginBottom: 14 }}>
                <Row gutter={12}>
                    <Col span={12}>
                        <Text style={{ fontSize: 12, color: '#888' }}>Tài nguyên: </Text>
                        <Text strong style={{ fontSize: 13 }}>{invoice.resourceName || '-'}</Text>
                    </Col>
                    <Col span={12}>
                        <Text style={{ fontSize: 12, color: '#888' }}>Chiến lược giá: </Text>
                        <Text style={{ fontSize: 13 }}>
                            {invoice.pricingStrategy === 'HOURLY' ? 'Theo giờ'
                                : invoice.pricingStrategy === 'DAILY' ? 'Theo ngày'
                                    : invoice.pricingStrategy || '-'}
                        </Text>
                    </Col>
                    <Col span={12} style={{ marginTop: 3 }}>
                        <Text style={{ fontSize: 12, color: '#888' }}>Bắt đầu: </Text>
                        <Text style={{ fontSize: 13 }}>{invoice.startTime ? dayjs(invoice.startTime).format('DD/MM/YYYY HH:mm') : '-'}</Text>
                    </Col>
                    <Col span={12} style={{ marginTop: 3 }}>
                        <Text style={{ fontSize: 12, color: '#888' }}>Kết thúc: </Text>
                        <Text style={{ fontSize: 13 }}>{invoice.endTime ? dayjs(invoice.endTime).format('DD/MM/YYYY HH:mm') : '-'}</Text>
                    </Col>
                </Row>
            </div>

            {/* Bảng chi tiết */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 10, fontSize: 13 }}>
                <thead>
                    <tr style={{ background: '#1677ff', color: '#fff' }}>
                        {['Nội dung', 'SL/Đơn vị', 'Đơn giá', 'Thành tiền'].map(h => (
                            <th key={h} style={{ padding: '7px 10px', textAlign: h === 'Thành tiền' ? 'right' : 'left', fontWeight: 600 }}>{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {ORDER.filter(t => groupedItems[t]?.length > 0).map(t => renderGroup(t, groupedItems[t]))}
                    <tr><td colSpan={4}><Divider style={{ margin: '6px 0' }} /></td></tr>
                    <tr>
                        <td colSpan={3} style={{ padding: '8px 10px' }}>
                            <Text strong style={{ fontSize: 15 }}>TỔNG THANH TOÁN</Text>
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                            <Text strong style={{ fontSize: 20, color: '#52c41a' }}>
                                {fmtMoney(invoice.totalAmount)}
                            </Text>
                        </td>
                    </tr>
                    {invoice.depositAmount > 0 && (
                        <>
                            <tr>
                                <td colSpan={3} style={{ padding: '2px 10px', textAlign: 'right', fontSize: 12, color: '#888' }}>
                                    Đã cọc:
                                </td>
                                <td style={{ padding: '2px 10px', textAlign: 'right', fontSize: 13, color: '#13c2c2', fontWeight: 600 }}>
                                    -{fmtMoney(invoice.depositAmount)}
                                </td>
                            </tr>
                            <tr>
                                <td colSpan={3} style={{ padding: '2px 10px 8px', textAlign: 'right', fontSize: 12, color: '#888' }}>
                                    Còn lại:
                                </td>
                                <td style={{ padding: '2px 10px 8px', textAlign: 'right', fontSize: 14, color: '#fa8c16', fontWeight: 700 }}>
                                    {fmtMoney(invoice.remainingAmount)}
                                </td>
                            </tr>
                        </>
                    )}
                </tbody>
            </table>

            {/* Ghi chú */}
            {invoice.notes && (
                <div style={{ background: '#fffbe6', border: '1px solid #ffe58f', borderRadius: 6, padding: '8px 12px', marginBottom: 10 }}>
                    <Text strong style={{ fontSize: 12, color: '#d46b08' }}>Ghi chú: </Text>
                    <Text style={{ fontSize: 12, whiteSpace: 'pre-line' }}>{invoice.notes}</Text>
                </div>
            )}

            {/* Thông tin hủy */}
            {['CANCELLED', 'VOID'].includes(invoice.status) && (
                <div style={{ background: '#fff2f0', border: '1px solid #ffccc7', borderRadius: 8, padding: '12px 16px', marginBottom: 12 }}>
                    <Text strong style={{ color: '#cf1322', display: 'block', marginBottom: 6 }}>
                        Hóa đơn bị hủy {invoice.cancelledAt ? `– ${dayjs(invoice.cancelledAt).format('DD/MM/YYYY HH:mm')}` : ''}
                    </Text>
                    {[
                        ['Tiền cọc ghi nhận', invoice.depositAmount > 0 ? `${Number(invoice.depositAmount).toLocaleString('vi-VN')}đ` : 'Không có cọc'],
                        ['Giữ lại (phí hủy)', invoice.depositAmount > 0 && invoice.refundAmount != null
                            ? `${Math.max(Number(invoice.depositAmount) - Number(invoice.refundAmount), 0).toLocaleString('vi-VN')}đ`
                            : '—'],
                        ['Hoàn lại khách', invoice.refundAmount > 0 ? `${Number(invoice.refundAmount).toLocaleString('vi-VN')}đ` : '0đ'],
                    ].map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 2 }}>
                            <Text type="secondary">{k}:</Text>
                            <Text strong style={{ color: k === 'Hoàn lại khách' ? '#1677ff' : undefined }}>{v}</Text>
                        </div>
                    ))}
                </div>
            )}

            {/* Chân trang */}
            <div style={{ textAlign: 'center', borderTop: '1px solid #f0f0f0', paddingTop: 10 }}>
                <Text type="secondary" style={{ fontSize: 11 }}>
                    Cảm ơn quý khách đã sử dụng dịch vụ. Hóa đơn được xuất ngày {issueDate.format('DD/MM/YYYY')}.
                </Text>
            </div>
        </div>
    );
};

// =====================================================================
// MaterialPickerGrid – chọn vật tư dạng card grid có ảnh, tên, giá, phân danh mục
// =====================================================================

const MaterialPickerGrid = ({ materials, categories, loading, selectedId, onSelect }) => {
    const [activeCat, setActiveCat] = useState('all');
    const [search, setSearch] = useState('');

    const filtered = useMemo(() => {
        let list = materials.filter(m => m.status !== 'INACTIVE');
        if (activeCat !== 'all') {
            list = list.filter(m => m.materialCategoryId === activeCat);
        }
        if (search.trim()) {
            const q = search.toLowerCase();
            list = list.filter(m => m.name?.toLowerCase().includes(q));
        }
        return list;
    }, [materials, activeCat, search]);

    const catTabs = [
        { key: 'all', label: 'Tất cả' },
        ...categories.map(c => ({
            key: c.id,
            label: <span style={{ color: c.color }}>{c.icon} {c.name}</span>,
        })),
        { key: '__none', label: 'Chưa phân loại' },
    ];

    // Hiển thị tab "Chưa phân loại" chỉ khi có vật tư chưa có danh mục
    const hasMatsNoCat = materials.some(m => !m.materialCategoryId);

    return (
        <div>
            {/* Thanh tìm kiếm */}
            <Input
                prefix={<SearchOutlined />}
                placeholder="Tìm tên vật tư..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                allowClear
                style={{ marginBottom: 10 }}
            />

            {/* Tab danh mục */}
            {categories.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {catTabs
                        .filter(t => t.key !== '__none' || hasMatsNoCat)
                        .map(t => (
                            <Button
                                key={t.key}
                                size="small"
                                type={activeCat === t.key ? 'primary' : 'default'}
                                onClick={() => setActiveCat(t.key)}
                                style={{ borderRadius: 20 }}
                            >
                                {t.label}
                            </Button>
                        ))}
                </div>
            )}

            {/* Grid card vật tư */}
            {loading ? (
                <div style={{ textAlign: 'center', padding: 32 }}><Spin /></div>
            ) : filtered.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 24, color: '#999', fontSize: 13 }}>
                    Không có vật tư nào phù hợp
                </div>
            ) : (
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                    gap: 10,
                    maxHeight: 340,
                    overflowY: 'auto',
                    paddingRight: 4,
                }}>
                    {filtered.map(mat => {
                        const isSelected = String(mat.id) === String(selectedId);
                        const imgUrl = toAbsoluteAssetUrl(mat.imageUrl);
                        const catColor = categories.find(c => c.id === mat.materialCategoryId)?.color;
                        return (
                            <div
                                key={mat.id}
                                onClick={() => onSelect(mat)}
                                style={{
                                    border: `2px solid ${isSelected ? '#1677ff' : '#f0f0f0'}`,
                                    background: isSelected ? '#e6f4ff' : '#fff',
                                    borderRadius: 10,
                                    padding: 8,
                                    cursor: 'pointer',
                                    transition: 'all .15s',
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    textAlign: 'center',
                                    boxShadow: isSelected ? '0 0 0 3px #91caff' : 'none',
                                }}
                            >
                                {/* Ảnh */}
                                <div style={{
                                    width: 70, height: 70, borderRadius: 8, overflow: 'hidden',
                                    background: '#f5f5f5', display: 'flex', alignItems: 'center',
                                    justifyContent: 'center', marginBottom: 6,
                                    border: catColor ? `2px solid ${catColor}20` : '1px solid #f0f0f0',
                                }}>
                                    {imgUrl ? (
                                        <img src={imgUrl} alt={mat.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                    ) : (
                                        <span style={{ fontSize: 28, color: '#ccc', fontFamily: 'monospace' }}>?</span>
                                    )}
                                </div>

                                {/* Danh mục */}
                                {mat.materialCategoryName && (
                                    <Tag color={catColor || 'default'} style={{ fontSize: 9, marginBottom: 3, padding: '0 4px' }}>
                                        {mat.materialCategoryName}
                                    </Tag>
                                )}

                                {/* Tên */}
                                <Text style={{
                                    fontSize: 12, fontWeight: isSelected ? 700 : 500,
                                    display: 'block', lineHeight: 1.3, marginBottom: 4,
                                    color: isSelected ? '#1677ff' : '#222',
                                }}>
                                    {mat.name}
                                </Text>

                                {/* Giá + đơn vị */}
                                <Text style={{ fontSize: 11, color: '#52c41a', fontWeight: 600 }}>
                                    {Number(mat.unitPrice || 0).toLocaleString('vi-VN')}đ/{mat.unit || 'cái'}
                                </Text>

                                {/* Tồn kho */}
                                <Text type="secondary" style={{ fontSize: 10 }}>
                                    Tồn: {mat.stockQuantity ?? 0}
                                </Text>

                                {/* Tick chọn */}
                                {isSelected && (
                                    <div style={{
                                        position: 'absolute', top: 4, right: 4,
                                        background: '#1677ff', borderRadius: '50%',
                                        width: 18, height: 18, display: 'flex',
                                        alignItems: 'center', justifyContent: 'center',
                                    }}>
                                        <CheckCircleOutlined style={{ color: '#fff', fontSize: 11 }} />
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

// =====================================================================
// AddExtraItemModal – thêm vật tư (card grid) hoặc phụ phí (hệ thống / tùy chỉnh)
// =====================================================================

const AddExtraItemModal = ({ open, bookingId, invoiceTotalAmount, onSuccess, onCancel }) => {
    const [form] = Form.useForm();
    const [loading, setLoading] = useState(false);
    const [tab, setTab] = useState('EXTRA');
    const [surchargeMode, setSurchargeMode] = useState('system');
    const [selectedSurcharge, setSelectedSurcharge] = useState(null);
    const [materials, setMaterials] = useState([]);
    const [categories, setCategories] = useState([]);
    const [matLoading, setMatLoading] = useState(false);
    const [selectedMaterial, setSelectedMaterial] = useState(null);
    const [matQty, setMatQty] = useState(1);
    const [formDraftByTab, setFormDraftByTab] = useState({
        SURCHARGE: { name: '', quantity: 1, unit: '%', unitPrice: null, notes: '' },
        DISCOUNT: { name: '', quantity: 1, unit: 'lần', unitPrice: null, notes: '' },
    });

    const persistCurrentTabDraft = useCallback((tabKey) => {
        if (!['SURCHARGE', 'DISCOUNT'].includes(tabKey)) return;
        const values = form.getFieldsValue(['name', 'quantity', 'unit', 'unitPrice', 'notes']);
        setFormDraftByTab((prev) => ({
            ...prev,
            [tabKey]: {
                ...prev[tabKey],
                ...values,
                quantity: Number(values.quantity ?? prev[tabKey]?.quantity ?? 1),
                unitPrice: values.unitPrice == null ? prev[tabKey]?.unitPrice ?? null : Number(values.unitPrice),
            },
        }));
    }, [form]);

    const hydrateDraftToForm = useCallback((tabKey) => {
        if (!['SURCHARGE', 'DISCOUNT'].includes(tabKey)) return;
        const draft = formDraftByTab[tabKey];
        if (!draft) return;
        form.setFieldsValue({
            name: draft.name ?? '',
            quantity: Number(draft.quantity ?? 1),
            unit: draft.unit ?? '',
            unitPrice: draft.unitPrice == null ? null : Number(draft.unitPrice),
            notes: draft.notes ?? '',
        });
    }, [form, formDraftByTab]);

    useEffect(() => {
        if (open) {
            setMatLoading(true);
            Promise.all([
                materialAPI.getAll().catch(() => []),
                materialCategoryAPI.getAll().catch(() => []),
            ]).then(([mats, cats]) => {
                setMaterials(Array.isArray(mats) ? mats : []);
                setCategories(Array.isArray(cats) ? cats : []);
            }).finally(() => setMatLoading(false));
            setTab('EXTRA');
            setSurchargeMode('system');
            setSelectedSurcharge(null);
            setSelectedMaterial(null);
            setMatQty(1);
            setFormDraftByTab({
                SURCHARGE: { name: '', quantity: 1, unit: '%', unitPrice: null, notes: '' },
                DISCOUNT: { name: '', quantity: 1, unit: 'lần', unitPrice: null, notes: '' },
            });
            form.resetFields();
        }
    }, [open, form]);

    const handleSelectMaterial = useCallback((mat) => {
        setSelectedMaterial(mat);
        setMatQty(1);
    }, []);

    const handleSelectSurcharge = useCallback((key) => {
        const sc = SYSTEM_SURCHARGES.find(s => s.key === key);
        setSelectedSurcharge(sc);
        if (sc && sc.key !== 'Custom') {
            const base = Number(invoiceTotalAmount || 0);
            const amount = sc.pct ? Math.round(base * sc.pct / 100) : 0;
            const nextDraft = { name: sc.label, quantity: 1, unit: '%', unitPrice: amount, notes: sc.description };
            setFormDraftByTab((prev) => ({ ...prev, SURCHARGE: nextDraft }));
            form.setFieldsValue(nextDraft);
        } else {
            const fallback = formDraftByTab.SURCHARGE || { name: '', quantity: 1, unit: '%', unitPrice: null, notes: '' };
            form.setFieldsValue(fallback);
        }
    }, [invoiceTotalAmount, form, formDraftByTab]);

    const handleOk = async () => {
        setLoading(true);
        try {
            if (tab === 'EXTRA') {
                if (!selectedMaterial) { message.warning('Vui lòng chọn vật tư'); return; }
                await invoiceAPI.addExtraItem(bookingId, {
                    itemType: 'EXTRA',
                    materialId: selectedMaterial.id,
                    name: selectedMaterial.name,
                    quantity: matQty,
                    unit: selectedMaterial.unit || 'cái',
                    unitPrice: Number(selectedMaterial.unitPrice || 0),
                    notes: '',
                });
            } else {
                const values = await form.validateFields();
                setFormDraftByTab((prev) => ({
                    ...prev,
                    [tab]: {
                        ...prev[tab],
                        ...values,
                    },
                }));
                await invoiceAPI.addExtraItem(bookingId, {
                    itemType: tab,
                    name: values.name,
                    quantity: values.quantity,
                    unit: values.unit || '',
                    unitPrice: values.unitPrice,
                    notes: values.notes || '',
                });
            }
            message.success('Đã thêm vào hóa đơn');
            form.resetFields();
            setSelectedMaterial(null);
            setSelectedSurcharge(null);
            setFormDraftByTab({
                SURCHARGE: { name: '', quantity: 1, unit: '%', unitPrice: null, notes: '' },
                DISCOUNT: { name: '', quantity: 1, unit: 'lần', unitPrice: null, notes: '' },
            });
            onSuccess();
        } catch (e) {
            if (e?.message) message.error(e.message);
        } finally {
            setLoading(false);
        }
    };

    const handleCancel = () => {
        persistCurrentTabDraft(tab);
        form.resetFields();
        setSelectedMaterial(null);
        setSelectedSurcharge(null);
        onCancel();
    };

    // Preview
    const qty = Form.useWatch('quantity', form) || 1;
    const unitPrice = Form.useWatch('unitPrice', form) || 0;
    const surchargePreview = Math.round(Number(qty) * Number(unitPrice));
    const materialPreview = selectedMaterial ? Math.round(Number(selectedMaterial.unitPrice || 0) * matQty) : 0;

    return (
        <Modal
            open={open}
            onCancel={handleCancel}
            onOk={handleOk}
            confirmLoading={loading}
            width={640}
            title="Thêm khoản mục vào hóa đơn"
            okText="Thêm vào hóa đơn"
            okButtonProps={{ disabled: tab === 'EXTRA' ? !selectedMaterial : surchargePreview <= 0 }}
        >
            <Segmented
                value={tab}
                onChange={(v) => {
                    persistCurrentTabDraft(tab);
                    setTab(v);
                    if (v === 'SURCHARGE' && !surchargeMode) setSurchargeMode('system');
                    if (v === 'SURCHARGE' || v === 'DISCOUNT') {
                        setTimeout(() => hydrateDraftToForm(v), 0);
                    }
                }}
                options={[
                    { label: <span><AppstoreOutlined /> Vật tư ngoài</span>, value: 'EXTRA' },
                    { label: <span><PlusOutlined /> Phụ phí</span>, value: 'SURCHARGE' },
                    { label: <span>Giảm giá</span>, value: 'DISCOUNT' },
                ]}
                block
                style={{ marginBottom: 14 }}
            />

            {/* ===== VẬT TƯ NGOÀI: card grid ===== */}
            {tab === 'EXTRA' && (
                <>
                    <MaterialPickerGrid
                        materials={materials}
                        categories={categories}
                        loading={matLoading}
                        selectedId={selectedMaterial?.id}
                        onSelect={handleSelectMaterial}
                    />
                    {selectedMaterial && (
                        <div style={{ marginTop: 12, background: '#e6f4ff', border: '1px solid #91caff', borderRadius: 8, padding: '10px 14px' }}>
                            <Row align="middle" gutter={12}>
                                <Col flex="auto">
                                    <Text strong style={{ fontSize: 14, color: '#1677ff' }}>{selectedMaterial.name}</Text>
                                    <Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                                        {Number(selectedMaterial.unitPrice || 0).toLocaleString('vi-VN')}đ / {selectedMaterial.unit || 'cái'}
                                        &nbsp;·&nbsp; Tồn kho: {selectedMaterial.stockQuantity ?? 0}
                                    </Text>
                                </Col>
                                <Col>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <Button size="small" onClick={() => setMatQty(q => Math.max(1, q - 1))}>−</Button>
                                        <InputNumber
                                            min={1} value={matQty} onChange={v => setMatQty(v || 1)}
                                            style={{ width: 60 }} size="small"
                                        />
                                        <Button size="small" onClick={() => setMatQty(q => q + 1)}>+</Button>
                                    </div>
                                </Col>
                            </Row>
                            <div style={{ marginTop: 8, textAlign: 'right' }}>
                                <Text strong style={{ fontSize: 16, color: '#52c41a' }}>
                                    +{materialPreview.toLocaleString('vi-VN')}đ
                                </Text>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* ===== PHỤ PHÍ ===== */}
            {tab === 'SURCHARGE' && (
                <>
                    <Segmented
                        value={surchargeMode}
                        onChange={(v) => {
                            persistCurrentTabDraft('SURCHARGE');
                            setSurchargeMode(v);
                            setSelectedSurcharge(null);
                            setTimeout(() => hydrateDraftToForm('SURCHARGE'), 0);
                        }}
                        options={[
                            { label: <span><AppstoreOutlined /> Chọn từ hệ thống</span>, value: 'system' },
                            { label: <span><EditOutlined /> Tùy chỉnh</span>, value: 'custom' },
                        ]}
                        block style={{ marginBottom: 12 }}
                    />
                    {surchargeMode === 'system' && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                            {SYSTEM_SURCHARGES.filter(s => s.key !== 'Custom').map(sc => (
                                <div key={sc.key} onClick={() => handleSelectSurcharge(sc.key)} style={{
                                    border: `2px solid ${selectedSurcharge?.key === sc.key ? '#fa8c16' : '#f0f0f0'}`,
                                    background: selectedSurcharge?.key === sc.key ? '#fff7e6' : '#fafafa',
                                    borderRadius: 10, padding: '10px 16px', cursor: 'pointer',
                                    minWidth: 150, textAlign: 'center', transition: 'all .15s',
                                }}>
                                    <Text strong style={{ color: '#fa8c16', display: 'block' }}>{sc.label}</Text>
                                    {invoiceTotalAmount > 0 && sc.pct && (
                                        <Text style={{ fontSize: 12, color: '#888' }}>
                                            ≈ +{Math.round(Number(invoiceTotalAmount) * sc.pct / 100).toLocaleString('vi-VN')}đ
                                        </Text>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                    <Form
                        form={form}
                        layout="vertical"
                        onValuesChange={(_, allValues) => {
                            setFormDraftByTab((prev) => ({
                                ...prev,
                                SURCHARGE: {
                                    ...prev.SURCHARGE,
                                    ...allValues,
                                },
                            }));
                        }}
                    >
                        {(surchargeMode === 'custom' || selectedSurcharge?.key === 'Custom') && (
                            <Form.Item name="name" label="Tên phụ phí" rules={[{ required: true }]}>
                                <Input placeholder="VD: Phụ thu ngoài giờ..." />
                            </Form.Item>
                        )}
                        {surchargeMode === 'system' && selectedSurcharge && selectedSurcharge.key !== 'Custom' && (
                            <Form.Item name="name" hidden><Input /></Form.Item>
                        )}
                        <Row gutter={12}>
                            <Col span={8}><Form.Item name="quantity" label="Số lượng"><InputNumber min={0.01} style={{ width: '100%' }} /></Form.Item></Col>
                            <Col span={8}><Form.Item name="unit" label="Đơn vị"><Input placeholder="%, lần..." /></Form.Item></Col>
                            <Col span={8}><Form.Item name="unitPrice" label="Số tiền (đ)" rules={[{ required: true }]}>
                                <InputNumber min={0} style={{ width: '100%' }} formatter={v => (v == null || v === '' ? '' : Number(v).toLocaleString('vi-VN'))} parser={v => {
                                    const raw = String(v || '').replace(/[^0-9]/g, '');
                                    return raw ? Number(raw) : null;
                                }} />
                            </Form.Item></Col>
                        </Row>
                        <Form.Item name="notes" label="Ghi chú"><Input.TextArea rows={2} /></Form.Item>
                        {surchargePreview > 0 && (
                            <div style={{ background: '#fff7e6', borderRadius: 6, padding: '8px 14px', display: 'flex', justifyContent: 'space-between' }}>
                                <Text>Sẽ thêm vào hóa đơn:</Text>
                                <Text strong style={{ color: '#fa8c16', fontSize: 15 }}>+{surchargePreview.toLocaleString('vi-VN')}đ</Text>
                            </div>
                        )}
                    </Form>
                </>
            )}

            {/* ===== GIẢM GIÁ ===== */}
            {tab === 'DISCOUNT' && (
                <Form
                    form={form}
                    layout="vertical"
                    onValuesChange={(_, allValues) => {
                        setFormDraftByTab((prev) => ({
                            ...prev,
                            DISCOUNT: {
                                ...prev.DISCOUNT,
                                ...allValues,
                            },
                        }));
                    }}
                >
                    <Alert type="warning" showIcon style={{ marginBottom: 12 }}
                        message="Nhập số tiền giảm. Giá trị sẽ được trừ vào tổng hóa đơn." />
                    <Form.Item name="name" label="Tên khoản giảm" rules={[{ required: true }]}>
                        <Input placeholder="VD: Giảm giá VIP, Khuyến mãi cuối tuần..." />
                    </Form.Item>
                    <Row gutter={12}>
                        <Col span={12}><Form.Item name="unitPrice" label="Số tiền giảm (đ)" rules={[{ required: true }]}>
                            <InputNumber min={0} style={{ width: '100%' }} formatter={v => (v == null || v === '' ? '' : Number(v).toLocaleString('vi-VN'))} parser={v => {
                                const raw = String(v || '').replace(/[^0-9]/g, '');
                                return raw ? Number(raw) : null;
                            }} />
                        </Form.Item></Col>
                        <Col span={12}><Form.Item name="quantity" label="Số lần"><InputNumber min={1} style={{ width: '100%' }} /></Form.Item></Col>
                    </Row>
                    <Form.Item name="notes" label="Ghi chú"><Input.TextArea rows={2} /></Form.Item>
                    {surchargePreview > 0 && (
                        <div style={{ background: '#fff1f0', borderRadius: 6, padding: '8px 14px', display: 'flex', justifyContent: 'space-between' }}>
                            <Text>Sẽ giảm:</Text>
                            <Text strong style={{ color: '#f5222d', fontSize: 15 }}>-{surchargePreview.toLocaleString('vi-VN')}đ</Text>
                        </div>
                    )}
                </Form>
            )}
        </Modal>
    );
};

// =====================================================================
// BillManagement – trang quản lý hóa đơn chính
// =====================================================================

const BillManagement = () => {
    const currentUser = getUser();
    const isAdmin = currentUser?.roles?.includes('ROLE_ADMIN');

    const [invoices, setInvoices] = useState([]);
    const [loading, setLoading] = useState(false);
    const [viewInvoice, setViewInvoice] = useState(null);
    const [addExtraOpen, setAddExtraOpen] = useState(false);
    const [searchText, setSearchText] = useState('');
    const [dateRange, setDateRange] = useState(null);
    const [statusFilter, setStatusFilter] = useState(null);
    const printRef = useRef(null);

    // ── Payment states ────────────────────────────────────────────────
    const [paymentModalOpen, setPaymentModalOpen] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState('VNPAY');   // 'VNPAY' | 'QR' | 'CASH'
    const [paymentMode, setPaymentMode] = useState('FULL');         // 'FULL' | 'DEPOSIT'
    const [depositAmount, setDepositAmount] = useState(null);
    const [cashAmount, setCashAmount] = useState(null);
    const [cashNotes, setCashNotes] = useState('');
    const [sendEmail, setSendEmail] = useState(false);
    const [receiverEmail, setReceiverEmail] = useState('');
    const [paymentSubmitting, setPaymentSubmitting] = useState(false);
    const [paymentDeliveryStatus, setPaymentDeliveryStatus] = useState(null);
    // QR
    const [qrOpen, setQrOpen] = useState(false);
    const [qrData, setQrData] = useState(null);
    // SSE tracker
    const [paymentTrackers, setPaymentTrackers] = useState({});
    const [nowTick, setNowTick] = useState(Date.now());
    const paymentEsRef = useRef(new Map());
    const notifiedPaidIdsRef = useRef(new Set());

    const openInvoiceByBookingId = useCallback(async (bookingId, autoOpenPayment = false) => {
        const id = bookingId ? String(bookingId) : '';
        if (!id) return;

        const loadInvoice = async () => invoiceAPI.getByBookingId(id);

        try {
            let inv = null;
            let lastErr = null;
            for (let attempt = 0; attempt < 5; attempt++) {
                try {
                    inv = await loadInvoice();
                    if (!inv) throw new Error('empty');
                    if (!autoOpenPayment) break;
                    if (inv.status === 'ISSUED' || inv.status === 'PAID') break;
                } catch (e) {
                    lastErr = e;
                    inv = null;
                }
                if (attempt < 4) {
                    await new Promise((r) => setTimeout(r, 400));
                }
            }
            if (!inv) {
                throw lastErr || new Error('empty');
            }

            setViewInvoice(inv);
            if (autoOpenPayment && inv?.status === 'ISSUED') {
                setPaymentMethod('VNPAY');
                setPaymentMode('FULL');
                setDepositAmount(null);
                setCashAmount(null);
                setCashNotes('');
                setSendEmail(Boolean(inv?.customerEmail));
                setReceiverEmail(inv?.customerEmail || '');
                setPaymentDeliveryStatus(null);
                setPaymentModalOpen(true);
            } else if (autoOpenPayment && inv?.status === 'PAID') {
                message.success('Hóa đơn đã được thanh toán.');
            } else if (autoOpenPayment && inv?.status !== 'ISSUED') {
                message.info('Hóa đơn hiện không ở trạng thái tạo thanh toán (có thể đã thanh toán hoặc đã hủy).');
            }
        } catch {
            message.warning('Không tìm thấy hóa đơn tương ứng với booking này.');
        }
    }, []);

    // Tick mỗi giây cho countdown VNPay
    useEffect(() => {
        const id = setInterval(() => setNowTick(Date.now()), 1000);
        return () => clearInterval(id);
    }, []);

    const stopPaymentStream = useCallback((bookingId) => {
        if (!bookingId) return;
        const bid = String(bookingId);
        const es = paymentEsRef.current.get(bid);
        if (es) { es.close(); paymentEsRef.current.delete(bid); }
    }, []);

    const startPaymentStream = useCallback((bookingId) => {
        if (!bookingId) return;
        const bid = String(bookingId);
        stopPaymentStream(bid);
        const url = invoiceAPI.getPaymentStreamUrl(bid);
        if (!url) {
            message.warning('Không mở được kênh cập nhật thanh toán (thiếu phiên đăng nhập). Vui lòng đăng nhập lại.');
            return;
        }
        const es = new EventSource(url);
        const handlePayload = (ev) => {
            try {
                const data = JSON.parse(ev.data);
                setPaymentTrackers(prev => ({
                    ...prev,
                    [bid]: { ...prev[bid], ...data, bookingId: bid },
                }));
                if (data.paymentStatus === 'PENDING') {
                    message.info('Đã tạo link thanh toán. Đơn đang chờ khách thanh toán.');
                }
                if (data.paymentStatus === 'PAID') {
                    message.success('Thanh toán thành công!');
                    if (!notifiedPaidIdsRef.current.has(bid)) {
                        notifiedPaidIdsRef.current.add(bid);
                        appendPaymentNotificationStore({
                            id: `paid-${bid}-${Date.now()}`,
                            bookingId: bid,
                            title: `Hóa đơn booking #${String(bid).slice(0, 8)} đã thanh toán`,
                            description: `Đã nhận thanh toán thành công qua ${data.paymentMethod || 'cổng thanh toán'}`,
                            read: false,
                            createdAt: dayjs().toISOString(),
                        });
                    }
                    stopPaymentStream(bid);
                    setPaymentTrackers(prev => ({
                        ...prev,
                        [bid]: { ...prev[bid], closed: true },
                    }));
                    // Reload invoice
                    invoiceAPI.getByBookingId(bid).then(inv => {
                        setViewInvoice(inv);
                        setInvoices(prev => prev.map(i => String(i.bookingId) === bid ? { ...i, status: inv.status } : i));
                        dispatchBookingDomainSync({ reason: 'payment-success', bookingId: bid });
                    }).catch(() => { });
                }
            } catch { /* ignore parse errors */ }
        };
        es.onmessage = handlePayload;
        es.addEventListener('payment-status', handlePayload);
        es.onerror = () => { es.close(); paymentEsRef.current.delete(bid); };
        paymentEsRef.current.set(bid, es);
    }, [stopPaymentStream]);

    // Dọn SSE khi unmount
    useEffect(() => {
        const ref = paymentEsRef.current;
        return () => ref.forEach(es => es.close());
    }, []);

    /** Mở SSE ngay khi modal thanh toán (ISSUED) — kịp nhận PAID sau VNPay/QR, không phụ thuộc thứ tự bấm nút. */
    useEffect(() => {
        if (!paymentModalOpen || !viewInvoice?.bookingId || viewInvoice.status !== 'ISSUED') {
            return undefined;
        }
        startPaymentStream(viewInvoice.bookingId);
        return undefined;
    }, [paymentModalOpen, viewInvoice?.bookingId, viewInvoice?.status, startPaymentStream]);

    const openPaymentModal = useCallback((invoice) => {
        setPaymentMethod('VNPAY');
        setPaymentMode('FULL');
        setDepositAmount(null);
        setCashAmount(null);
        setCashNotes('');
        setSendEmail(Boolean(invoice?.customerEmail));
        setReceiverEmail(invoice?.customerEmail || '');
        setPaymentDeliveryStatus(null);
        setPaymentModalOpen(true);
    }, []);

    const handleCreatePayment = useCallback(async () => {
        if (!viewInvoice?.bookingId || paymentSubmitting) return;
        const bookingId = viewInvoice.bookingId;
        const total = Number(viewInvoice.totalAmount || viewInvoice.remainingAmount || 0);

        // Validate
        if (paymentMode === 'DEPOSIT') {
            const dep = Number(depositAmount || 0);
            if (dep <= 0) { message.error('Nhập số tiền cọc lớn hơn 0'); return; }
            if (total > 0 && dep >= total) { message.error('Tiền cọc phải nhỏ hơn tổng'); return; }
        }
        if (paymentMethod === 'CASH') {
            const ca = Number(cashAmount || 0);
            if (ca <= 0 && !window.confirm('Xác nhận thanh toán tiền mặt toàn bộ hóa đơn?')) return;
        }
        if (paymentMethod === 'VNPAY' && sendEmail) {
            const em = receiverEmail.trim();
            if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
                message.error('Email không hợp lệ'); return;
            }
        }

        setPaymentSubmitting(true);
        try {
            if (paymentMethod === 'CASH') {
                const ca = Number(cashAmount || 0);
                const due = Number(viewInvoice?.remainingAmount ?? viewInvoice?.totalAmount ?? 0);
                const change = ca > 0 && ca > due ? ca - due : 0;
                const notesWithChange = [
                    cashNotes || '',
                    change > 0 ? `Tiền thừa trả lại: ${change.toLocaleString('vi-VN')}đ` : '',
                ].filter(Boolean).join(' | ') || null;
                const updated = await invoiceAPI.markPaidCash(bookingId, {
                    amount: ca > 0 ? ca : null,
                    notes: notesWithChange,
                });
                message.success('Đã ghi nhận thanh toán tiền mặt');
                setViewInvoice(updated);
                setPaymentModalOpen(false);
                setInvoices(prev => prev.map(i => i.bookingId === bookingId ? { ...i, status: updated.status } : i));
                dispatchBookingDomainSync({ reason: 'invoice-paid-cash', bookingId });
            } else if (paymentMethod === 'VNPAY') {
                const res = await paymentAPI.createVnpay(
                    bookingId, '',
                    window.location.origin + '/payment-result',
                    paymentMode, null,
                    paymentMode === 'DEPOSIT' ? depositAmount : null,
                    sendEmail, sendEmail ? receiverEmail.trim() : null,
                );
                setPaymentTrackers(prev => ({
                    ...prev,
                    [bookingId]: { bookingId, paymentStatus: res?.paymentStatus || 'PENDING', paymentMethod: 'VNPAY', paymentAmount: res?.amountToPay, remainingAmount: res?.remainingAmount, expiresAt: res?.expiresAt, closed: false },
                }));
                startPaymentStream(bookingId);
                if (sendEmail && res?.paymentLinkEmailSent) {
                    setPaymentDeliveryStatus({ status: 'SENT', email: res.paymentLinkEmail, msg: `Đã gửi email lúc ${dayjs().format('HH:mm:ss')}` });
                    message.success('Đã gửi link VNPay qua email');
                } else {
                    if (sendEmail) {
                        setPaymentDeliveryStatus({
                            status: 'FAILED',
                            email: receiverEmail,
                            msg: (res?.paymentLinkEmailError || 'Gửi email thất bại') + '. Link đã được tạo trong hệ thống.',
                        });
                        message.warning('Không gửi được email link VNPay. Hệ thống không tự mở tab mới.');
                    } else {
                        if (res?.paymentUrl) window.open(res.paymentUrl, '_blank', 'noopener,noreferrer');
                        message.success('Đã tạo link VNPay');
                    }
                }
                setPaymentModalOpen(false);
            } else {
                // QR
                const res = await paymentAPI.createQr(bookingId, paymentMode, null, paymentMode === 'DEPOSIT' ? depositAmount : null);
                setQrData(res);
                setQrOpen(true);
                startPaymentStream(bookingId);
                setPaymentModalOpen(false);
                message.success('Đã tạo mã QR');
            }
        } catch (e) {
            message.error('Lỗi thanh toán: ' + (e.message || ''));
        } finally {
            setPaymentSubmitting(false);
        }
    }, [viewInvoice, paymentMethod, paymentMode, depositAmount, cashAmount, cashNotes, sendEmail, receiverEmail, paymentSubmitting, startPaymentStream]);

    const handleConfirmQrPaid = useCallback(async () => {
        if (!qrData?.bookingId) return;
        try {
            await paymentAPI.confirmQr(qrData.bookingId, 'ADMIN_QR_CONFIRMED');
            message.success('Đã xác nhận thanh toán QR');
            setQrOpen(false);
            setQrData(null);
            stopPaymentStream(qrData.bookingId);
            const updated = await invoiceAPI.getByBookingId(qrData.bookingId);
            setViewInvoice(updated);
            setInvoices(prev => prev.map(i => i.bookingId === qrData.bookingId ? { ...i, status: updated.status } : i));
            dispatchBookingDomainSync({ reason: 'invoice-paid-qr', bookingId: qrData.bookingId });
        } catch (e) {
            message.error('Lỗi: ' + (e.message || ''));
        }
    }, [qrData, stopPaymentStream]);

    const loadData = useCallback(async ({ preferCache = true, force = false } = {}) => {
        const cache = readBillPageCache();
        const hasCache = Array.isArray(cache?.data);
        if (preferCache && hasCache) {
            setInvoices(cache.data);
        }

        const isFresh = hasCache && (Date.now() - Number(cache.timestamp || 0) < BILL_PAGE_CACHE_TTL_MS);
        if (!force && isFresh) {
            return;
        }

        const silentRefresh = preferCache && hasCache;
        if (!silentRefresh) setLoading(true);
        try {
            const data = await invoiceAPI.getAll();
            const list = Array.isArray(data) ? data : [];
            setInvoices(list);
            writeBillPageCache(list);
        } catch {
            // ignore
        } finally {
            if (!silentRefresh) setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData({ preferCache: true, force: false });
    }, [loadData]);

    useEffect(() => {
        const onSync = () => {
            loadData({ preferCache: false, force: true });
        };
        window.addEventListener(BOOKING_DOMAIN_SYNC_EVENT, onSync);
        return () => window.removeEventListener(BOOKING_DOMAIN_SYNC_EVENT, onSync);
    }, [loadData]);

    useEffect(() => {
        const handleBillPaymentNavigation = async (event) => {
            const bookingId = event?.detail?.bookingId;
            const autoOpenPayment = Boolean(event?.detail?.autoOpenPayment);
            if (!bookingId) return;
            await openInvoiceByBookingId(bookingId, autoOpenPayment);
            try {
                sessionStorage.removeItem(BILL_NAV_STORAGE_KEY);
            } catch {
                // ignore
            }
        };

        window.addEventListener(BILL_NAV_EVENT, handleBillPaymentNavigation);

        try {
            const pendingRaw = sessionStorage.getItem(BILL_NAV_STORAGE_KEY);
            if (pendingRaw) {
                const pending = JSON.parse(pendingRaw);
                const bookingId = pending?.bookingId;
                const autoOpenPayment = Boolean(pending?.autoOpenPayment);
                if (bookingId) {
                    openInvoiceByBookingId(bookingId, autoOpenPayment).finally(() => {
                        try {
                            sessionStorage.removeItem(BILL_NAV_STORAGE_KEY);
                        } catch {
                            // ignore
                        }
                    });
                }
            }
        } catch {
            // ignore
        }

        return () => window.removeEventListener(BILL_NAV_EVENT, handleBillPaymentNavigation);
    }, [openInvoiceByBookingId]);

    const handlePrint = useCallback(() => {
        const content = document.getElementById('bill-print-area');
        if (!content) return;
        const printWindow = window.open('', '_blank', 'width=820,height=750');
        printWindow.document.write(`
            <html><head><title>Hóa đơn - ${viewInvoice?.invoiceNumber || ''}</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 20px; color: #222; }
                table { width: 100%; border-collapse: collapse; }
                th, td { border-bottom: 1px solid #eee; }
                @media print { body { margin: 10px; } }
            </style></head>
            <body>${content.innerHTML}</body></html>
        `);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => { printWindow.print(); printWindow.close(); }, 400);
    }, [viewInvoice]);

    const handleRemoveExtra = useCallback(async (bookingId, lineIndex) => {
        try {
            const updated = await invoiceAPI.removeExtraItem(bookingId, lineIndex);
            message.success('Đã xóa dòng');
            setViewInvoice(updated);
            loadData();
            dispatchBookingDomainSync({ reason: 'invoice-extra-removed', bookingId });
        } catch (e) {
            message.error(e?.message || 'Lỗi khi xóa');
        }
    }, [loadData]);

    // Stats
    const stats = useMemo(() => {
        const now = dayjs();
        const paid = invoices.filter(i => i.status === 'PAID');
        const issued = invoices.filter(i => i.status === 'ISSUED');
        const sum = (list) => list.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
        return {
            totalPaid: sum(paid),
            totalIssued: sum(issued),
            countPaid: paid.length,
            countIssued: issued.length,
            paidMonth: sum(paid.filter(i => dayjs(i.updatedAt || i.createdAt).isSame(now, 'month'))),
        };
    }, [invoices]);

    const filtered = useMemo(() => {
        let list = invoices;
        if (statusFilter) list = list.filter(i => i.status === statusFilter);
        if (searchText) {
            const q = searchText.toLowerCase();
            list = list.filter(i =>
                (i.invoiceNumber || '').toLowerCase().includes(q) ||
                (i.customerName || '').toLowerCase().includes(q) ||
                (i.customerPhone || '').toLowerCase().includes(q) ||
                (i.resourceName || '').toLowerCase().includes(q)
            );
        }
        if (dateRange?.[0] && dateRange?.[1]) {
            list = list.filter(i => {
                const d = dayjs(i.updatedAt || i.createdAt);
                return d.isAfter(dateRange[0].startOf('day')) && d.isBefore(dateRange[1].endOf('day'));
            });
        }
        return [...list].sort((a, b) =>
            dayjs(b.updatedAt || b.createdAt).valueOf() - dayjs(a.updatedAt || a.createdAt).valueOf()
        );
    }, [invoices, searchText, dateRange, statusFilter]);

    const columns = useMemo(() => {
        const base = [
            {
                title: 'Mã hóa đơn',
                dataIndex: 'invoiceNumber',
                width: 180,
                render: (v) => <Text strong style={{ color: '#1677ff', fontFamily: 'monospace' }}>{v}</Text>,
            },
            {
                title: 'Ngày',
                key: 'date',
                width: 130,
                render: (_, r) => (
                    <Text style={{ fontSize: 12 }}>
                        {dayjs(r.updatedAt || r.createdAt).format('DD/MM/YYYY HH:mm')}
                    </Text>
                ),
                sorter: (a, b) => dayjs(a.createdAt).valueOf() - dayjs(b.createdAt).valueOf(),
                defaultSortOrder: 'descend',
            },
            {
                title: 'Khách hàng',
                key: 'customer',
                render: (_, r) => (
                    <div>
                        <Text strong style={{ display: 'block', fontSize: 13 }}>{r.customerName}</Text>
                        <Text type="secondary" style={{ fontSize: 11 }}>{r.customerPhone}</Text>
                    </div>
                ),
            },
            {
                title: 'Tài nguyên',
                dataIndex: 'resourceName',
                render: (v, r) => (
                    <div>
                        <Text style={{ display: 'block', fontSize: 13 }}>{v || '-'}</Text>
                        <Text type="secondary" style={{ fontSize: 11 }}>
                            {r.startTime ? dayjs(r.startTime).format('DD/MM HH:mm') : ''}
                            {r.endTime ? ' – ' + dayjs(r.endTime).format('HH:mm') : ''}
                        </Text>
                    </div>
                ),
            },
        ];
        if (isAdmin) {
            base.push({
                title: 'Xử lý bởi',
                key: 'lastHandler',
                width: 150,
                ellipsis: true,
                render: (_, r) => (
                    r.lastHandledByDisplayName
                        ? <Tag color="geekblue">{r.lastHandledByDisplayName}</Tag>
                        : <Text type="secondary">—</Text>
                ),
            });
        }
        base.push(
            {
                title: 'Tổng tiền',
                key: 'total',
                align: 'right',
                width: 140,
                render: (_, r) => (
                    <div style={{ textAlign: 'right' }}>
                        <Text strong style={{ fontSize: 15, color: '#52c41a', display: 'block' }}>
                            {fmtMoney(r.totalAmount)}
                        </Text>
                        {r.remainingAmount > 0 && (
                            <Text style={{ fontSize: 11, color: '#fa8c16' }}>
                                Còn: {fmtMoney(r.remainingAmount)}
                            </Text>
                        )}
                    </div>
                ),
                sorter: (a, b) => Number(a.totalAmount) - Number(b.totalAmount),
            },
            {
                title: 'Trạng thái',
                dataIndex: 'status',
                width: 130,
                render: (v) => {
                    const cfg = STATUS_CONFIG[v] || { label: v, color: 'default' };
                    return <Tag color={cfg.color}>{cfg.label}</Tag>;
                },
                filters: Object.entries(STATUS_CONFIG).map(([k, v]) => ({ text: v.label, value: k })),
                onFilter: (value, record) => record.status === value,
            },
            {
                title: 'Thao tác',
                key: 'actions',
                width: 220,
                render: (_, r) => (
                    <Space size={4} wrap>
                        <Button
                            type="default"
                            size="small"
                            icon={<FileTextOutlined />}
                            onClick={() => setViewInvoice(r)}
                        >
                            Xem
                        </Button>
                        {r.status === 'ISSUED' && (
                            <Button
                                type="primary"
                                size="small"
                                icon={<CreditCardOutlined />}
                                onClick={() => {
                                    setViewInvoice(r);
                                    openPaymentModal(r);
                                }}
                            >
                                Thanh toán
                            </Button>
                        )}
                    </Space>
                ),
            },
        );
        return base;
    }, [isAdmin, openPaymentModal]);

    // Line items có thể xóa (EXTRA) trong modal chi tiết
    const renderLineItemActions = (invoice) => {
        if (!invoice) return null;
        const editableStatuses = ['DRAFT', 'ISSUED'];
        if (!editableStatuses.includes(invoice.status)) return null;

        const extraLines = (invoice.lineItems || [])
            .map((item, idx) => ({ ...item, _idx: idx }))
            .filter(item => item.itemType === 'EXTRA');

        if (extraLines.length === 0) return null;

        return (
            <div style={{ marginTop: 12 }}>
                <Text strong style={{ fontSize: 12, color: '#08979c' }}>Vật tư ngoài đã thêm (có thể xóa):</Text>
                {extraLines.map((item) => (
                    <div key={item._idx} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, padding: '4px 8px', background: '#e6fffb', borderRadius: 4 }}>
                        <Text style={{ flex: 1, fontSize: 13 }}>
                            {item.name} — {item.quantity} {item.unit} × {fmtMoney(item.unitPrice)} = {fmtMoney(item.subtotal)}
                        </Text>
                        <Popconfirm
                            title="Xóa dòng này?"
                            onConfirm={() => handleRemoveExtra(invoice.bookingId, item._idx)}
                            okText="Xóa" cancelText="Hủy"
                        >
                            <Button size="small" danger icon={<DeleteOutlined />} />
                        </Popconfirm>
                    </div>
                ))}
            </div>
        );
    };

    return (
        <div>
            {/* Stats */}
            <Row gutter={[16, 16]} style={{ marginBottom: 20 }}>
                {[
                    { title: 'Chờ thanh toán', value: stats.countIssued, suffix: 'hóa đơn', color: '#fa8c16', sub: `${fmtMoney(stats.totalIssued)}` },
                    { title: 'Đã thanh toán', value: stats.countPaid, suffix: 'hóa đơn', color: '#52c41a', sub: `${fmtMoney(stats.totalPaid)}` },
                    { title: 'Doanh thu tháng này', value: stats.paidMonth, suffix: 'đ', color: '#1677ff', sub: 'Chỉ tính hóa đơn PAID', formatter: v => Number(v).toLocaleString('vi-VN') },
                    { title: 'Tổng hóa đơn', value: invoices.length, suffix: 'hóa đơn', color: '#722ed1', sub: `Tất cả trạng thái` },
                ].map(({ title, value, suffix, color, sub, formatter }) => (
                    <Col xs={24} sm={12} lg={6} key={title}>
                        <Card size="small" style={{ borderRadius: 10 }}>
                            <Statistic
                                title={title}
                                value={value}
                                suffix={suffix}
                                formatter={formatter}
                                valueStyle={{ color, fontSize: 20 }}
                            />
                            <Text type="secondary" style={{ fontSize: 11 }}>{sub}</Text>
                        </Card>
                    </Col>
                ))}
            </Row>

            {/* Bộ lọc */}
            <Card style={{ marginBottom: 16, borderRadius: 10 }} bodyStyle={{ padding: '12px 16px' }}>
                <Space wrap>
                    <Input
                        placeholder="Tìm mã HD, tên khách, tài nguyên..."
                        prefix={<SearchOutlined />}
                        value={searchText}
                        onChange={e => setSearchText(e.target.value)}
                        allowClear
                        style={{ width: 280 }}
                    />
                    <Select
                        placeholder="Trạng thái"
                        value={statusFilter}
                        onChange={setStatusFilter}
                        allowClear
                        style={{ width: 160 }}
                    >
                        {Object.entries(STATUS_CONFIG).map(([k, v]) => (
                            <Option key={k} value={k}>{v.label}</Option>
                        ))}
                    </Select>
                    <RangePicker
                        placeholder={['Từ ngày', 'Đến ngày']}
                        value={dateRange}
                        onChange={setDateRange}
                        format="DD/MM/YYYY"
                    />
                    <Button icon={<ReloadOutlined />} onClick={() => loadData({ preferCache: false, force: true })} loading={loading}>
                        Làm mới
                    </Button>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        {filtered.length} / {invoices.length} hóa đơn
                    </Text>
                </Space>
            </Card>

            {/* Bảng */}
            <Card style={{ borderRadius: 10 }}>
                <Table
                    columns={columns}
                    dataSource={filtered}
                    rowKey="id"
                    loading={loading}
                    size="small"
                    pagination={{ pageSize: 15, showSizeChanger: true, showTotal: t => `Tổng ${t} hóa đơn` }}
                />
            </Card>

            {/* Modal xem hóa đơn */}
            <Modal
                open={!!viewInvoice}
                onCancel={() => setViewInvoice(null)}
                width={780}
                title={
                    <Space>
                        <FileTextOutlined style={{ color: '#1677ff' }} />
                        <Text strong>{viewInvoice?.invoiceNumber}</Text>
                        {viewInvoice && <Tag color={(STATUS_CONFIG[viewInvoice.status] || {}).color}>
                            {(STATUS_CONFIG[viewInvoice.status] || {}).label}
                        </Tag>}
                    </Space>
                }
                styles={{ body: { padding: '16px 24px', maxHeight: '72vh', overflowY: 'auto' } }}
                footer={[
                    <Button key="close" onClick={() => setViewInvoice(null)}>Đóng</Button>,
                    viewInvoice && ['DRAFT', 'ISSUED'].includes(viewInvoice.status) && (
                        <Button key="addExtra" icon={<PlusOutlined />} onClick={() => setAddExtraOpen(true)}>
                            Thêm vật tư ngoài
                        </Button>
                    ),
                    viewInvoice && viewInvoice.status === 'ISSUED' && (
                        <Button
                            key="payment"
                            type="primary"
                            icon={<CreditCardOutlined />}
                            onClick={() => openPaymentModal(viewInvoice)}
                        >
                            Tạo thanh toán
                        </Button>
                    ),
                    <Button
                        key="print"
                        type={viewInvoice?.status === 'PAID' ? 'primary' : 'default'}
                        icon={<PrinterOutlined />}
                        onClick={handlePrint}
                    >
                        In hóa đơn
                    </Button>,
                ].filter(Boolean)}
            >
                <div ref={printRef}>
                    <BillPrintView invoice={viewInvoice} showStaffAudit={isAdmin} />
                </div>
                {renderLineItemActions(viewInvoice)}
            </Modal>

            {/* Modal thêm vật tư ngoài */}
            <AddExtraItemModal
                open={addExtraOpen}
                bookingId={viewInvoice?.bookingId}
                invoiceTotalAmount={viewInvoice?.totalAmount || 0}
                onSuccess={async () => {
                    setAddExtraOpen(false);
                    if (viewInvoice?.bookingId) {
                        try {
                            const updated = await invoiceAPI.getByBookingId(viewInvoice.bookingId);
                            setViewInvoice(updated);
                            dispatchBookingDomainSync({ reason: 'invoice-extra-added', bookingId: viewInvoice.bookingId });
                        } catch { /* ignore */ }
                    }
                    loadData();
                }}
                onCancel={() => setAddExtraOpen(false)}
            />

            {/* ── Payment Monitor (SSE tracker) ──────────────────────── */}
            {Object.values(paymentTrackers).some(t => !t.closed) && (
                <Card
                    size="small"
                    style={{ marginTop: 12, border: '1px solid #d6e4ff', background: '#f8fbff' }}
                    title={<Space><ClockCircleOutlined /> Theo dõi thanh toán</Space>}
                >
                    <Space direction="vertical" style={{ width: '100%' }} size={8}>
                        {Object.values(paymentTrackers).filter(t => !t.closed).map(t => {
                            const secLeft = t.expiresAt ? Math.max(0, dayjs(t.expiresAt).diff(dayjs(nowTick), 'second')) : null;
                            const mm = secLeft != null ? String(Math.floor(secLeft / 60)).padStart(2, '0') : null;
                            const ss = secLeft != null ? String(secLeft % 60).padStart(2, '0') : null;
                            return (
                                <Alert
                                    key={t.bookingId}
                                    showIcon
                                    type={t.paymentStatus === 'PAID' ? 'success' : 'info'}
                                    message={t.paymentStatus === 'PAID' ? `Đơn ${t.bookingId?.slice(0, 8)}: Thanh toán thành công` : `Đơn ${t.bookingId?.slice(0, 8)}: Đang chờ thanh toán`}
                                    description={
                                        <Space direction="vertical" size={2}>
                                            <Text>Số tiền: {Number(t.paymentAmount || 0).toLocaleString('vi-VN')}đ</Text>
                                            {secLeft != null && t.paymentStatus !== 'PAID' && (
                                                <Text type={secLeft <= 60 ? 'danger' : 'secondary'}>Hết hạn: {mm}:{ss}</Text>
                                            )}
                                        </Space>
                                    }
                                    action={
                                        <Button size="small" onClick={() => setPaymentTrackers(prev => ({ ...prev, [t.bookingId]: { ...prev[t.bookingId], closed: true } }))}>
                                            Ẩn
                                        </Button>
                                    }
                                />
                            );
                        })}
                    </Space>
                </Card>
            )}

            {/* ── Modal Tạo thanh toán ────────────────────────────────── */}
            <Modal
                title={<Space><CreditCardOutlined /> Tạo thanh toán – {viewInvoice?.invoiceNumber}</Space>}
                open={paymentModalOpen}
                onCancel={() => setPaymentModalOpen(false)}
                onOk={handleCreatePayment}
                okButtonProps={{ loading: paymentSubmitting }}
                okText={
                    paymentMethod === 'CASH' ? 'Xác nhận thu tiền mặt'
                        : paymentMethod === 'VNPAY' ? 'Gửi thanh toán VNPay'
                            : 'Tạo mã QR tại quầy'
                }
                cancelText="Hủy"
                width="min(520px, 95vw)"
            >
                <Space direction="vertical" style={{ width: '100%' }} size="middle">
                    <Alert
                        type="info" showIcon
                        message={`Hóa đơn: ${viewInvoice?.invoiceNumber}`}
                        description={`Tổng tiền: ${Number(viewInvoice?.totalAmount || 0).toLocaleString('vi-VN')}đ  •  Còn lại: ${Number(viewInvoice?.remainingAmount ?? viewInvoice?.totalAmount ?? 0).toLocaleString('vi-VN')}đ`}
                    />

                    <div>
                        <Text strong>Phương thức thanh toán</Text>
                        <Radio.Group
                            style={{ display: 'flex', marginTop: 8, gap: 12, flexWrap: 'wrap' }}
                            value={paymentMethod}
                            onChange={e => setPaymentMethod(e.target.value)}
                        >
                            <Radio value="VNPAY">VNPay (link)</Radio>
                            <Radio value="QR">QR tại quầy</Radio>
                            <Radio value="CASH">Tiền mặt</Radio>
                        </Radio.Group>
                    </div>

                    {paymentMethod !== 'CASH' && (
                        <div>
                            <Text strong>Chế độ thanh toán</Text>
                            <Radio.Group
                                style={{ display: 'flex', marginTop: 8, gap: 12 }}
                                value={paymentMode}
                                onChange={e => setPaymentMode(e.target.value)}
                            >
                                <Radio value="FULL">Toàn phần</Radio>
                                <Radio value="DEPOSIT">Đặt cọc</Radio>
                            </Radio.Group>
                        </div>
                    )}

                    {paymentMethod !== 'CASH' && paymentMode === 'DEPOSIT' && (
                        <div>
                            <Text strong>Số tiền cọc (VND)</Text>
                            <InputNumber
                                style={{ width: '100%', marginTop: 6 }}
                                min={1000}
                                value={depositAmount}
                                onChange={v => setDepositAmount(Number(v || 0))}
                                formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                parser={v => v.replace(/,/g, '')}
                                addonAfter="đ"
                            />
                        </div>
                    )}

                    {paymentMethod === 'CASH' && (() => {
                        const due = Number(viewInvoice?.remainingAmount ?? viewInvoice?.totalAmount ?? 0);
                        const received = Number(cashAmount || 0);
                        const change = received > 0 ? received - due : 0;
                        return (
                            <Space direction="vertical" style={{ width: '100%' }} size={10}>
                                {/* Số tiền cần thu */}
                                <div style={{ background: '#f6ffed', border: '1px solid #b7eb8f', borderRadius: 8, padding: '8px 14px' }}>
                                    <Text type="secondary" style={{ fontSize: 12 }}>Số tiền cần thu</Text>
                                    <div style={{ fontSize: 20, fontWeight: 700, color: '#52c41a' }}>
                                        {due.toLocaleString('vi-VN')}đ
                                    </div>
                                </div>

                                {/* Số tiền khách đưa */}
                                <div>
                                    <Text strong>Số tiền khách đưa</Text>
                                    <InputNumber
                                        style={{ width: '100%', marginTop: 6 }}
                                        min={0}
                                        value={cashAmount}
                                        onChange={v => setCashAmount(Number(v || 0))}
                                        formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                        parser={v => v.replace(/,/g, '')}
                                        addonAfter="đ"
                                        placeholder={`Mặc định: ${due.toLocaleString('vi-VN')}đ`}
                                        size="large"
                                        autoFocus
                                    />
                                </div>

                                {/* Tiền thừa */}
                                {received > 0 && (
                                    <div style={{
                                        borderRadius: 8, padding: '10px 14px',
                                        background: change >= 0 ? '#e6f4ff' : '#fff2f0',
                                        border: `1px solid ${change >= 0 ? '#91caff' : '#ffccc7'}`,
                                    }}>
                                        {change >= 0 ? (
                                            <>
                                                <Text type="secondary" style={{ fontSize: 12 }}>Tiền thừa trả lại khách</Text>
                                                <div style={{ fontSize: 20, fontWeight: 700, color: '#1677ff' }}>
                                                    {change.toLocaleString('vi-VN')}đ
                                                </div>
                                            </>
                                        ) : (
                                            <>
                                                <Text type="secondary" style={{ fontSize: 12 }}>Còn thiếu</Text>
                                                <div style={{ fontSize: 18, fontWeight: 700, color: '#ff4d4f' }}>
                                                    {Math.abs(change).toLocaleString('vi-VN')}đ
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}

                                {/* Ghi chú */}
                                <div>
                                    <Text strong>Ghi chú</Text>
                                    <Input.TextArea
                                        style={{ marginTop: 6 }}
                                        rows={2}
                                        value={cashNotes}
                                        onChange={e => setCashNotes(e.target.value)}
                                        placeholder="Ghi chú nội bộ (tuỳ chọn)..."
                                    />
                                </div>
                            </Space>
                        );
                    })()}

                    {paymentMethod === 'VNPAY' && (
                        <Card size="small" style={{ background: '#fafcff' }}>
                            <Space direction="vertical" style={{ width: '100%' }} size={8}>
                                <Checkbox
                                    checked={sendEmail}
                                    onChange={e => setSendEmail(e.target.checked)}
                                >
                                    Gửi link thanh toán qua email cho khách
                                </Checkbox>
                                {sendEmail && (
                                    <Input
                                        prefix={<MailOutlined />}
                                        placeholder="Email nhận link thanh toán"
                                        value={receiverEmail}
                                        onChange={e => setReceiverEmail(e.target.value)}
                                    />
                                )}
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                    Link VNPay có hiệu lực 15 phút. Khi bật gửi email, hệ thống sẽ không tự mở tab thanh toán mới.
                                </Text>
                                {paymentDeliveryStatus && (
                                    <Alert
                                        showIcon
                                        type={paymentDeliveryStatus.status === 'SENT' ? 'success' : 'error'}
                                        message={paymentDeliveryStatus.status === 'SENT' ? 'Email đã gửi' : 'Gửi email thất bại'}
                                        description={paymentDeliveryStatus.msg}
                                    />
                                )}
                            </Space>
                        </Card>
                    )}

                    {paymentMethod === 'QR' && (
                        <Alert
                            type="info" showIcon
                            message="QR tại quầy"
                            description="Hệ thống tạo mã QR cho khách quét thanh toán trực tiếp tại quầy."
                        />
                    )}
                </Space>
            </Modal>

            {/* ── Modal QR tại quầy ───────────────────────────────────── */}
            <Modal
                title={<Space><QrcodeOutlined /> Thanh toán QR</Space>}
                open={qrOpen}
                onCancel={() => { setQrOpen(false); setQrData(null); }}
                footer={[
                    <Button key="cancel" onClick={() => { setQrOpen(false); setQrData(null); }}>Đóng</Button>,
                    <Button key="confirm" type="primary" onClick={handleConfirmQrPaid}>
                        Đã nhận tiền – xác nhận PAID
                    </Button>,
                ]}
                width="min(500px, 95vw)"
            >
                {qrData && (
                    <div style={{ textAlign: 'center' }}>
                        <p><strong>Hình thức:</strong> {qrData.paymentModeLabel || qrData.paymentMode}</p>
                        <p><strong>Cần thanh toán:</strong> {Number(qrData.amountToPay || 0).toLocaleString('vi-VN')}đ</p>
                        <p><strong>Nội dung CK:</strong> {qrData.content}</p>
                        <img
                            src={qrData.qrImageUrl} alt="QR Payment"
                            style={{ maxWidth: '100%', border: '1px solid #f0f0f0', borderRadius: 8 }}
                        />
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default BillManagement;
