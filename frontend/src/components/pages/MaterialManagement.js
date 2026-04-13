import React, { useState, useEffect } from 'react';
import {
    Table, Button, Modal, Form, Input, InputNumber, Select,
    Space, Tag, Card, Tabs, message, Popconfirm, Badge, Typography, Tooltip, Empty, Upload, Image
} from 'antd';
import {
    PlusOutlined, EditOutlined, DeleteOutlined,
    CheckCircleOutlined, CloseCircleOutlined,
    ExclamationCircleOutlined, InboxOutlined,
    ReloadOutlined, DownloadOutlined, PrinterOutlined, UploadOutlined, PictureOutlined
} from '@ant-design/icons';
import { materialAPI, resourceTypeAPI, materialCategoryAPI } from '../../services/api';

const { Title, Text } = Typography;
const { TabPane } = Tabs;
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';

const toAbsoluteAssetUrl = (url) => {
    if (!url) return null;
    const normalizedUrl = String(url).trim().replace(/\\+/g, '/');
    if (!normalizedUrl) return null;
    if (/^https?:\/\//i.test(normalizedUrl)) return normalizedUrl;
    return `${API_BASE_URL}${normalizedUrl.startsWith('/') ? '' : '/'}${normalizedUrl}`;
};

const toRecentTimestamp = (item) => {
    const value = item?.updatedAt || item?.modifiedAt || item?.createdAt || item?.lastUpdated;
    if (!value) return 0;
    const ts = new Date(value).getTime();
    return Number.isNaN(ts) ? 0 : ts;
};

const sortByRecentFirst = (items = []) => {
    return [...items].sort((left, right) => {
        const timeDiff = toRecentTimestamp(right) - toRecentTimestamp(left);
        if (timeDiff !== 0) return timeDiff;
        const rightId = Number(right?.id || 0);
        const leftId = Number(left?.id || 0);
        return rightId - leftId;
    });
};

const normalizeHistoryAction = (record) => {
    const action = record?.details?.action || record?.event || '';
    const map = {
        MATERIAL_CREATED: 'Tạo vật tư',
        MATERIAL_UPDATED: 'Cập nhật vật tư',
        MATERIAL_DELETED: 'Xóa vật tư',
        MATERIAL_USAGE_CONFIRMED: 'Xác nhận trừ vật tư',
        MATERIAL_USAGE_SKIPPED: 'Bỏ qua trừ vật tư',
        MATERIAL_AUTO_DEDUCTED: 'Tự động trừ khi hoàn thành',
        MATERIAL_AUTO_DEDUCT_INSUFFICIENT: 'Không đủ tồn kho khi tự động trừ',
        MATERIAL_PENDING_CONFIRM: 'Chờ xác nhận sử dụng',
    };
    return map[action] || record?.message || action || 'Cập nhật';
};

/**
 * Trang Quản lý Vật tư (Material Management)
 * - Tab 1: Danh sách vật tư (CRUD)
 * - Tab 2: Chờ xác nhận (Pending Confirmations)
 */
const MaterialManagement = () => {
    const [materials, setMaterials] = useState([]);
    const [resourceTypes, setResourceTypes] = useState([]);
    const [pendingLogs, setPendingLogs] = useState([]);
    const [historyLogs, setHistoryLogs] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [editingMaterial, setEditingMaterial] = useState(null);
    const [activeTab, setActiveTab] = useState('materials');
    const [form] = Form.useForm();
    const [imageFileList, setImageFileList] = useState([]);
    const [uploadedImageUrl, setUploadedImageUrl] = useState('');
    // Category management state
    const [catModalVisible, setCatModalVisible] = useState(false);
    const [editingCat, setEditingCat] = useState(null);
    const [catForm] = Form.useForm();
    // Theo dõi resourceTypeId để ẩn/hiện "Chế độ trừ kho"
    const watchedResourceTypeId = Form.useWatch('resourceTypeId', form);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [materialsData, typesData, pendingData, catData, historyData] = await Promise.all([
                materialAPI.getAll(),
                resourceTypeAPI.getAll(),
                materialAPI.getPending(),
                materialCategoryAPI.getAll().catch(() => []),
                materialAPI.getHistory(300).catch(() => []),
            ]);
            setMaterials(sortByRecentFirst(Array.isArray(materialsData) ? materialsData : []));
            setResourceTypes(typesData || []);
            setPendingLogs(sortByRecentFirst(Array.isArray(pendingData) ? pendingData : []));
            setCategories(Array.isArray(catData) ? catData : []);
            setHistoryLogs(sortByRecentFirst(Array.isArray(historyData) ? historyData : []));
        } catch (err) {
            message.error('Lỗi tải dữ liệu: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    // ===================================================================
    // CRUD Material
    // ===================================================================

    const handleCreate = () => {
        setEditingMaterial(null);
        form.resetFields();
        setImageFileList([]);
        setUploadedImageUrl('');
        form.setFieldsValue({
            quantityPerBooking: 1,
            stockQuantity: 0,
            deductionMode: 'AUTO_DEDUCT',
            unitPrice: 0,
        });
        setModalVisible(true);
    };

    const handleEdit = (record) => {
        setEditingMaterial(record);
        setImageFileList([]);
        setUploadedImageUrl(record.imageUrl || '');
        form.setFieldsValue({
            name: record.name,
            unit: record.unit,
            quantityPerBooking: record.quantityPerBooking,
            stockQuantity: record.stockQuantity,
            unitPrice: record.unitPrice,
            deductionMode: record.deductionMode,
            resourceTypeId: record.resourceTypeId || undefined,
            materialCategoryId: record.materialCategoryId || undefined,
            imageUrl: record.imageUrl || null,
        });
        setModalVisible(true);
    };

    const handleDelete = async (id) => {
        try {
            await materialAPI.delete(id);
            message.success('Đã xóa vật tư');
            loadData();
        } catch (err) {
            message.error('Lỗi xóa: ' + err.message);
        }
    };

    const handleSubmit = async () => {
        try {
            const values = await form.validateFields();
            // Nếu không gắn loại tài nguyên thì bỏ các trường liên quan
            const payload = {
                ...values,
                imageUrl: uploadedImageUrl || values.imageUrl || null,
                // Gửi null thay vì undefined để backend phân biệt rõ "không chọn"
                resourceTypeId: values.resourceTypeId || null,
                materialCategoryId: values.materialCategoryId || null,
                // Nếu không gắn loại tài nguyên, deductionMode mặc định AUTO_DEDUCT
                deductionMode: values.resourceTypeId ? (values.deductionMode || 'AUTO_DEDUCT') : 'AUTO_DEDUCT',
            };
            let savedMaterial;
            if (editingMaterial) {
                savedMaterial = await materialAPI.update(editingMaterial.id, payload);
                message.success('Đã cập nhật vật tư');
            } else {
                savedMaterial = await materialAPI.create(payload);
                message.success('Đã tạo vật tư mới');
            }

            const pickedImage = (imageFileList || []).map((item) => item.originFileObj).filter(Boolean)[0];
            if (pickedImage && savedMaterial?.id) {
                const uploaded = await materialAPI.uploadImage(savedMaterial.id, pickedImage);
                setUploadedImageUrl(uploaded?.imageUrl || '');
                message.success('Đã tải ảnh vật tư thành công');
            }

            setModalVisible(false);
            setImageFileList([]);
            setUploadedImageUrl('');
            loadData();
        } catch (err) {
            if (err.errorFields) return; // Form validation
            message.error('Lỗi: ' + err.message);
        }
    };

    // ===================================================================
    // Confirm / Skip Usage
    // ===================================================================

    const handleConfirmUsage = async (logId) => {
        try {
            await materialAPI.confirmUsage(logId);
            message.success('Đã xác nhận trừ vật tư');
            loadData();
        } catch (err) {
            message.error('Lỗi: ' + err.message);
        }
    };

    const handleSkipUsage = async (logId) => {
        try {
            await materialAPI.skipUsage(logId);
            message.success('Đã bỏ qua vật tư');
            loadData();
        } catch (err) {
            message.error('Lỗi: ' + err.message);
        }
    };

    const handleExportCsv = () => {
        const rowsSource = activeTab === 'pending' ? pendingLogs : activeTab === 'history' ? historyLogs : materials;
        if (!rowsSource.length) {
            message.warning('Không có dữ liệu để xuất CSV');
            return;
        }

        const rows = activeTab === 'pending'
            ? rowsSource.map((r) => ({
                id: r.id,
                materialName: r.materialName,
                quantityUsed: r.quantityUsed,
                resourceName: r.resourceName,
                customerName: r.customerName,
                status: r.status,
                createdAt: r.createdAt,
            }))
            : activeTab === 'history'
                ? rowsSource.map((r) => ({
                    id: r.id,
                    action: normalizeHistoryAction(r),
                    materialName: r?.details?.materialName || '-',
                    stockBefore: r?.details?.stockBefore ?? '',
                    stockAfter: r?.details?.stockAfter ?? '',
                    stockDelta: r?.details?.stockDelta ?? '',
                    actor: r?.details?.actorUsername || r?.actorUsername || 'SYSTEM',
                    status: r.status,
                    createdAt: r.createdAt,
                }))
                : rowsSource.map((r) => ({
                    id: r.id,
                    name: r.name,
                    unit: r.unit,
                    quantityPerBooking: r.quantityPerBooking,
                    stockQuantity: r.stockQuantity,
                    unitPrice: Number(r.unitPrice || 0),
                    deductionMode: r.deductionMode,
                    status: r.status,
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
        link.download = `${activeTab}-materials-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        message.success('Đã xuất CSV dữ liệu vật tư');
    };

    const handlePrint = () => {
        const rowsSource = activeTab === 'pending' ? pendingLogs : activeTab === 'history' ? historyLogs : materials;
        const w = window.open('', '_blank', 'width=1000,height=700');
        if (!w) {
            message.error('Trình duyệt chặn popup in báo cáo');
            return;
        }

        const rows = activeTab === 'pending'
            ? rowsSource.map((r, i) => `
                <tr><td>${i + 1}</td><td>${r.materialName || ''}</td><td>${r.quantityUsed || 0}</td><td>${r.resourceName || ''}</td><td>${r.customerName || ''}</td><td>${r.status || ''}</td></tr>
            `).join('')
            : activeTab === 'history'
                ? rowsSource.map((r, i) => `
                <tr>
                    <td>${i + 1}</td>
                    <td>${normalizeHistoryAction(r)}</td>
                    <td>${r?.details?.materialName || '-'}</td>
                    <td>${r?.details?.stockBefore ?? ''}</td>
                    <td>${r?.details?.stockAfter ?? ''}</td>
                    <td>${r?.details?.stockDelta ?? ''}</td>
                    <td>${r?.details?.actorUsername || r?.actorUsername || 'SYSTEM'}</td>
                    <td>${r.status || ''}</td>
                </tr>
            `).join('')
                : rowsSource.map((r, i) => `
                <tr><td>${i + 1}</td><td>${r.name || ''}</td><td>${r.unit || ''}</td><td>${r.quantityPerBooking || 0}</td><td>${r.stockQuantity || 0}</td><td>${Number(r.unitPrice || 0).toLocaleString('vi-VN')}đ</td><td>${r.status || ''}</td></tr>
            `).join('');

        const header = activeTab === 'pending'
            ? '<tr><th>#</th><th>Vật tư</th><th>SL dùng</th><th>Tài nguyên</th><th>Khách hàng</th><th>Trạng thái</th></tr>'
            : activeTab === 'history'
                ? '<tr><th>#</th><th>Hành động</th><th>Vật tư</th><th>Tồn trước</th><th>Tồn sau</th><th>Chênh lệch</th><th>Người thao tác</th><th>Trạng thái</th></tr>'
                : '<tr><th>#</th><th>Tên</th><th>Đơn vị</th><th>SL/Booking</th><th>Tồn kho</th><th>Đơn giá</th><th>Trạng thái</th></tr>';

        w.document.write(`
            <html><head><title>Báo cáo vật tư</title>
            <style>body{font-family:Arial;padding:24px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;font-size:12px}th{background:#fafafa}</style>
            </head><body>
            <h2>Báo cáo vật tư - ${activeTab === 'pending' ? 'Chờ xác nhận' : 'Danh sách vật tư'}</h2>
            <table><thead>${header}</thead><tbody>${rows}</tbody></table>
            </body></html>
        `);
        w.document.close();
        w.focus();
        w.print();
    };

    // ===================================================================
    // Table Columns - Materials
    // ===================================================================

    const materialColumns = [
        {
            title: 'Ảnh',
            dataIndex: 'imageUrl',
            key: 'imageUrl',
            width: 80,
            render: (value, record) => {
                const src = toAbsoluteAssetUrl(value || record?.imageUrl);
                if (!src) {
                    return <PictureOutlined style={{ color: '#bfbfbf' }} />;
                }
                return (
                    <Image
                        src={src}
                        alt={record?.name || 'material-image'}
                        width={44}
                        height={44}
                        style={{ objectFit: 'cover', borderRadius: 8 }}
                    />
                );
            }
        },
        {
            title: 'Tên vật tư',
            dataIndex: 'name',
            key: 'name',
            width: 320,
            render: (text, record) => (
                <span style={{ display: 'inline-flex', flexDirection: 'column', maxWidth: 300 }}>
                    <Tooltip title={text}>
                        <Text strong style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>{text}</Text>
                    </Tooltip>
                    {record.materialCategoryName && (
                        <Tag
                            color={categories.find(c => c.id === record.materialCategoryId)?.color || 'default'}
                            style={{ marginLeft: 6, fontSize: 11 }}
                        >
                            {record.materialCategoryName}
                        </Tag>
                    )}
                </span>
            ),
        },
        {
            title: 'Đơn vị',
            dataIndex: 'unit',
            key: 'unit',
            width: 80,
        },
        {
            title: 'SL/Booking',
            dataIndex: 'quantityPerBooking',
            key: 'quantityPerBooking',
            width: 100,
            align: 'center',
        },
        {
            title: 'Tồn kho',
            dataIndex: 'stockQuantity',
            key: 'stockQuantity',
            width: 100,
            align: 'center',
            render: (val) => (
                <Tag color={val > 10 ? 'green' : val > 0 ? 'orange' : 'red'}>
                    {val}
                </Tag>
            ),
        },
        {
            title: 'Đơn giá',
            dataIndex: 'unitPrice',
            key: 'unitPrice',
            width: 120,
            render: (val) => val ? `${Number(val).toLocaleString('vi-VN')} ₫` : '-',
        },
        {
            title: 'Chế độ trừ',
            dataIndex: 'deductionMode',
            key: 'deductionMode',
            width: 150,
            render: (mode) => (
                <Tag color={mode === 'AUTO_DEDUCT' ? 'blue' : 'orange'}
                    icon={mode === 'AUTO_DEDUCT' ? <CheckCircleOutlined /> : <ExclamationCircleOutlined />}>
                    {mode === 'AUTO_DEDUCT' ? 'Tự động' : 'Cần xác nhận'}
                </Tag>
            ),
        },
        {
            title: 'Loại tài nguyên',
            dataIndex: 'resourceTypeName',
            key: 'resourceTypeName',
            width: 160,
            render: (v) => v
                ? <Tag color="geekblue">{v}</Tag>
                : <Tag color="default">Độc lập</Tag>,
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            width: 100,
            render: (status) => (
                <Tag color={status === 'ACTIVE' ? 'green' : 'default'}>
                    {status === 'ACTIVE' ? 'Hoạt động' : 'Ngưng'}
                </Tag>
            ),
        },
        {
            title: 'Thao tác',
            key: 'actions',
            width: 120,
            render: (_, record) => (
                <Space>
                    <Tooltip title="Sửa">
                        <Button type="link" icon={<EditOutlined />}
                            onClick={() => handleEdit(record)} />
                    </Tooltip>
                    <Popconfirm title="Xóa vật tư này?"
                        onConfirm={() => handleDelete(record.id)}>
                        <Button type="link" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    const historyColumns = [
        {
            title: 'Hành động',
            key: 'action',
            width: 260,
            render: (_, record) => <Text strong>{normalizeHistoryAction(record)}</Text>,
        },
        {
            title: 'Vật tư',
            key: 'materialName',
            width: 240,
            render: (_, record) => record?.details?.materialName || '-',
        },
        {
            title: 'Tồn kho',
            key: 'stockChange',
            width: 170,
            render: (_, record) => {
                const before = record?.details?.stockBefore;
                const after = record?.details?.stockAfter;
                const delta = Number(record?.details?.stockDelta ?? 0);
                const color = delta > 0 ? '#52c41a' : delta < 0 ? '#f5222d' : '#595959';
                return (
                    <Space direction="vertical" size={0}>
                        <Text>{before ?? '-'} → {after ?? '-'}</Text>
                        <Text style={{ color, fontSize: 12 }}>{delta > 0 ? `+${delta}` : `${delta}`}</Text>
                    </Space>
                );
            },
        },
        {
            title: 'Người thao tác',
            key: 'actor',
            width: 160,
            render: (_, record) => record?.details?.actorUsername || record?.actorUsername || 'SYSTEM',
        },
        {
            title: 'Thời gian',
            dataIndex: 'createdAt',
            key: 'createdAt',
            width: 180,
            render: (val) => val ? new Date(val).toLocaleString('vi-VN') : '-',
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            width: 120,
            render: (status) => {
                const color = status === 'SUCCESS' ? 'green' : status === 'FAILED' ? 'red' : 'blue';
                return <Tag color={color}>{status || 'N/A'}</Tag>;
            },
        },
    ];

    // ===================================================================
    // Table Columns - Pending Confirmations
    // ===================================================================

    const pendingColumns = [
        {
            title: 'Vật tư',
            dataIndex: 'materialName',
            key: 'materialName',
            render: (text) => <Text strong>{text}</Text>,
        },
        {
            title: 'Số lượng',
            dataIndex: 'quantityUsed',
            key: 'quantityUsed',
            width: 100,
            align: 'center',
            render: (val, record) => `${val} ${record.materialUnit || ''}`,
        },
        {
            title: 'Khách hàng',
            dataIndex: 'customerName',
            key: 'customerName',
        },
        {
            title: 'Tài nguyên',
            dataIndex: 'resourceName',
            key: 'resourceName',
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            width: 140,
            render: (status) => {
                const config = {
                    'PENDING_CONFIRM': { color: 'orange', text: 'Chờ xác nhận' },
                    'CONFIRMED': { color: 'green', text: 'Đã xác nhận' },
                    'SKIPPED': { color: 'default', text: 'Bỏ qua' },
                    'DEDUCTED': { color: 'blue', text: 'Đã trừ' },
                    'INSUFFICIENT_STOCK': { color: 'red', text: 'Thiếu hàng' },
                };
                const c = config[status] || { color: 'default', text: status };
                return <Tag color={c.color}>{c.text}</Tag>;
            },
        },
        {
            title: 'Ngày tạo',
            dataIndex: 'createdAt',
            key: 'createdAt',
            width: 160,
            render: (val) => val ? new Date(val).toLocaleString('vi-VN') : '-',
        },
        {
            title: 'Thao tác',
            key: 'actions',
            width: 200,
            render: (_, record) => record.status === 'PENDING_CONFIRM' ? (
                <Space>
                    <Button type="primary" size="small"
                        icon={<CheckCircleOutlined />}
                        onClick={() => handleConfirmUsage(record.id)}
                        style={{ backgroundColor: '#52c41a', borderColor: '#52c41a' }}>
                        Xác nhận
                    </Button>
                    <Popconfirm title="Bỏ qua vật tư này? (Khách không sử dụng)"
                        onConfirm={() => handleSkipUsage(record.id)}>
                        <Button size="small" icon={<CloseCircleOutlined />}>
                            Bỏ qua
                        </Button>
                    </Popconfirm>
                </Space>
            ) : null,
        },
    ];

    return (
        <div style={{ padding: '16px' }}>
            <Tabs activeKey={activeTab} onChange={setActiveTab}
                tabBarExtraContent={
                    <Space>
                        <Button icon={<ReloadOutlined />} onClick={loadData}>
                            Tải lại
                        </Button>
                        <Button icon={<DownloadOutlined />} onClick={handleExportCsv}>
                            Xuất CSV
                        </Button>
                        <Button icon={<PrinterOutlined />} onClick={handlePrint}>
                            In báo cáo
                        </Button>
                    </Space>
                }>
                {/* Tab 1: Danh sách vật tư */}
                <TabPane tab={<span><InboxOutlined /> Danh sách vật tư</span>} key="materials">
                    <Card
                        title={<Title level={5} style={{ margin: 0 }}>Vật tư tiêu hao</Title>}
                        extra={
                            <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                                Thêm vật tư
                            </Button>
                        }
                    >
                        <Table
                            columns={materialColumns}
                            dataSource={materials}
                            rowKey="id"
                            loading={loading}
                            pagination={{ pageSize: 10 }}
                            scroll={{ x: 1200 }}
                            locale={{
                                emptyText: <Empty description="Chưa có vật tư nào" />
                            }}
                        />
                    </Card>
                </TabPane>

                {/* Tab 2: Chờ xác nhận */}
                <TabPane
                    tab={
                        <Badge count={pendingLogs.length} offset={[10, 0]}>
                            <span><ExclamationCircleOutlined /> Chờ xác nhận</span>
                        </Badge>
                    }
                    key="pending"
                >
                    <Card title={<Title level={5} style={{ margin: 0 }}>Vật tư chờ xác nhận</Title>}>
                        <Table
                            columns={pendingColumns}
                            dataSource={pendingLogs}
                            rowKey="id"
                            loading={loading}
                            pagination={{ pageSize: 10 }}
                            locale={{
                                emptyText: <Empty description="Không có vật tư nào chờ xác nhận" />
                            }}
                        />
                    </Card>
                </TabPane>

                <TabPane tab={<span>Lịch sử thay đổi</span>} key="history">
                    <Card title={<Title level={5} style={{ margin: 0 }}>Lịch sử thay đổi vật tư</Title>}>
                        <Table
                            columns={historyColumns}
                            dataSource={historyLogs}
                            rowKey="id"
                            loading={loading}
                            pagination={{ pageSize: 10 }}
                            scroll={{ x: 980 }}
                            locale={{
                                emptyText: <Empty description="Chưa có lịch sử thay đổi" />
                            }}
                        />
                    </Card>
                </TabPane>

                {/* Tab 3: Loại vật tư */}
                <TabPane tab={<span>Loại vật tư</span>} key="categories">
                    <Card
                        title={<Title level={5} style={{ margin: 0 }}>Danh mục vật tư</Title>}
                        extra={
                            <Button type="primary" icon={<PlusOutlined />}
                                onClick={() => { setEditingCat(null); catForm.resetFields(); setCatModalVisible(true); }}>
                                Thêm loại
                            </Button>
                        }
                    >
                        <Table
                            dataSource={categories}
                            rowKey="id"
                            loading={loading}
                            pagination={{ pageSize: 20 }}
                            locale={{ emptyText: <Empty description="Chưa có loại vật tư nào" /> }}
                            columns={[
                                {
                                    title: 'Tên', dataIndex: 'name',
                                    render: (v, r) => (
                                        <span>
                                            <span style={{ marginRight: 6 }}>{r.icon}</span>
                                            <Tag color={r.color}>{v}</Tag>
                                        </span>
                                    ),
                                },
                                { title: 'Mô tả', dataIndex: 'description', render: v => v || '-' },
                                {
                                    title: 'Thứ tự', dataIndex: 'sortOrder', width: 80, align: 'center',
                                },
                                {
                                    title: 'Thao tác', key: 'actions', width: 120,
                                    render: (_, r) => (
                                        <Space>
                                            <Button size="small" icon={<EditOutlined />}
                                                onClick={() => {
                                                    setEditingCat(r);
                                                    catForm.setFieldsValue({
                                                        name: r.name,
                                                        description: r.description,
                                                        color: r.color || '#1677ff',
                                                        icon: r.icon || '',
                                                        sortOrder: r.sortOrder || 0,
                                                    });
                                                    setCatModalVisible(true);
                                                }}>Sửa</Button>
                                            <Popconfirm
                                                title="Xóa loại vật tư này?"
                                                onConfirm={async () => {
                                                    await materialCategoryAPI.delete(r.id);
                                                    message.success('Đã xóa');
                                                    loadData();
                                                }}
                                                okText="Xóa" cancelText="Hủy"
                                            >
                                                <Button size="small" danger icon={<DeleteOutlined />} />
                                            </Popconfirm>
                                        </Space>
                                    ),
                                },
                            ]}
                        />
                    </Card>
                </TabPane>
            </Tabs>

            {/* Modal Thêm/Sửa vật tư */}
            <Modal
                title={editingMaterial ? 'Cập nhật vật tư' : 'Thêm vật tư mới'}
                open={modalVisible}
                onOk={handleSubmit}
                onCancel={() => {
                    setModalVisible(false);
                    setImageFileList([]);
                    setUploadedImageUrl('');
                }}
                okText={editingMaterial ? 'Cập nhật' : 'Tạo mới'}
                cancelText="Hủy"
                width={520}
            >
                <Form form={form} layout="vertical">
                    <Form.Item name="imageUrl" hidden>
                        <Input />
                    </Form.Item>

                    <Form.Item label="Ảnh vật tư">
                        <Space direction="vertical" style={{ width: '100%' }}>
                            {uploadedImageUrl && (
                                <Image
                                    src={toAbsoluteAssetUrl(uploadedImageUrl)}
                                    alt="material-preview"
                                    width={120}
                                    height={120}
                                    style={{ objectFit: 'cover', borderRadius: 10 }}
                                />
                            )}
                            <Upload
                                beforeUpload={() => false}
                                accept="image/*"
                                maxCount={1}
                                fileList={imageFileList}
                                onChange={({ fileList }) => setImageFileList(fileList)}
                                onRemove={() => setImageFileList([])}
                            >
                                <Button icon={<UploadOutlined />}>Chọn ảnh từ thiết bị</Button>
                            </Upload>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                Ảnh sẽ được lưu khi bấm Tạo mới/Cập nhật.
                            </Text>
                        </Space>
                    </Form.Item>

                    <Form.Item name="name" label="Tên vật tư"
                        rules={[{ required: true, message: 'Nhập tên vật tư' }]}>
                        <Input placeholder="VD: Nước suối Aquafina, Khăn tắm..." />
                    </Form.Item>

                    <Space style={{ width: '100%' }} size="middle">
                        <Form.Item name="unit" label="Đơn vị"
                            rules={[{ required: true, message: 'Nhập đơn vị' }]}
                            style={{ flex: 1 }}>
                            <Input placeholder="chai, cái, bộ..." />
                        </Form.Item>

                        <Form.Item name="quantityPerBooking" label="SL / Booking"
                            rules={[{ required: true, message: 'Nhập số lượng' }]}
                            style={{ flex: 1 }}>
                            <InputNumber min={1} style={{ width: '100%' }} />
                        </Form.Item>
                    </Space>

                    <Space style={{ width: '100%' }} size="middle">
                        <Form.Item name="stockQuantity" label="Tồn kho hiện tại"
                            style={{ flex: 1 }}>
                            <InputNumber min={0} style={{ width: '100%' }} />
                        </Form.Item>

                        <Form.Item name="unitPrice" label="Đơn giá (₫)"
                            style={{ flex: 1 }}>
                            <InputNumber min={0} style={{ width: '100%' }}
                                formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')} />
                        </Form.Item>
                    </Space>

                    {/* Chế độ trừ kho – chỉ hiện khi gắn với loại tài nguyên */}
                    {watchedResourceTypeId && (
                        <Form.Item
                            name="deductionMode"
                            label="Chế độ trừ kho"
                            rules={[{ required: true, message: 'Chọn chế độ trừ kho' }]}
                            extra="Áp dụng khi vật tư được tự động tính vào booking"
                        >
                            <Select>
                                <Select.Option value="AUTO_DEDUCT">
                                    Tự động trừ khi hoàn thành
                                </Select.Option>
                                <Select.Option value="CONFIRM_REQUIRED">
                                    Cần xác nhận (admin quyết định)
                                </Select.Option>
                            </Select>
                        </Form.Item>
                    )}

                    {/* Danh mục vật tư */}
                    <Form.Item
                        name="materialCategoryId"
                        label="Danh mục vật tư"
                        extra="Phân loại để dễ tìm kiếm khi thêm vào hóa đơn"
                    >
                        <Select placeholder="Chọn danh mục... (tùy chọn)" allowClear>
                            {categories.map(c => (
                                <Select.Option key={c.id} value={c.id}>
                                    <span style={{ color: c.color }}>{c.icon} {c.name}</span>
                                </Select.Option>
                            ))}
                        </Select>
                    </Form.Item>

                    {/* Loại tài nguyên — tùy chọn */}
                    <Form.Item
                        name="resourceTypeId"
                        label="Gắn với Loại tài nguyên"
                        extra={
                            <span style={{ color: '#888', fontSize: 12 }}>
                                Nếu chọn: vật tư tự động áp dụng cho booking của loại tài nguyên này.
                                Nếu để trống: vật tư độc lập, chỉ thêm thủ công vào hóa đơn.
                            </span>
                        }
                    >
                        <Select placeholder="Để trống nếu vật tư độc lập..." allowClear>
                            {resourceTypes.map(rt => (
                                <Select.Option key={rt.id} value={rt.id}>
                                    {rt.name} ({rt.code})
                                </Select.Option>
                            ))}
                        </Select>
                    </Form.Item>
                </Form>
            </Modal>

            {/* Modal thêm/sửa loại vật tư */}
            <Modal
                title={editingCat ? 'Sửa loại vật tư' : 'Thêm loại vật tư'}
                open={catModalVisible}
                onCancel={() => { setCatModalVisible(false); catForm.resetFields(); setEditingCat(null); }}
                onOk={async () => {
                    try {
                        const v = await catForm.validateFields();
                        if (editingCat) {
                            await materialCategoryAPI.update(editingCat.id, v);
                            message.success('Đã cập nhật');
                        } else {
                            await materialCategoryAPI.create(v);
                            message.success('Đã tạo loại vật tư');
                        }
                        setCatModalVisible(false);
                        catForm.resetFields();
                        setEditingCat(null);
                        loadData();
                    } catch (e) {
                        if (e?.message) message.error(e.message);
                    }
                }}
                okText={editingCat ? 'Cập nhật' : 'Tạo'}
                cancelText="Hủy"
                width={400}
            >
                <Form form={catForm} layout="vertical" initialValues={{ color: '#1677ff', icon: '', sortOrder: 0 }}>
                    <Form.Item name="name" label="Tên danh mục" rules={[{ required: true, message: 'Nhập tên' }]}>
                        <Input placeholder="VD: Đồ uống, Dụng cụ thể thao..." />
                    </Form.Item>
                    <Form.Item name="description" label="Mô tả">
                        <Input.TextArea rows={2} placeholder="Mô tả ngắn..." />
                    </Form.Item>
                    <Space>
                        <Form.Item name="color" label="Màu hiển thị">
                            <Input type="color" style={{ width: 60, height: 32, padding: 2 }} />
                        </Form.Item>
                        <Form.Item name="icon" label="Biểu tượng (emoji)">
                            <Input placeholder="Emoji hoặc để trống" style={{ width: 120 }} maxLength={4} />
                        </Form.Item>
                        <Form.Item name="sortOrder" label="Thứ tự">
                            <InputNumber min={0} style={{ width: 80 }} />
                        </Form.Item>
                    </Space>
                </Form>
            </Modal>
        </div>
    );
};

export default MaterialManagement;
