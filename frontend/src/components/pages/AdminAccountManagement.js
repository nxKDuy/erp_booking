import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Button, Card, Form, Input, Modal, Space, Table, Tag, Typography, message } from 'antd';
import { PlusOutlined, ReloadOutlined, SafetyCertificateOutlined, TeamOutlined, UserOutlined } from '@ant-design/icons';
import { getUser, userAPI } from '../../services/api';

const { Title, Text } = Typography;

const roleLabel = (role) => {
    if (role === 'ROLE_ADMIN') return { text: 'Quản trị viên', color: 'gold' };
    if (role === 'ROLE_STAFF') return { text: 'Nhân viên', color: 'blue' };
    return { text: role?.replace('ROLE_', '') || 'Người dùng', color: 'default' };
};

const AdminAccountManagement = () => {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(false);
    const [endpointUnavailable, setEndpointUnavailable] = useState(false);
    const [fetchError, setFetchError] = useState('');
    const [createModalVisible, setCreateModalVisible] = useState(false);
    const [creating, setCreating] = useState(false);
    const [form] = Form.useForm();
    const [currentUser] = useState(() => getUser());

    const fetchUsers = useCallback(async () => {
        setLoading(true);
        try {
            const data = await userAPI.getAllUsers();
            setUsers(Array.isArray(data) ? data : []);
            setEndpointUnavailable(false);
            setFetchError('');
        } catch (error) {
            setEndpointUnavailable(true);
            setFetchError(error?.message || 'Không thể tải danh sách tài khoản');
            setUsers(currentUser ? [currentUser] : []);
        } finally {
            setLoading(false);
        }
    }, [currentUser]);

    const handleCreateStaff = useCallback(async () => {
        try {
            const values = await form.validateFields();
            setCreating(true);
            await userAPI.createStaff({
                username: values.username,
                password: values.password,
                fullName: values.fullName,
                email: values.email,
                phone: values.phone,
            });
            message.success('Tạo tài khoản nhân viên thành công');
            setCreateModalVisible(false);
            form.resetFields();
            fetchUsers();
        } catch (error) {
            if (error?.errorFields) return;
            message.error(error?.message || 'Không thể tạo tài khoản nhân viên');
        } finally {
            setCreating(false);
        }
    }, [fetchUsers, form]);

    useEffect(() => {
        fetchUsers();
    }, [fetchUsers]);

    const columns = [
        {
            title: 'Tài khoản',
            dataIndex: 'username',
            key: 'username',
            render: (value, record) => (
                <Space direction="vertical" size={0}>
                    <Text strong>{record.fullName || value || 'Không xác định'}</Text>
                    <Text type="secondary">@{value || 'chưa-cập-nhật'}</Text>
                </Space>
            ),
        },
        {
            title: 'Email',
            dataIndex: 'email',
            key: 'email',
            render: (value) => value || <Text type="secondary">Chưa cập nhật</Text>,
        },
        {
            title: 'Vai trò',
            dataIndex: 'roles',
            key: 'roles',
            render: (roles) => (
                <Space wrap>
                    {(roles || []).map((role) => {
                        const mapped = roleLabel(role);
                        return (
                            <Tag key={role} color={mapped.color} icon={<SafetyCertificateOutlined />}>
                                {mapped.text}
                            </Tag>
                        );
                    })}
                </Space>
            ),
        },
    ];

    return (
        <div style={{ padding: 16 }}>
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                <Card>
                    <Space direction="vertical" size={4}>
                        <Title level={4} style={{ margin: 0 }}>
                            <TeamOutlined /> Quản trị tài khoản
                        </Title>
                        <Text type="secondary">Theo dõi tài khoản quản trị/nhân viên và thông tin định danh người dùng.</Text>
                    </Space>
                </Card>

                {endpointUnavailable && (
                    <Alert
                        type="warning"
                        showIcon
                        message="Không tải được danh sách tài khoản"
                        description={fetchError || 'Hiện chỉ hiển thị tài khoản đang đăng nhập. Kiểm tra backend đã restart và bạn đang đăng nhập bằng admin.'}
                    />
                )}

                <Card
                    title="Danh sách tài khoản"
                    extra={(
                        <Space>
                            <Button icon={<PlusOutlined />} type="primary" onClick={() => setCreateModalVisible(true)}>
                                Thêm nhân viên
                            </Button>
                            <Button icon={<ReloadOutlined />} onClick={fetchUsers} loading={loading}>Làm mới</Button>
                        </Space>
                    )}
                >
                    <Table
                        rowKey={(record) => record.id || record.username || record.email || 'self'}
                        loading={loading}
                        columns={columns}
                        dataSource={users}
                        pagination={{ pageSize: 10 }}
                    />
                </Card>

                <Card>
                    <Space>
                        <UserOutlined />
                        <Text>
                            Đang đăng nhập: <Text strong>{currentUser?.fullName || currentUser?.username || 'Không xác định'}</Text>
                        </Text>
                    </Space>
                </Card>

                <Modal
                    title="Thêm tài khoản nhân viên"
                    open={createModalVisible}
                    onOk={handleCreateStaff}
                    onCancel={() => {
                        setCreateModalVisible(false);
                        form.resetFields();
                    }}
                    okText="Tạo nhân viên"
                    cancelText="Hủy"
                    okButtonProps={{ loading: creating }}
                >
                    <Form form={form} layout="vertical">
                        <Form.Item
                            name="fullName"
                            label="Họ và tên"
                            rules={[{ required: true, message: 'Vui lòng nhập họ tên' }]}
                        >
                            <Input placeholder="Nguyễn Văn B" />
                        </Form.Item>
                        <Form.Item
                            name="username"
                            label="Tên đăng nhập"
                            rules={[
                                { required: true, message: 'Vui lòng nhập tên đăng nhập' },
                                { min: 3, message: 'Tên đăng nhập tối thiểu 3 ký tự' },
                            ]}
                        >
                            <Input placeholder="staff01" />
                        </Form.Item>
                        <Form.Item name="email" label="Email">
                            <Input placeholder="staff@booking.com" />
                        </Form.Item>
                        <Form.Item name="phone" label="Số điện thoại">
                            <Input placeholder="09xxxxxxxx" />
                        </Form.Item>
                        <Form.Item
                            name="password"
                            label="Mật khẩu"
                            rules={[
                                { required: true, message: 'Vui lòng nhập mật khẩu' },
                                { min: 6, message: 'Mật khẩu tối thiểu 6 ký tự' },
                            ]}
                        >
                            <Input.Password placeholder="******" />
                        </Form.Item>
                    </Form>
                </Modal>
            </Space>
        </div>
    );
};

export default AdminAccountManagement;
