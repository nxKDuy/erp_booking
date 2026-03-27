import React, { useState, useEffect } from 'react';
import {
    Table, Button, Modal, Form, Input, InputNumber, Switch,
    message, Space, Card, Tag, Popconfirm, Typography
} from 'antd';
import {
    PlusOutlined, EditOutlined, DeleteOutlined, SaveOutlined,
    CloseOutlined, PercentageOutlined, InfoCircleOutlined
} from '@ant-design/icons';
import './DecoratorManagement.css';

const { Title, Text } = Typography;
const { TextArea } = Input;

const sortByRecentFirst = (items = []) => {
    return [...items].sort((left, right) => {
        const rightId = Number(right?.id || 0);
        const leftId = Number(left?.id || 0);
        return rightId - leftId;
    });
};

/**
 * DecoratorManagement - Quản lý các decorator (phí, phụ thu)
 * Decorator Pattern - Các phí được thêm vào giá booking
 */
const DecoratorManagement = () => {
    const [decorators, setDecorators] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [editingDecorator, setEditingDecorator] = useState(null);
    const [form] = Form.useForm();

    // Mock data - sau này tích hợp API thật
    useEffect(() => {
        fetchDecorators();
    }, []);

    const fetchDecorators = () => {
        setLoading(true);
        // Mock data - thay bằng API thật
        setTimeout(() => {
            const mockData = [
                {
                    id: 1,
                    name: 'VAT',
                    description: 'Thuế giá trị gia tăng',
                    percentage: 10,
                    isActive: true,
                    type: 'TAX',
                    color: 'green'
                },
                {
                    id: 2,
                    name: 'Phí dịch vụ',
                    description: 'Phí dịch vụ tiêu chuẩn',
                    percentage: 5,
                    isActive: true,
                    type: 'SERVICE_FEE',
                    color: 'blue'
                },
                {
                    id: 3,
                    name: 'Giờ cao điểm',
                    description: 'Phụ thu giờ cao điểm (18h-22h)',
                    percentage: 20,
                    isActive: true,
                    type: 'PEAK_HOUR',
                    color: 'orange'
                },
                {
                    id: 4,
                    name: 'Ngày lễ',
                    description: 'Phụ thu ngày lễ, Tết',
                    percentage: 30,
                    isActive: true,
                    type: 'HOLIDAY',
                    color: 'red'
                },
                {
                    id: 5,
                    name: 'Phí giao hàng',
                    description: 'Phí giao hàng tận nơi',
                    percentage: 8,
                    isActive: false,
                    type: 'DELIVERY',
                    color: 'purple'
                },
            ];
            setDecorators(sortByRecentFirst(mockData));
            setLoading(false);
        }, 500);
    };

    const showCreateModal = () => {
        setEditingDecorator(null);
        form.resetFields();
        setModalVisible(true);
    };

    const showEditModal = (decorator) => {
        setEditingDecorator(decorator);
        form.setFieldsValue(decorator);
        setModalVisible(true);
    };

    const handleSubmit = (values) => {
        if (editingDecorator) {
            // Update
            const updatedItem = { ...editingDecorator, ...values };
            const rest = decorators.filter((d) => d.id !== editingDecorator.id);
            setDecorators([updatedItem, ...rest]);
            message.success('Cập nhật decorator thành công!');
        } else {
            // Create
            const newDecorator = {
                id: Date.now(),
                ...values,
            };
            setDecorators(sortByRecentFirst([newDecorator, ...decorators]));
            message.success('Tạo decorator thành công!');
        }
        setModalVisible(false);
        form.resetFields();
    };

    const handleDelete = (id) => {
        setDecorators(decorators.filter(d => d.id !== id));
        message.success('Xóa decorator thành công!');
    };

    const toggleStatus = (id) => {
        const updated = decorators.map(d =>
            d.id === id ? { ...d, isActive: !d.isActive } : d
        );
        setDecorators(updated);
        message.success('Cập nhật trạng thái thành công!');
    };

    const columns = [
        {
            title: 'ID',
            dataIndex: 'id',
            key: 'id',
            width: 60,
        },
        {
            title: 'Tên',
            dataIndex: 'name',
            key: 'name',
            render: (name, record) => (
                <Space>
                    <Tag color={record.color}>{name}</Tag>
                </Space>
            ),
        },
        {
            title: 'Mô tả',
            dataIndex: 'description',
            key: 'description',
        },
        {
            title: 'Phần trăm',
            dataIndex: 'percentage',
            key: 'percentage',
            width: 120,
            render: (percentage) => (
                <Text strong>
                    <PercentageOutlined /> {percentage}%
                </Text>
            ),
        },
        {
            title: 'Loại',
            dataIndex: 'type',
            key: 'type',
            width: 140,
            render: (type) => {
                const typeConfig = {
                    TAX: { text: 'Thuế', color: 'green' },
                    SERVICE_FEE: { text: 'Phí dịch vụ', color: 'blue' },
                    PEAK_HOUR: { text: 'Giờ cao điểm', color: 'orange' },
                    HOLIDAY: { text: 'Ngày lễ', color: 'red' },
                    DELIVERY: { text: 'Giao hàng', color: 'purple' },
                };
                const config = typeConfig[type] || { text: type, color: 'default' };
                return <Tag color={config.color}>{config.text}</Tag>;
            },
        },
        {
            title: 'Trạng thái',
            dataIndex: 'isActive',
            key: 'isActive',
            width: 100,
            render: (isActive, record) => (
                <Switch
                    checked={isActive}
                    onChange={() => toggleStatus(record.id)}
                    checkedChildren="Bật"
                    unCheckedChildren="Tắt"
                />
            ),
        },
        {
            title: 'Thao tác',
            key: 'actions',
            width: 180,
            render: (_, record) => (
                <Space>
                    <Button
                        type="link"
                        icon={<EditOutlined />}
                        onClick={() => showEditModal(record)}
                    >
                        Sửa
                    </Button>
                    <Popconfirm
                        title="Xác nhận xóa?"
                        description="Bạn có chắc muốn xóa decorator này?"
                        onConfirm={() => handleDelete(record.id)}
                        okText="Xóa"
                        cancelText="Hủy"
                    >
                        <Button type="link" danger icon={<DeleteOutlined />}>
                            Xóa
                        </Button>
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    return (
        <div className="decorator-management">
            <Title level={3}>
                <PercentageOutlined /> Quản lý Decorator
            </Title>

            <Card style={{ marginBottom: 16 }}>
                <Space>
                    <Button type="primary" icon={<PlusOutlined />} onClick={showCreateModal}>
                        Tạo Decorator
                    </Button>
                    <Button icon={<InfoCircleOutlined />}>Hướng dẫn</Button>
                </Space>
            </Card>

            <Card>
                <Table
                    columns={columns}
                    dataSource={decorators}
                    rowKey="id"
                    loading={loading}
                    pagination={{ pageSize: 10 }}
                />
            </Card>

            {/* Create/Edit Modal */}
            <Modal
                title={editingDecorator ? 'Chỉnh sửa Decorator' : 'Tạo Decorator mới'}
                open={modalVisible}
                onCancel={() => {
                    setModalVisible(false);
                    form.resetFields();
                }}
                footer={null}
                width={600}
            >
                <Form
                    form={form}
                    layout="vertical"
                    onFinish={handleSubmit}
                    initialValues={{
                        isActive: true,
                        color: 'blue',
                    }}
                >
                    <Form.Item
                        name="name"
                        label="Tên Decorator"
                        rules={[
                            { required: true, message: 'Vui lòng nhập tên!' },
                            { max: 50, message: 'Tên không quá 50 ký tự!' }
                        ]}
                    >
                        <Input placeholder="VD: Phí giao hàng" />
                    </Form.Item>

                    <Form.Item
                        name="description"
                        label="Mô tả"
                        rules={[{ max: 200, message: 'Mô tả không quá 200 ký tự!' }]}
                    >
                        <TextArea rows={3} placeholder="Mô tả chi tiết về decorator này" />
                    </Form.Item>

                    <Form.Item
                        name="percentage"
                        label="Phần trăm (%)"
                        rules={[
                            { required: true, message: 'Vui lòng nhập phần trăm!' },
                        ]}
                    >
                        <InputNumber
                            min={0}
                            max={100}
                            step={0.1}
                            style={{ width: '100%' }}
                            placeholder="VD: 10"
                            suffix="%"
                        />
                    </Form.Item>

                    <Form.Item
                        name="type"
                        label="Loại"
                        rules={[{ required: true, message: 'Vui lòng chọn loại!' }]}
                    >
                        <Input placeholder="VD: DELIVERY, TAX, SERVICE_FEE" />
                    </Form.Item>

                    <Form.Item
                        name="color"
                        label="Màu tag"
                        rules={[{ required: true, message: 'Vui lòng chọn màu!' }]}
                    >
                        <Input placeholder="VD: blue, green, red, orange, purple" />
                    </Form.Item>

                    <Form.Item
                        name="isActive"
                        label="Trạng thái"
                        valuePropName="checked"
                    >
                        <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                    </Form.Item>

                    <Form.Item>
                        <Space>
                            <Button
                                type="primary"
                                htmlType="submit"
                                icon={<SaveOutlined />}
                            >
                                {editingDecorator ? 'Cập nhật' : 'Tạo mới'}
                            </Button>
                            <Button
                                icon={<CloseOutlined />}
                                onClick={() => {
                                    setModalVisible(false);
                                    form.resetFields();
                                }}
                            >
                                Hủy
                            </Button>
                        </Space>
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
};

export default DecoratorManagement;
