import React, { useState, useEffect } from 'react';
import { Card, Form, Input, Button, Typography, Space, Tabs, Divider, message, Avatar, Row, Col, Switch, Alert, Tag } from 'antd';
import { UserOutlined, LockOutlined, MailOutlined, PhoneOutlined, SaveOutlined } from '@ant-design/icons';
import { authAPI, userAPI, getUser, setUser } from '../../services/api';

const { Title, Text } = Typography;
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';

const resolveAvatarUrl = (avatar) => {
    if (!avatar) return undefined;
    if (/^https?:\/\//i.test(avatar)) return avatar;
    return `${API_BASE_URL}${avatar}`;
};

/**
 * UserSettings - Trang cài đặt tài khoản người dùng
 */
const UserSettings = () => {
    const [profileForm] = Form.useForm();
    const [passwordForm] = Form.useForm();
    const [registrationForm] = Form.useForm();
    const [messageApi, contextHolder] = message.useMessage();
    const [profileUser, setProfileUser] = useState(getUser());
    const [avatarFile, setAvatarFile] = useState(null);
    const [loading, setLoading] = useState(false);
    const [passwordLoading, setPasswordLoading] = useState(false);
    const [registrationLoading, setRegistrationLoading] = useState(false);

    const isAdmin = profileUser?.roles?.includes('ROLE_ADMIN');

    useEffect(() => {
        // Điền thông tin user hiện tại vào form
        if (profileUser) {
            profileForm.setFieldsValue({
                fullName: profileUser.fullName,
                email: profileUser.email,
                phone: profileUser.phone,
            });
        }
    }, [profileUser, profileForm]);

    useEffect(() => {
        const loadProfile = async () => {
            try {
                const profile = await userAPI.getProfile();
                setProfileUser((previous) => {
                    const normalized = {
                        ...previous,
                        ...profile,
                        avatar: profile?.avatar || previous?.avatar,
                    };
                    setUser(normalized);
                    return normalized;
                });
            } catch (error) {
            }
        };

        loadProfile();
    }, []);

    useEffect(() => {
        if (!isAdmin) return;

        const loadRegistrationSettings = async () => {
            try {
                const settings = await authAPI.getRegistrationSettings();
                registrationForm.setFieldsValue({
                    publicEnabled: !!settings?.publicEnabled,
                    inviteCode: settings?.inviteCode || '',
                });
            } catch (error) {
                if (String(error?.message || '').includes('404')) {
                    registrationForm.setFieldsValue({
                        publicEnabled: false,
                        inviteCode: '',
                    });
                    return;
                }
                messageApi.error(error.message || 'Không tải được cấu hình đăng ký');
            }
        };

        loadRegistrationSettings();
    }, [isAdmin, registrationForm, messageApi]);

    // Cập nhật thông tin cá nhân
    const handleUpdateProfile = async (values) => {
        setLoading(true);
        try {
            await userAPI.updateProfile(values);
            if (avatarFile) {
                await userAPI.uploadAvatar(avatarFile);
            }

            const profile = await userAPI.getProfile();
            const nextUser = {
                ...profileUser,
                ...values,
                ...profile,
                avatar: profile?.avatar || profileUser?.avatar,
            };
            setUser(nextUser);
            setProfileUser(nextUser);
            setAvatarFile(null);
            messageApi.success('Cập nhật thông tin thành công!');
        } catch (error) {
            messageApi.error(error.message || 'Cập nhật thất bại!');
        } finally {
            setLoading(false);
        }
    };

    // Đổi mật khẩu
    const handleChangePassword = async (values) => {
        setPasswordLoading(true);
        try {
            await userAPI.changePassword(values.currentPassword, values.newPassword);
            messageApi.success('Đổi mật khẩu thành công!');
            passwordForm.resetFields();
        } catch (error) {
            messageApi.error(error.message || 'Đổi mật khẩu thất bại!');
        } finally {
            setPasswordLoading(false);
        }
    };

    const handleSaveRegistrationSettings = async (values) => {
        setRegistrationLoading(true);
        try {
            const payload = {
                publicEnabled: !!values.publicEnabled,
                inviteCode: values.inviteCode || '',
            };
            await authAPI.updateRegistrationSettings(payload);
            messageApi.success('Đã lưu cấu hình đăng ký tài khoản');
        } catch (error) {
            messageApi.error(error.message || 'Không lưu được cấu hình đăng ký');
        } finally {
            setRegistrationLoading(false);
        }
    };

    const tabItems = [
        {
            key: 'profile',
            label: 'Thông tin cá nhân',
            children: (
                <Form
                    form={profileForm}
                    layout="vertical"
                    onFinish={handleUpdateProfile}
                    style={{ maxWidth: 500 }}
                >
                    <Form.Item
                        name="fullName"
                        label="Họ và tên"
                        rules={[{ required: true, message: 'Vui lòng nhập họ và tên!' }]}
                    >
                        <Input prefix={<UserOutlined />} placeholder="Họ và tên" />
                    </Form.Item>

                    <Form.Item
                        name="email"
                        label="Email"
                        rules={[
                            { required: true, message: 'Vui lòng nhập email!' },
                            { type: 'email', message: 'Email không hợp lệ!' },
                        ]}
                    >
                        <Input prefix={<MailOutlined />} placeholder="Email" />
                    </Form.Item>

                    <Form.Item
                        name="phone"
                        label="Số điện thoại"
                    >
                        <Input prefix={<PhoneOutlined />} placeholder="Số điện thoại" />
                    </Form.Item>

                    <Form.Item label="Ảnh đại diện">
                        <Space direction="vertical" style={{ width: '100%' }}>
                            <Input
                                type="file"
                                accept="image/*"
                                onChange={(event) => setAvatarFile(event.target.files?.[0] || null)}
                            />
                            <Text type="secondary">Ảnh sẽ được cập nhật khi bấm "Lưu thay đổi".</Text>
                        </Space>
                    </Form.Item>

                    <Form.Item>
                        <Button
                            type="primary"
                            htmlType="submit"
                            loading={loading}
                            icon={<SaveOutlined />}
                        >
                            Lưu thay đổi
                        </Button>
                    </Form.Item>
                </Form>
            ),
        },
        {
            key: 'password',
            label: 'Đổi mật khẩu',
            children: (
                <Form
                    form={passwordForm}
                    layout="vertical"
                    onFinish={handleChangePassword}
                    style={{ maxWidth: 500 }}
                >
                    <Form.Item
                        name="currentPassword"
                        label="Mật khẩu hiện tại"
                        rules={[{ required: true, message: 'Vui lòng nhập mật khẩu hiện tại!' }]}
                    >
                        <Input.Password prefix={<LockOutlined />} placeholder="Mật khẩu hiện tại" />
                    </Form.Item>

                    <Form.Item
                        name="newPassword"
                        label="Mật khẩu mới"
                        rules={[
                            { required: true, message: 'Vui lòng nhập mật khẩu mới!' },
                            { min: 6, message: 'Mật khẩu phải có ít nhất 6 ký tự!' },
                        ]}
                    >
                        <Input.Password prefix={<LockOutlined />} placeholder="Mật khẩu mới" />
                    </Form.Item>

                    <Form.Item
                        name="confirmPassword"
                        label="Xác nhận mật khẩu mới"
                        dependencies={['newPassword']}
                        rules={[
                            { required: true, message: 'Vui lòng xác nhận mật khẩu!' },
                            ({ getFieldValue }) => ({
                                validator(_, value) {
                                    if (!value || getFieldValue('newPassword') === value) {
                                        return Promise.resolve();
                                    }
                                    return Promise.reject(new Error('Mật khẩu xác nhận không khớp!'));
                                },
                            }),
                        ]}
                    >
                        <Input.Password prefix={<LockOutlined />} placeholder="Xác nhận mật khẩu mới" />
                    </Form.Item>

                    <Form.Item>
                        <Button
                            type="primary"
                            htmlType="submit"
                            loading={passwordLoading}
                            icon={<LockOutlined />}
                        >
                            Đổi mật khẩu
                        </Button>
                    </Form.Item>
                </Form>
            ),
        },
    ];

    if (isAdmin) {
        tabItems.push({
            key: 'registration-settings',
            label: 'Cấu hình đăng ký',
            forceRender: true,
            children: (
                <Form
                    form={registrationForm}
                    layout="vertical"
                    onFinish={handleSaveRegistrationSettings}
                    style={{ maxWidth: 700 }}
                >
                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 12 }}
                        message="Bật/Tắt đăng ký công khai"
                        description="Khi tắt đăng ký công khai, người dùng phải nhập đúng mã mời để đăng ký."
                    />

                    <Row gutter={16}>
                        <Col span={12}>
                            <Form.Item name="publicEnabled" label="Cho phép đăng ký công khai" valuePropName="checked">
                                <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                            </Form.Item>
                        </Col>
                        <Col span={12}>
                            <Form.Item noStyle shouldUpdate={(prev, next) => prev.publicEnabled !== next.publicEnabled}>
                                {({ getFieldValue }) => !getFieldValue('publicEnabled') && (
                                    <Form.Item
                                        name="inviteCode"
                                        label="Mã mời đăng ký"
                                        tooltip="Khi tắt đăng ký công khai, người dùng phải nhập mã này"
                                    >
                                        <Input placeholder="Ví dụ: CKBOOKING2026" />
                                    </Form.Item>
                                )}
                            </Form.Item>
                        </Col>
                    </Row>

                    <Form.Item>
                        <Button type="primary" htmlType="submit" loading={registrationLoading} icon={<SaveOutlined />}>
                            Lưu cấu hình đăng ký
                        </Button>
                    </Form.Item>
                </Form>
            ),
        });
    }

    return (
        <div style={{ padding: '24px' }}>
            {contextHolder}
            <Row gutter={24}>
                <Col span={24} lg={8}>
                    <Card>
                        <div style={{ textAlign: 'center' }}>
                            <Avatar size={100} src={resolveAvatarUrl(profileUser?.avatar)} icon={<UserOutlined />} style={{ marginBottom: 16 }} />
                            <Title level={4} style={{ marginBottom: 4 }}>{profileUser?.fullName}</Title>
                            <Text type="secondary">@{profileUser?.username}</Text>
                            <Divider />
                            <Space direction="vertical" style={{ width: '100%' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <Text type="secondary">Email:</Text>
                                    <Text>{profileUser?.email || 'Chưa cập nhật'}</Text>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <Text type="secondary">Vai trò:</Text>
                                    <Text>{profileUser?.roles?.includes('ROLE_ADMIN') ? 'Quản trị viên' : 'Người dùng'}</Text>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                                    <Text type="secondary">Avatar:</Text>
                                    <Tag color={profileUser?.avatar ? 'success' : 'default'}>
                                        {profileUser?.avatar ? 'Đã cập nhật' : 'Chưa cập nhật'}
                                    </Tag>
                                </div>
                            </Space>
                        </div>
                    </Card>
                </Col>
                <Col span={24} lg={16}>
                    <Card>
                        <Tabs items={tabItems} />
                    </Card>
                </Col>
            </Row>
        </div>
    );
};

export default UserSettings;
