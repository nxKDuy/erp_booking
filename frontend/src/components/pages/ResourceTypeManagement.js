import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Table, Card, Button, Modal, Form, Input, Select, Space, Tag,
    Popconfirm, Typography, message, Tooltip, Divider, Row, Col
} from 'antd';
import {
    PlusOutlined, EditOutlined, DeleteOutlined, DatabaseOutlined,
    ReloadOutlined, AppstoreAddOutlined, MinusCircleOutlined
} from '@ant-design/icons';
import { moduleAPI, resourceTypeAPI } from '../../services/api';

const { Title, Text } = Typography;
const { TextArea } = Input;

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

/**
 * ResourceTypeManagement - Quản lý loại tài nguyên (Metadata-driven)
 * Cho phép admin định nghĩa các loại tài nguyên với schema thuộc tính động
 */
const ResourceTypeManagement = () => {
    const [resourceTypes, setResourceTypes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [editingType, setEditingType] = useState(null);
    const [form] = Form.useForm();
    const [submitting, setSubmitting] = useState(false);
    const [selectedRowKeys, setSelectedRowKeys] = useState([]);
    const [attributeFields, setAttributeFields] = useState([]);
    const [moduleCatalog, setModuleCatalog] = useState([]);
    const [customUnitPresets, setCustomUnitPresets] = useState([]);
    const [filterKeyword, setFilterKeyword] = useState('');
    const [filterModuleCode, setFilterModuleCode] = useState(undefined);
    const [filterDomainGroup, setFilterDomainGroup] = useState(undefined);

    const PRICING_STRATEGY_OPTIONS = [
        { value: 'HOURLY', label: 'Theo giờ' },
        { value: 'DAILY', label: 'Theo ngày' },
        { value: 'CUSTOM_UNIT', label: 'Theo đơn vị tùy chỉnh' },
    ];

    const moduleOptions = useMemo(() => {
        return (moduleCatalog || []).map((item) => ({
            value: item.moduleCode,
            searchText: [item.moduleCode, item.name, item.domainGroup].filter(Boolean).join(' ').toLowerCase(),
            label: (
                <Space direction="vertical" size={0} style={{ lineHeight: 1.2 }}>
                    <Text strong>{item.moduleCode}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        {item.name}{item.domainGroup ? ` • ${item.domainGroup}` : ''}
                    </Text>
                </Space>
            ),
        }));
    }, [moduleCatalog]);

    const domainOptions = useMemo(() => {
        const grouped = {};
        (moduleCatalog || []).forEach((item) => {
            const domain = item?.domainGroup;
            if (!domain) return;
            grouped[domain] = grouped[domain] || { count: 0 };
            grouped[domain].count += 1;
        });

        return Object.entries(grouped)
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([domain, meta]) => ({
                value: domain,
                searchText: domain.toLowerCase(),
                label: `${domain} (${meta.count} mô-đun ERP)`,
            }));
    }, [moduleCatalog]);

    const filteredResourceTypes = useMemo(() => {
        const filtered = (resourceTypes || []).filter((item) => {
            if (filterModuleCode && item.moduleCode !== filterModuleCode) return false;
            if (filterDomainGroup && item.domainGroup !== filterDomainGroup) return false;
            if (filterKeyword?.trim()) {
                const keyword = filterKeyword.trim().toLowerCase();
                const haystack = [item.code, item.name, item.description, item.moduleCode, item.domainGroup]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();
                if (!haystack.includes(keyword)) return false;
            }
            return true;
        });
        return sortByRecentFirst(filtered);
    }, [filterDomainGroup, filterKeyword, filterModuleCode, resourceTypes]);

    // Load danh sách loại tài nguyên
    const loadResourceTypes = useCallback(async () => {
        setLoading(true);
        try {
            const data = await resourceTypeAPI.getAll();
            setResourceTypes(sortByRecentFirst(Array.isArray(data) ? data : []));
        } catch (error) {
            message.error('Không thể tải danh sách loại tài nguyên!');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadResourceTypes();
    }, [loadResourceTypes]);

    const loadModuleCatalog = useCallback(async () => {
        try {
            const catalog = await moduleAPI.getCatalog();
            setModuleCatalog(Array.isArray(catalog) ? catalog : []);
        } catch (error) {
            setModuleCatalog([]);
            message.warning('Không tải được danh mục module. Bạn vẫn có thể nhập tay.');
        }
    }, []);

    useEffect(() => {
        loadModuleCatalog();
    }, [loadModuleCatalog]);

    // Mở modal tạo mới
    const handleCreate = () => {
        setEditingType(null);
        form.resetFields();
        setAttributeFields([
            { key: 'name', label: 'Tên', inputType: 'text' }
        ]);
        setCustomUnitPresets([
            { minutes: 30, label: 'ca 30 phút' },
            { minutes: 60, label: 'ca 60 phút' },
        ]);
        setModalVisible(true);
    };

    // Mở modal chỉnh sửa
    const handleEdit = (record) => {
        setEditingType(record);
        setAttributeFields(record.attributeSchema || []);
        setCustomUnitPresets(Array.isArray(record.customUnitPresets) ? record.customUnitPresets : []);
        form.setFieldsValue({
            code: record.code,
            name: record.name,
            description: record.description,
            defaultPricingStrategy: record.defaultPricingStrategy,
            domainGroup: record.domainGroup,
            moduleCode: record.moduleCode,
        });
        setModalVisible(true);
    };

    // Xóa loại tài nguyên
    const handleDelete = async (id) => {
        try {
            await resourceTypeAPI.delete(id);
            message.success('Xóa loại tài nguyên thành công!');
            loadResourceTypes();
        } catch (error) {
            message.error(error.message || 'Không thể xóa loại tài nguyên!');
        }
    };

    // Xóa nhiều loại tài nguyên
    const handleDeleteSelected = async () => {
        if (selectedRowKeys.length === 0) {
            message.warning('Vui lòng chọn ít nhất một loại!');
            return;
        }
        setLoading(true);
        try {
            await Promise.all(selectedRowKeys.map(id => resourceTypeAPI.delete(id)));
            message.success(`Đã xóa ${selectedRowKeys.length} loại tài nguyên!`);
            setSelectedRowKeys([]);
            loadResourceTypes();
        } catch (error) {
            message.error('Lỗi khi xóa!');
        } finally {
            setLoading(false);
        }
    };

    // Thêm attribute field
    const addAttributeField = () => {
        setAttributeFields([...attributeFields, { key: '', label: '', inputType: 'text' }]);
    };

    // Xóa attribute field
    const removeAttributeField = (index) => {
        setAttributeFields(attributeFields.filter((_, i) => i !== index));
    };

    // Cập nhật attribute field
    const updateAttributeField = (index, field, value) => {
        const newFields = [...attributeFields];
        newFields[index][field] = value;
        setAttributeFields(newFields);
    };

    const addCustomUnitPreset = () => {
        setCustomUnitPresets((prev) => [...prev, { minutes: 60, label: 'ca 60 phút' }]);
    };

    const removeCustomUnitPreset = (index) => {
        setCustomUnitPresets((prev) => prev.filter((_, i) => i !== index));
    };

    const updateCustomUnitPreset = (index, field, value) => {
        setCustomUnitPresets((prev) => {
            const next = [...prev];
            next[index] = {
                ...next[index],
                [field]: value,
            };
            return next;
        });
    };

    // Submit form
    const handleSubmit = async (values) => {
        setSubmitting(true);
        try {
            // Validate attribute fields
            const hasInvalidFields = attributeFields.some(f => !f.key || !f.label);
            if (hasInvalidFields) {
                message.error('Vui lòng điền đầy đủ Key và Label cho tất cả trường!');
                setSubmitting(false);
                return;
            }

            const data = {
                ...values,
                attributeSchema: attributeFields,
                customUnitPresets: values.defaultPricingStrategy === 'CUSTOM_UNIT'
                    ? (customUnitPresets || [])
                        .map((item) => ({
                            minutes: Number(item?.minutes || 0),
                            label: String(item?.label || '').trim(),
                        }))
                        .filter((item) => item.minutes >= 15 && !!item.label)
                    : [],
            };

            if (editingType) {
                await resourceTypeAPI.update(editingType.id, data);
                message.success('Cập nhật loại tài nguyên thành công!');
            } else {
                await resourceTypeAPI.create(data);
                message.success('Tạo loại tài nguyên thành công!');
            }
            setModalVisible(false);
            loadResourceTypes();
        } catch (error) {
            message.error(error.message || 'Thao tác thất bại!');
        } finally {
            setSubmitting(false);
        }
    };

    // Cột của bảng
    const columns = [
        {
            title: 'Mã',
            dataIndex: 'code',
            key: 'code',
            width: 150,
            render: (code) => <Tag color="blue">{code}</Tag>,
        },
        {
            title: 'Tên loại',
            dataIndex: 'name',
            key: 'name',
        },
        {
            title: 'Mô tả',
            dataIndex: 'description',
            key: 'description',
            ellipsis: true,
        },
        {
            title: 'Lĩnh vực',
            dataIndex: 'domainGroup',
            key: 'domainGroup',
            width: 150,
            render: (value) => value ? <Tag color="geekblue">{value}</Tag> : <Tag>-</Tag>,
        },
        {
            title: 'Module',
            dataIndex: 'moduleCode',
            key: 'moduleCode',
            width: 180,
            render: (value) => value ? <Tag color="purple">{value}</Tag> : <Tag>-</Tag>,
        },
        {
            title: 'Chiến lược giá',
            dataIndex: 'defaultPricingStrategy',
            key: 'defaultPricingStrategy',
            width: 150,
            render: (strategy) => {
                const labelMap = {
                    HOURLY: 'Theo giờ',
                    DAILY: 'Theo ngày',
                    CUSTOM_UNIT: 'Đơn vị tùy chỉnh',
                };
                const colorMap = {
                    HOURLY: 'green',
                    DAILY: 'purple',
                    CUSTOM_UNIT: 'gold',
                };
                return <Tag color={colorMap[strategy] || 'default'}>{labelMap[strategy] || strategy || '-'}</Tag>;
            },
        },
        {
            title: 'Số thuộc tính',
            key: 'attributeCount',
            width: 120,
            render: (_, record) => (
                <Tag color="cyan">{record.attributeSchema?.length || 0} trường</Tag>
            ),
        },
        {
            title: 'Thao tác',
            key: 'actions',
            width: 150,
            render: (_, record) => (
                <Space>
                    <Tooltip title="Chỉnh sửa">
                        <Button
                            type="text"
                            icon={<EditOutlined />}
                            onClick={() => handleEdit(record)}
                        />
                    </Tooltip>
                    <Popconfirm
                        title="Bạn có chắc muốn xóa?"
                        onConfirm={() => handleDelete(record.id)}
                        okText="Xóa"
                        cancelText="Hủy"
                    >
                        <Tooltip title="Xóa">
                            <Button type="text" danger icon={<DeleteOutlined />} />
                        </Tooltip>
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    const rowSelection = {
        selectedRowKeys,
        onChange: (keys) => setSelectedRowKeys(keys),
    };

    return (
        <div style={{ padding: '24px' }}>
            <Card>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
                    <Space>
                        <DatabaseOutlined style={{ fontSize: 24, color: '#1890ff' }} />
                        <Title level={4} style={{ margin: 0 }}>Quản lý loại tài nguyên</Title>
                    </Space>
                    <Space>
                        <Button icon={<ReloadOutlined />} onClick={loadResourceTypes}>
                            Làm mới
                        </Button>
                        {selectedRowKeys.length > 0 && (
                            <Popconfirm
                                title={`Xóa ${selectedRowKeys.length} loại đã chọn?`}
                                onConfirm={handleDeleteSelected}
                                okText="Xóa"
                                cancelText="Hủy"
                            >
                                <Button danger icon={<DeleteOutlined />}>
                                    Xóa ({selectedRowKeys.length})
                                </Button>
                            </Popconfirm>
                        )}
                        <Button type="primary" icon={<PlusOutlined />} onClick={handleCreate}>
                            Thêm loại mới
                        </Button>
                    </Space>
                </div>

                <Row gutter={12} style={{ marginBottom: 12 }}>
                    <Col xs={24} md={10}>
                        <Input.Search
                            allowClear
                            placeholder="Tìm theo mã, tên, mô tả..."
                            value={filterKeyword}
                            onChange={(e) => setFilterKeyword(e.target.value)}
                        />
                    </Col>
                    <Col xs={24} md={7}>
                        <Select
                            allowClear
                            showSearch
                            value={filterModuleCode}
                            placeholder="Lọc theo mô-đun"
                            optionFilterProp="searchText"
                            filterOption={(input, option) => {
                                const keyword = String(input || '').trim().toLowerCase();
                                if (!keyword) return true;
                                return String(option?.searchText || '').includes(keyword);
                            }}
                            options={moduleOptions}
                            onChange={setFilterModuleCode}
                            style={{ width: '100%' }}
                        />
                    </Col>
                    <Col xs={24} md={7}>
                        <Select
                            allowClear
                            showSearch
                            value={filterDomainGroup}
                            placeholder="Lọc theo lĩnh vực"
                            optionFilterProp="searchText"
                            filterOption={(input, option) => {
                                const keyword = String(input || '').trim().toLowerCase();
                                if (!keyword) return true;
                                return String(option?.searchText || '').includes(keyword);
                            }}
                            options={domainOptions}
                            onChange={setFilterDomainGroup}
                            style={{ width: '100%' }}
                        />
                    </Col>
                </Row>

                <Table
                    rowSelection={rowSelection}
                    columns={columns}
                    dataSource={filteredResourceTypes}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10 }}
                />
            </Card>

            {/* Modal tạo/sửa loại tài nguyên */}
            <Modal
                title={editingType ? 'Chỉnh sửa loại tài nguyên' : 'Thêm loại tài nguyên mới'}
                open={modalVisible}
                onCancel={() => setModalVisible(false)}
                footer={null}
                width={700}
            >
                <Form
                    form={form}
                    layout="vertical"
                    onFinish={handleSubmit}
                >
                    <Form.Item
                        name="code"
                        label="Mã loại"
                        rules={[
                            { required: true, message: 'Vui lòng nhập mã!' },
                            { pattern: /^[A-Z_]+$/, message: 'Mã chỉ chứa chữ in hoa và dấu gạch dưới!' },
                        ]}
                    >
                        <Input placeholder="VD: FOOTBALL_FIELD" disabled={!!editingType} />
                    </Form.Item>

                    <Form.Item
                        name="name"
                        label="Tên loại tài nguyên"
                        rules={[{ required: true, message: 'Vui lòng nhập tên!' }]}
                    >
                        <Input placeholder="VD: Sân bóng đá" />
                    </Form.Item>

                    <Form.Item
                        name="description"
                        label="Mô tả"
                    >
                        <TextArea rows={2} placeholder="Mô tả loại tài nguyên" />
                    </Form.Item>

                    <Row gutter={12}>
                        <Col span={12}>
                            <Form.Item
                                name="moduleCode"
                                label="Mô-đun ERP"
                                rules={[{ required: true, message: 'Vui lòng chọn mô-đun!' }]}
                            >
                                <Select
                                    showSearch
                                    allowClear
                                    placeholder="Tìm theo mã mô-đun, tên, lĩnh vực..."
                                    optionFilterProp="searchText"
                                    listHeight={360}
                                    filterOption={(input, option) => {
                                        const keyword = String(input || '').trim().toLowerCase();
                                        if (!keyword) return true;
                                        return String(option?.searchText || '').includes(keyword);
                                    }}
                                    onChange={(value) => {
                                        const selected = moduleCatalog.find((item) => item.moduleCode === value);
                                        if (selected?.domainGroup) {
                                            form.setFieldValue('domainGroup', selected.domainGroup);
                                        }
                                    }}
                                    options={moduleOptions}
                                />
                            </Form.Item>
                        </Col>
                        <Col span={12}>
                            <Form.Item
                                name="domainGroup"
                                label="Nhóm lĩnh vực"
                                rules={[{ required: true, message: 'Vui lòng chọn lĩnh vực!' }]}
                            >
                                <Select
                                    showSearch
                                    allowClear
                                    placeholder="Tìm theo tên lĩnh vực..."
                                    optionFilterProp="searchText"
                                    listHeight={320}
                                    filterOption={(input, option) => {
                                        const keyword = String(input || '').trim().toLowerCase();
                                        if (!keyword) return true;
                                        return String(option?.searchText || '').includes(keyword);
                                    }}
                                    options={domainOptions}
                                />
                            </Form.Item>
                        </Col>
                    </Row>

                    <Form.Item
                        name="defaultPricingStrategy"
                        label="Chiến lược giá mặc định"
                        rules={[{ required: true, message: 'Vui lòng chọn chiến lược!' }]}
                    >
                        <Select placeholder="Chọn chiến lược giá">
                            {PRICING_STRATEGY_OPTIONS.map((option) => (
                                <Select.Option key={option.value} value={option.value}>{option.label}</Select.Option>
                            ))}
                        </Select>
                    </Form.Item>

                    <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => (
                            getFieldValue('defaultPricingStrategy') === 'CUSTOM_UNIT' ? (
                                <>
                                    <Tag color="gold" style={{ marginBottom: 12 }}>
                                        CUSTOM_UNIT: quản trị viên quản lý mẫu đơn vị tính ngay tại loại tài nguyên
                                    </Tag>
                                    <Card size="small" style={{ marginBottom: 12 }}>
                                        <Space direction="vertical" style={{ width: '100%' }} size={8}>
                                            {(customUnitPresets || []).map((preset, index) => (
                                                <Row key={`preset-${index}`} gutter={8}>
                                                    <Col span={10}>
                                                        <Input
                                                            value={preset.label}
                                                            placeholder="Tên mẫu (VD: ca 90 phút)"
                                                            onChange={(e) => updateCustomUnitPreset(index, 'label', e.target.value)}
                                                        />
                                                    </Col>
                                                    <Col span={10}>
                                                        <Input
                                                            value={preset.minutes}
                                                            placeholder="Số phút"
                                                            onChange={(e) => updateCustomUnitPreset(index, 'minutes', e.target.value)}
                                                        />
                                                    </Col>
                                                    <Col span={4}>
                                                        <Button danger icon={<MinusCircleOutlined />} onClick={() => removeCustomUnitPreset(index)} />
                                                    </Col>
                                                </Row>
                                            ))}
                                            <Button type="dashed" onClick={addCustomUnitPreset} icon={<PlusOutlined />}>
                                                Thêm preset đơn vị
                                            </Button>
                                        </Space>
                                    </Card>
                                </>
                            ) : null
                        )}
                    </Form.Item>

                    <Divider orientation="left">
                        <Space>
                            <AppstoreAddOutlined />
                            Sơ đồ thuộc tính động
                        </Space>
                    </Divider>

                    <div style={{ marginBottom: 16 }}>
                        {attributeFields.map((field, index) => (
                            <Card key={index} size="small" style={{ marginBottom: 8 }}>
                                <Row gutter={8}>
                                    <Col span={7}>
                                        <Input
                                            placeholder="Key (vd: area)"
                                            value={field.key}
                                            onChange={(e) => updateAttributeField(index, 'key', e.target.value)}
                                        />
                                    </Col>
                                    <Col span={7}>
                                        <Input
                                            placeholder="Label (vd: Diện tích)"
                                            value={field.label}
                                            onChange={(e) => updateAttributeField(index, 'label', e.target.value)}
                                        />
                                    </Col>
                                    <Col span={7}>
                                        <Select
                                            style={{ width: '100%' }}
                                            placeholder="Loại dữ liệu"
                                            value={field.inputType}
                                            onChange={(value) => updateAttributeField(index, 'inputType', value)}
                                        >
                                            <Select.Option value="text">Văn bản ngắn</Select.Option>
                                            <Select.Option value="number">Số</Select.Option>
                                            <Select.Option value="textarea">Văn bản dài</Select.Option>
                                            <Select.Option value="select">Danh sách chọn</Select.Option>
                                            <Select.Option value="boolean">Có/Không</Select.Option>
                                        </Select>
                                    </Col>
                                    <Col span={3}>
                                        <Button
                                            danger
                                            icon={<MinusCircleOutlined />}
                                            onClick={() => removeAttributeField(index)}
                                            disabled={attributeFields.length === 1}
                                        />
                                    </Col>
                                </Row>
                                {field.inputType === 'select' && (
                                    <Input
                                        placeholder="Options (phân cách bằng dấu phẩy: WiFi,AC,Projector)"
                                        value={field.options?.join(',')}
                                        onChange={(e) => updateAttributeField(index, 'options', e.target.value.split(','))}
                                        style={{ marginTop: 8 }}
                                    />
                                )}
                            </Card>
                        ))}
                        <Button
                            type="dashed"
                            onClick={addAttributeField}
                            block
                            icon={<PlusOutlined />}
                        >
                            Thêm trường
                        </Button>
                    </div>

                    <Form.Item>
                        <Space>
                            <Button type="primary" htmlType="submit" loading={submitting}>
                                {editingType ? 'Cập nhật' : 'Tạo mới'}
                            </Button>
                            <Button onClick={() => setModalVisible(false)}>Hủy</Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default ResourceTypeManagement;
