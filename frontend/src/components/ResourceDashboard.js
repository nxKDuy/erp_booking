import React, { useState, useEffect } from 'react';
import {
    Layout,
    Table,
    Button,
    Modal,
    Form,
    Input,
    InputNumber,
    Select,
    message,
    Space,
    Card,
    Typography,
    Tag,
    Popconfirm,
} from 'antd';
import {
    PlusOutlined,
    EditOutlined,
    DeleteOutlined,
    SearchOutlined,
    ReloadOutlined,
} from '@ant-design/icons';
import { resourceAPI } from '../services/api';
import './ResourceDashboard.css';

const { Header, Content } = Layout;
const { Title } = Typography;
const { Option } = Select;
const { TextArea } = Input;

/**
 * Component Admin Dashboard - Quản lý Tài nguyên
 * 
 * Tính năng:
 * - Hiển thị danh sách tài nguyên trong bảng
 * - Thêm/Sửa/Xóa tài nguyên
 * - Form động dựa trên loại tài nguyên (JSONB dynamic_attributes)
 * - Tìm kiếm tài nguyên
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
const ResourceDashboard = () => {
    // State quản lý
    const [resources, setResources] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [editingResource, setEditingResource] = useState(null);
    const [form] = Form.useForm();
    const [selectedType, setSelectedType] = useState('FOOTBALL_FIELD');
    const [searchKeyword, setSearchKeyword] = useState('');

    // Resource types được hỗ trợ
    const RESOURCE_TYPES = {
        FOOTBALL_FIELD: {
            label: 'Sân bóng',
            dynamicFields: ['grassType', 'capacity', 'hasLight']
        },
        HOTEL_ROOM: {
            label: 'Phòng khách sạn',
            dynamicFields: ['bedCount', 'bedType', 'area', 'hasSeaView']
        },
        SPA_ROOM: {
            label: 'Phòng Spa',
            dynamicFields: ['treatmentTypes', 'maxCapacity', 'hasPrivateShower']
        },
        CLINIC_ROOM: {
            label: 'Phòng khám',
            dynamicFields: ['equipmentList', 'doctorSpecialty', 'capacity']
        }
    };

    /**
     * Tải danh sách tài nguyên từ API
     */
    const fetchResources = async () => {
        setLoading(true);
        try {
            const response = await resourceAPI.getAll();
            setResources(response.data);
            message.success('Tải dữ liệu thành công');
        } catch (error) {
            message.error('Lỗi khi tải dữ liệu: ' + (error.response?.data?.message || error.message));
        } finally {
            setLoading(false);
        }
    };

    /**
     * Tìm kiếm tài nguyên
     */
    const handleSearch = async () => {
        if (!searchKeyword.trim()) {
            fetchResources();
            return;
        }
        setLoading(true);
        try {
            const response = await resourceAPI.searchByName(searchKeyword);
            setResources(response.data);
        } catch (error) {
            message.error('Lỗi tìm kiếm: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    /**
     * Hiển thị modal thêm/sửa
     */
    const showModal = (resource = null) => {
        if (resource) {
            setEditingResource(resource);
            setSelectedType(resource.type);
            form.setFieldsValue({
                name: resource.name,
                type: resource.type,
                basePrice: resource.basePrice,
                description: resource.description,
                status: resource.status,
                ...resource.dynamic_attributes
            });
        } else {
            setEditingResource(null);
            setSelectedType('FOOTBALL_FIELD');
            form.resetFields();
        }
        setModalVisible(true);
    };

    /**
     * Đóng modal
     */
    const handleCancel = () => {
        setModalVisible(false);
        form.resetFields();
    };

    /**
     * Xử lý submit form
     */
    const handleSubmit = async (values) => {
        try {
            // Tách các trường động từ values
            const dynamicAttributes = {};
            const staticFields = ['name', 'type', 'basePrice', 'description', 'status'];
            
            Object.keys(values).forEach(key => {
                if (!staticFields.includes(key)) {
                    dynamicAttributes[key] = values[key];
                }
            });

            const data = {
                name: values.name,
                type: values.type,
                basePrice: values.basePrice,
                description: values.description,
                status: values.status,
                dynamic_attributes: dynamicAttributes
            };

            if (editingResource) {
                await resourceAPI.update(editingResource.id, data);
                message.success('Cập nhật thành công');
            } else {
                await resourceAPI.create(data);
                message.success('Tạo mới thành công');
            }

            setModalVisible(false);
            form.resetFields();
            fetchResources();
        } catch (error) {
            message.error('Lỗi: ' + (error.response?.data?.message || error.message));
        }
    };

    /**
     * Xóa tài nguyên
     */
    const handleDelete = async (id) => {
        try {
            await resourceAPI.delete(id);
            message.success('Xóa thành công');
            fetchResources();
        } catch (error) {
            message.error('Lỗi xóa: ' + error.message);
        }
    };

    /**
     * Render các trường động dựa trên loại tài nguyên
     */
    const renderDynamicFields = () => {
        const typeConfig = RESOURCE_TYPES[selectedType];
        if (!typeConfig) return null;

        const fieldConfigs = {
            grassType: {
                label: 'Loại cỏ',
                type: 'select',
                options: ['Cỏ tự nhiên', 'Cỏ nhân tạo']
            },
            capacity: {
                label: 'Sức chứa',
                type: 'number'
            },
            hasLight: {
                label: 'Có đèn',
                type: 'select',
                options: ['Có', 'Không']
            },
            bedCount: {
                label: 'Số giường',
                type: 'number'
            },
            bedType: {
                label: 'Loại giường',
                type: 'select',
                options: ['Single', 'Double', 'Twin', 'Queen', 'King']
            },
            area: {
                label: 'Diện tích (m²)',
                type: 'number'
            },
            hasSeaView: {
                label: 'Có view biển',
                type: 'select',
                options: ['Có', 'Không']
            },
            treatmentTypes: {
                label: 'Loại liệu trình',
                type: 'select',
                options: ['Massage', 'Tắm muối', 'Thảo dược', 'Thể dục']
            },
            maxCapacity: {
                label: 'Sức chứa tối đa',
                type: 'number'
            },
            hasPrivateShower: {
                label: 'Có phòng tắm riêng',
                type: 'select',
                options: ['Có', 'Không']
            },
            equipmentList: {
                label: 'Danh sách thiết bị',
                type: 'textarea'
            },
            doctorSpecialty: {
                label: 'Chuyên khoa',
                type: 'select',
                options: ['Tim mạch', 'Nhi khoa', 'Nha khoa', 'Mắt', 'Tai mũi họng']
            }
        };

        return typeConfig.dynamicFields.map(fieldKey => {
            const config = fieldConfigs[fieldKey];
            if (!config) return null;

            if (config.type === 'select') {
                return (
                    <Form.Item
                        key={fieldKey}
                        name={fieldKey}
                        label={config.label}
                    >
                        <Select placeholder={`Chọn ${config.label.toLowerCase()}`}>
                            {config.options.map(opt => (
                                <Option key={opt} value={opt}>{opt}</Option>
                            ))}
                        </Select>
                    </Form.Item>
                );
            } else if (config.type === 'number') {
                return (
                    <Form.Item
                        key={fieldKey}
                        name={fieldKey}
                        label={config.label}
                    >
                        <InputNumber min={0} placeholder={`Nhập ${config.label.toLowerCase()}`} />
                    </Form.Item>
                );
            } else if (config.type === 'textarea') {
                return (
                    <Form.Item
                        key={fieldKey}
                        name={fieldKey}
                        label={config.label}
                    >
                        <TextArea rows={3} placeholder={`Nhập ${config.label.toLowerCase()}`} />
                    </Form.Item>
                );
            }
            return null;
        });
    };

    /**
     * Định nghĩa cột cho Table
     */
    const columns = [
        {
            title: 'Tên tài nguyên',
            dataIndex: 'name',
            key: 'name',
            width: 200,
        },
        {
            title: 'Loại',
            dataIndex: 'type',
            key: 'type',
            width: 150,
            render: (type) => RESOURCE_TYPES[type]?.label || type,
        },
        {
            title: 'Giá cơ bản',
            dataIndex: 'basePrice',
            key: 'basePrice',
            width: 120,
            render: (price) => `${price.toLocaleString('vi-VN')} đ`,
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            width: 100,
            render: (status) => (
                <Tag color={status === 'AVAILABLE' ? 'green' : 'red'}>
                    {status === 'AVAILABLE' ? 'Có sẵn' : 'Bảo trì'}
                </Tag>
            ),
        },
        {
            title: 'Thao tác',
            key: 'action',
            width: 120,
            render: (text, record) => (
                <Space>
                    <Button
                        type="primary"
                        icon={<EditOutlined />}
                        size="small"
                        onClick={() => showModal(record)}
                    />
                    <Popconfirm
                        title="Xóa tài nguyên"
                        description="Bạn có chắc chắn muốn xóa?"
                        onConfirm={() => handleDelete(record.id)}
                        okText="Xóa"
                        cancelText="Hủy"
                    >
                        <Button danger icon={<DeleteOutlined />} size="small" />
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    // Load dữ liệu khi component mount
    useEffect(() => {
        fetchResources();
    }, []);

    return (
        <Layout className="resource-dashboard">
            <Header className="dashboard-header">
                <Title level={2} style={{ color: '#fff', margin: 0 }}>
                    Quản lý Tài nguyên - Hệ thống Đặt lịch
                </Title>
            </Header>

            <Content className="dashboard-content">
                <Card className="search-card">
                    <Space>
                        <Input.Search
                            placeholder="Tìm kiếm tài nguyên..."
                            enterButton={<SearchOutlined />}
                            onSearch={handleSearch}
                            onChange={(e) => setSearchKeyword(e.target.value)}
                            style={{ width: 300 }}
                        />
                        <Button 
                            type="primary" 
                            icon={<PlusOutlined />}
                            onClick={() => showModal()}
                        >
                            Thêm mới
                        </Button>
                        <Button 
                            icon={<ReloadOutlined />}
                            onClick={fetchResources}
                            loading={loading}
                        >
                            Làm mới
                        </Button>
                    </Space>
                </Card>

                <Table
                    columns={columns}
                    dataSource={resources}
                    rowKey="id"
                    loading={loading}
                    pagination={{
                        pageSize: 10,
                        showSizeChanger: true,
                        showTotal: (total) => `Tổng ${total} tài nguyên`,
                    }}
                    className="resource-table"
                />

                {/* Modal thêm/sửa */}
                <Modal
                    title={editingResource ? 'Sửa tài nguyên' : 'Thêm tài nguyên mới'}
                    visible={modalVisible}
                    onOk={() => form.submit()}
                    onCancel={handleCancel}
                    width={600}
                    okText="Lưu"
                    cancelText="Hủy"
                >
                    <Form
                        form={form}
                        layout="vertical"
                        onFinish={handleSubmit}
                    >
                        <Form.Item
                            name="name"
                            label="Tên tài nguyên"
                            rules={[{ required: true, message: 'Vui lòng nhập tên tài nguyên' }]}
                        >
                            <Input placeholder="Ví dụ: Sân bóng 1" />
                        </Form.Item>

                        <Form.Item
                            name="type"
                            label="Loại tài nguyên"
                            rules={[{ required: true, message: 'Vui lòng chọn loại' }]}
                        >
                            <Select 
                                onChange={setSelectedType}
                                placeholder="Chọn loại tài nguyên"
                            >
                                {Object.entries(RESOURCE_TYPES).map(([key, value]) => (
                                    <Option key={key} value={key}>{value.label}</Option>
                                ))}
                            </Select>
                        </Form.Item>

                        <Form.Item
                            name="basePrice"
                            label="Giá cơ bản"
                            rules={[{ required: true, message: 'Vui lòng nhập giá' }]}
                        >
                            <InputNumber min={0} placeholder="Ví dụ: 500000" />
                        </Form.Item>

                        {/* Render các trường động */}
                        {renderDynamicFields()}

                        <Form.Item
                            name="status"
                            label="Trạng thái"
                            initialValue="AVAILABLE"
                        >
                            <Select>
                                <Option value="AVAILABLE">Có sẵn</Option>
                                <Option value="MAINTENANCE">Bảo trì</Option>
                            </Select>
                        </Form.Item>

                        <Form.Item
                            name="description"
                            label="Mô tả"
                        >
                            <TextArea rows={3} placeholder="Mô tả chi tiết về tài nguyên" />
                        </Form.Item>
                    </Form>
                </Modal>
            </Content>
        </Layout>
    );
};

export default ResourceDashboard;
