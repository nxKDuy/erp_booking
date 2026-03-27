import React, { useState, useEffect, useCallback } from 'react';
import {
    Card, Table, Button, Modal, Form, Input, InputNumber, message,
    Space, Tag, Row, Col, Tree, Typography, Divider, List, Avatar, Select,
    Popconfirm, Empty
} from 'antd';
import {
    PlusOutlined, EditOutlined, DeleteOutlined, GiftOutlined,
    FolderOutlined, FileOutlined, ReloadOutlined
} from '@ant-design/icons';
import { resourceAPI, comboAPI } from '../../services/api';
import './ComboManagement.css';

const { Text } = Typography;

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
 * Combo Management Component
 * Quản lý gói Combo dịch vụ
 */
const ComboManagement = () => {
    const [combos, setCombos] = useState([]);
    const [resources, setResources] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [editingCombo, setEditingCombo] = useState(null);
    const [form] = Form.useForm();
    const [selectedItems, setSelectedItems] = useState([]);
    const [submitting, setSubmitting] = useState(false);
    const [selectedRowKeys, setSelectedRowKeys] = useState([]);
    const resourceTypes = Array.from(new Set((resources || []).map(r => r.type).filter(Boolean)));

    /**
     * Fetch data
     */
    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [comboData, resourceData] = await Promise.all([
                comboAPI.getAll(),
                resourceAPI.getAll()
            ]);
            setCombos(sortByRecentFirst(Array.isArray(comboData) ? comboData : []));
            setResources(Array.isArray(resourceData) ? resourceData : []);
        } catch (error) {
            message.error('Không thể tải dữ liệu!');
            setCombos([]);
            setResources([]);
        } finally {
            setLoading(false);
        }
    }, []);

    /**
     * Mở modal
     */
    const showModal = (combo = null) => {
        if (combo) {
            setEditingCombo(combo);
            setSelectedItems(combo.items || []);
            form.setFieldsValue({
                name: combo.name,
                description: combo.description,
                discountPercent: combo.discountPercent,
                minBookingAmount: combo.minBookingAmount,
                maxDiscountAmount: combo.maxDiscountAmount,
                applicableResourceTypes: combo.applicableResourceTypes || [],
            });
        } else {
            setEditingCombo(null);
            setSelectedItems([]);
            form.resetFields();
        }
        setModalVisible(true);
    };

    /**
     * Thêm item vào combo
     */
    const addItemToCombo = (item, isCombo = false) => {
        const keyToCheck = `${item.id}`;
        if (selectedItems.some(i => `${i.itemId || i.id}` === keyToCheck)) {
            message.warning('Item này đã có trong combo');
            return;
        }
        const newItem = {
            id: `${item.id}`,
            itemId: item.id,
            name: item.name,
            itemType: isCombo ? 'COMBO' : 'RESOURCE',
            price: isCombo ? item.finalPrice : item.basePrice,
            children: isCombo ? (item.items || []) : undefined,
        };
        setSelectedItems([...selectedItems, newItem]);
    };

    /**
     * Xóa item khỏi combo
     */
    const removeItemFromCombo = (itemId) => {
        setSelectedItems(selectedItems.filter(i => i.id !== itemId));
    };

    /**
     * Tính tổng giá
     */
    const calculateTotal = () => {
        return selectedItems.reduce((sum, item) => sum + (item.price || 0), 0);
    };

    /**
     * Submit form
     */
    const handleSubmit = async (values) => {
        if (submitting) return; // Prevent duplicate submission
        setSubmitting(true);
        try {
            const totalPrice = calculateTotal();
            const finalPrice = totalPrice * (1 - (values.discountPercent || 0) / 100);

            const comboData = {
                ...values,
                items: selectedItems,
                totalPrice,
                finalPrice: Math.round(finalPrice),
                status: 'ACTIVE',
            };

            if (editingCombo) {
                await comboAPI.update(editingCombo.id, comboData);
                message.success('Cập nhật combo thành công!');
            } else {
                await comboAPI.create(comboData);
                message.success('Tạo combo thành công!');
            }

            setModalVisible(false);
            form.resetFields();
            setSelectedItems([]);
            fetchData();
        } catch (error) {
            message.error('Lỗi khi lưu combo!');
        } finally {
            setSubmitting(false);
        }
    };

    /**
     * Xóa combo
     */
    const handleDelete = async (id) => {
        try {
            await comboAPI.delete(id);
            message.success('Xóa combo thành công!');
            fetchData();
        } catch (error) {
            message.error('Lỗi khi xóa');
        }
    };

    /**
     * Xóa nhiều combo đã chọn
     */
    const handleDeleteSelected = async () => {
        if (selectedRowKeys.length === 0) {
            message.warning('Vui lòng chọn ít nhất một combo!');
            return;
        }
        setLoading(true);
        try {
            await Promise.all(selectedRowKeys.map(id => comboAPI.delete(id)));
            message.success(`Đã xóa ${selectedRowKeys.length} combo!`);
            setSelectedRowKeys([]);
            fetchData();
        } catch (error) {
            message.error('Lỗi khi xóa!');
        } finally {
            setLoading(false);
        }
    };

    // Row selection config
    const rowSelection = {
        selectedRowKeys,
        onChange: (keys) => setSelectedRowKeys(keys),
        selections: [
            Table.SELECTION_ALL,
            Table.SELECTION_INVERT,
            Table.SELECTION_NONE,
        ],
    };

    /**
     * Render tree structure cho Composite Pattern
     */
    const renderComboTree = (combo) => {
        const treeData = [
            {
                title: (
                    <Space>
                        <GiftOutlined style={{ color: '#eb2f96' }} />
                        <Text strong>{combo.name}</Text>
                        <Tag color="purple">COMPOSITE</Tag>
                    </Space>
                ),
                key: combo.id,
                children: combo.items?.map(item => ({
                    title: (
                        <Space>
                            {item.itemType === 'COMBO' ? (
                                <FolderOutlined style={{ color: '#1890ff' }} />
                            ) : (
                                <FileOutlined style={{ color: '#52c41a' }} />
                            )}
                            <Text>{item.name}</Text>
                            <Tag color={item.itemType === 'COMBO' ? 'blue' : 'green'}>
                                {item.itemType === 'COMBO' ? 'COMPOSITE' : 'LEAF'}
                            </Tag>
                            <Text type="secondary">
                                {item.price?.toLocaleString('vi-VN')}đ
                            </Text>
                        </Space>
                    ),
                    key: item.id,
                    isLeaf: item.itemType !== 'COMBO',
                })),
            },
        ];

        return <Tree treeData={treeData} defaultExpandAll showLine />;
    };

    const columns = [
        {
            title: 'Tên Combo',
            dataIndex: 'name',
            key: 'name',
            width: 200,
            render: (text, record) => (
                <Space direction="vertical" size={0}>
                    <Space>
                        <GiftOutlined style={{ color: '#eb2f96' }} />
                        <Text strong>{text}</Text>
                    </Space>
                    <Text type="secondary" style={{ fontSize: 12 }}>{record.description}</Text>
                </Space>
            ),
        },
        {
            title: 'Cấu trúc (Composite)',
            key: 'structure',
            width: 300,
            render: (_, record) => renderComboTree(record),
        },
        {
            title: 'Tổng giá gốc',
            dataIndex: 'totalPrice',
            key: 'totalPrice',
            width: 120,
            render: (price) => (
                <Text delete type="secondary">{price?.toLocaleString('vi-VN')}đ</Text>
            ),
        },
        {
            title: 'Giảm giá',
            dataIndex: 'discountPercent',
            key: 'discountPercent',
            width: 80,
            render: (d) => <Tag color="red">-{d || 0}%</Tag>,
        },
        {
            title: 'Giá Combo',
            dataIndex: 'finalPrice',
            key: 'finalPrice',
            width: 130,
            render: (price) => (
                <Text strong style={{ color: '#52c41a', fontSize: 16 }}>
                    {price?.toLocaleString('vi-VN')}đ
                </Text>
            ),
        },
        {
            title: 'Thao tác',
            key: 'action',
            width: 100,
            render: (_, record) => (
                <Space>
                    <Button size="small" icon={<EditOutlined />} onClick={() => showModal(record)} />
                    <Popconfirm
                        title="Xóa combo này?"
                        onConfirm={() => handleDelete(record.id)}
                    >
                        <Button size="small" danger icon={<DeleteOutlined />} />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    return (
        <div className="combo-management">
            {/* Actions */}
            <Card className="action-card">
                <Row justify="space-between">
                    <Space>
                        <Button icon={<ReloadOutlined />} onClick={fetchData}>
                            Làm mới
                        </Button>
                        {selectedRowKeys.length > 0 && (
                            <Popconfirm
                                title={`Xóa ${selectedRowKeys.length} combo?`}
                                description="Hành động này không thể hoàn tác"
                                onConfirm={handleDeleteSelected}
                                okText="Xóa"
                                cancelText="Hủy"
                            >
                                <Button danger icon={<DeleteOutlined />}>
                                    Xóa đã chọn ({selectedRowKeys.length})
                                </Button>
                            </Popconfirm>
                        )}
                    </Space>
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => showModal()}>
                        Tạo Combo mới
                    </Button>
                </Row>
            </Card>

            {/* Table */}
            <Card className="table-card">
                <Table
                    columns={columns}
                    dataSource={combos}
                    rowKey="id"
                    loading={loading}
                    rowSelection={rowSelection}
                    pagination={{ pageSize: 5 }}
                />
            </Card>

            {/* Modal */}
            <Modal
                title={editingCombo ? 'Sửa Combo' : 'Tạo Combo mới'}
                open={modalVisible}
                onCancel={() => { setModalVisible(false); setSelectedItems([]); }}
                onOk={() => form.submit()}
                width={900}
                okText="Lưu Combo"
                okButtonProps={{ loading: submitting, disabled: submitting }}
            >
                <Form form={form} layout="vertical" onFinish={handleSubmit}>
                    <Row gutter={24}>
                        <Col span={12}>
                            <Form.Item name="name" label="Tên Combo" rules={[{ required: true }]}>
                                <Input placeholder="Ví dụ: Combo Thi đấu" />
                            </Form.Item>
                            <Form.Item name="description" label="Mô tả">
                                <Input.TextArea rows={2} placeholder="Mô tả gói combo" />
                            </Form.Item>
                            <Form.Item name="discountPercent" label="Giảm giá (%)" initialValue={0}>
                                <InputNumber min={0} max={100} style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item name="minBookingAmount" label="Booking tối thiểu để hiện combo" initialValue={0}>
                                <InputNumber min={0} style={{ width: '100%' }} />
                            </Form.Item>
                            <Form.Item name="maxDiscountAmount" label="Giảm tối đa (đ) - tùy chọn">
                                <InputNumber min={0} style={{ width: '100%' }} placeholder="Để trống = không giới hạn" />
                            </Form.Item>
                            <Form.Item name="applicableResourceTypes" label="Áp dụng theo loại dịch vụ">
                                <Select mode="multiple" allowClear placeholder="Để trống = áp dụng cho tất cả dịch vụ">
                                    {resourceTypes.map(type => (
                                        <Select.Option key={type} value={type}>{type}</Select.Option>
                                    ))}
                                </Select>
                            </Form.Item>

                            <Divider>Chọn dịch vụ/tài nguyên (Leaf)</Divider>
                            <div className="resource-list">
                                {resources.map(res => (
                                    <div key={res.id} className="resource-item">
                                        <Space>
                                            <FileOutlined style={{ color: '#52c41a' }} />
                                            <Text>{res.name}</Text>
                                            <Text type="secondary">
                                                ({res.basePrice?.toLocaleString('vi-VN')}đ)
                                            </Text>
                                        </Space>
                                        <Button
                                            size="small"
                                            type="link"
                                            onClick={() => addItemToCombo(res)}
                                        >
                                            + Thêm
                                        </Button>
                                    </div>
                                ))}
                            </div>

                            <Divider>Chọn Combo con (Composite)</Divider>
                            <div className="combo-list">
                                {combos.filter(c => c.id !== editingCombo?.id).map(combo => (
                                    <div key={combo.id} className="combo-item">
                                        <Space>
                                            <FolderOutlined style={{ color: '#1890ff' }} />
                                            <Text>{combo.name}</Text>
                                            <Text type="secondary">
                                                ({combo.finalPrice?.toLocaleString('vi-VN')}đ)
                                            </Text>
                                        </Space>
                                        <Button
                                            size="small"
                                            type="link"
                                            onClick={() => addItemToCombo(combo, true)}
                                        >
                                            + Thêm
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </Col>

                        <Col span={12}>
                            <Card title="🛒 Items trong Combo" className="selected-items-card">
                                {selectedItems.length === 0 ? (
                                    <Empty description="Chưa có item nào" />
                                ) : (
                                    <List
                                        dataSource={selectedItems}
                                        renderItem={item => (
                                            <List.Item
                                                actions={[
                                                    <Button
                                                        type="link"
                                                        danger
                                                        onClick={() => removeItemFromCombo(item.id)}
                                                    >
                                                        Xóa
                                                    </Button>
                                                ]}
                                            >
                                                <List.Item.Meta
                                                    avatar={
                                                        item.itemType === 'COMBO' ? (
                                                            <Avatar style={{ backgroundColor: '#1890ff' }} icon={<FolderOutlined />} />
                                                        ) : (
                                                            <Avatar style={{ backgroundColor: '#52c41a' }} icon={<FileOutlined />} />
                                                        )
                                                    }
                                                    title={
                                                        <Space>
                                                            {item.name}
                                                            <Tag color={item.itemType === 'COMBO' ? 'blue' : 'green'}>
                                                                {item.itemType === 'COMBO' ? 'COMPOSITE' : 'LEAF'}
                                                            </Tag>
                                                        </Space>
                                                    }
                                                    description={`${item.price?.toLocaleString('vi-VN')}đ`}
                                                />
                                            </List.Item>
                                        )}
                                    />
                                )}

                                <Divider />
                                <Row justify="space-between">
                                    <Text>Tổng giá gốc:</Text>
                                    <Text>{calculateTotal().toLocaleString('vi-VN')}đ</Text>
                                </Row>
                                <Row justify="space-between">
                                    <Text>Giảm giá:</Text>
                                    <Text type="danger">-{form.getFieldValue('discountPercent') || 0}%</Text>
                                </Row>
                                <Divider />
                                <Row justify="space-between">
                                    <Text strong>Giá Combo:</Text>
                                    <Text strong style={{ color: '#52c41a', fontSize: 18 }}>
                                        {Math.round(calculateTotal() * (1 - (form.getFieldValue('discountPercent') || 0) / 100)).toLocaleString('vi-VN')}đ
                                    </Text>
                                </Row>
                            </Card>
                        </Col>
                    </Row>
                </Form>
            </Modal>
        </div>
    );
};

export default ComboManagement;
