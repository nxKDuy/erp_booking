import React, { useState, useEffect } from 'react';
import { Form, Input, Button, Card, Typography, message, Space, Alert } from 'antd';
import {
    UserOutlined,
    LockOutlined,
    MailOutlined,
    PhoneOutlined,
    IdcardOutlined,
    UserAddOutlined,
    SafetyCertificateOutlined,
} from '@ant-design/icons';
import { authAPI, getToken } from '../services/api';
import { useNavigate, Link } from 'react-router-dom';

const { Title, Text } = Typography;

const Register = () => {
    const [loading, setLoading] = useState(false);
    const [inviteRequired, setInviteRequired] = useState(true);
    const navigate = useNavigate();

    useEffect(() => {
        if (getToken()) {
            navigate('/', { replace: true });
        }
    }, [navigate]);

    useEffect(() => {
        const loadRegistrationMode = async () => {
            try {
                const mode = await authAPI.getRegistrationMode();
                setInviteRequired(!!mode?.inviteRequired);
            } catch (error) {
                setInviteRequired(true);
            }
        };

        loadRegistrationMode();
    }, []);

    const onFinish = async (values) => {
        setLoading(true);
        try {
            await authAPI.register({
                username: (values.username || '').trim(),
                password: values.password,
                confirmPassword: values.confirmPassword,
                email: values.email ? values.email.trim() : values.email,
                fullName: values.fullName ? values.fullName.trim() : values.fullName,
                phone: values.phone ? values.phone.trim() : values.phone,
                inviteCode: values.inviteCode ? values.inviteCode.trim() : values.inviteCode,
            });
            message.success('Đăng ký thành công! Vui lòng đăng nhập.');
            navigate('/login');
        } catch (error) {
            message.error(error.message || 'Đăng ký thất bại!');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={{
            minHeight: '100vh',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            padding: '20px',
        }}>
            <Card
                style={{
                    width: 460,
                    borderRadius: 16,
                    boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
                }}
            >
                <Space direction="vertical" size="large" style={{ width: '100%' }}>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{
                            width: 80,
                            height: 80,
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                            display: 'flex',
                            justifyContent: 'center',
                            alignItems: 'center',
                            margin: '0 auto 16px',
                        }}>
                            <UserAddOutlined style={{ fontSize: 36, color: '#fff' }} />
                        </div>
                        <Title level={2} style={{ marginBottom: 0 }}>Đăng ký tài khoản</Title>
                        <Text type="secondary">Hệ thống quản lý đặt lịch</Text>
                        <Alert
                            type="info"
                            showIcon
                            style={{ marginTop: 12, textAlign: 'left' }}
                            message="Lưu ý"
                            description={inviteRequired
                                ? 'Đăng ký công khai hiện đang tắt, bạn cần mã mời từ quản trị viên hoặc nhờ quản trị viên tạo tài khoản nhân viên trực tiếp trong màn Nhân sự.'
                                : 'Đăng ký công khai hiện đang bật, bạn có thể đăng ký trực tiếp mà không cần mã mời.'}
                        />
                    </div>

                    <Form
                        name="register"
                        layout="vertical"
                        onFinish={onFinish}
                        autoComplete="off"
                        size="large"
                    >
                        <Form.Item
                            name="fullName"
                            rules={[
                                { required: true, message: 'Vui lòng nhập họ tên!' },
                            ]}
                        >
                            <Input
                                prefix={<IdcardOutlined />}
                                placeholder="Họ và tên"
                            />
                        </Form.Item>

                        <Form.Item
                            name="username"
                            rules={[
                                { required: true, message: 'Vui lòng nhập tên đăng nhập!' },
                                {
                                    validator: (_, value) => {
                                        const normalized = (value || '').trim();
                                        if (!normalized) {
                                            return Promise.resolve();
                                        }
                                        if (normalized.length < 3) {
                                            return Promise.reject(new Error('Tên đăng nhập phải ít nhất 3 ký tự!'));
                                        }
                                        if (normalized.length > 50) {
                                            return Promise.reject(new Error('Tên đăng nhập tối đa 50 ký tự!'));
                                        }
                                        return Promise.resolve();
                                    },
                                },
                            ]}
                        >
                            <Input
                                prefix={<UserOutlined />}
                                placeholder="Tên đăng nhập"
                            />
                        </Form.Item>

                        <Form.Item
                            name="email"
                            rules={[
                                { type: 'email', message: 'Email không hợp lệ!' },
                            ]}
                        >
                            <Input
                                prefix={<MailOutlined />}
                                placeholder="Email (không bắt buộc)"
                            />
                        </Form.Item>

                        <Form.Item
                            name="phone"
                        >
                            <Input
                                prefix={<PhoneOutlined />}
                                placeholder="Số điện thoại (không bắt buộc)"
                            />
                        </Form.Item>

                        {inviteRequired && (
                            <Form.Item
                                name="inviteCode"
                                tooltip="Quản trị viên cấp mã này khi cho phép tạo tài khoản nhân viên"
                                rules={[{ required: true, message: 'Vui lòng nhập mã mời!' }]}
                            >
                                <Input
                                    prefix={<SafetyCertificateOutlined />}
                                    placeholder="Mã mời"
                                />
                            </Form.Item>
                        )}

                        <Form.Item
                            name="password"
                            rules={[
                                { required: true, message: 'Vui lòng nhập mật khẩu!' },
                                { min: 6, message: 'Mật khẩu phải ít nhất 6 ký tự!' },
                            ]}
                        >
                            <Input.Password
                                prefix={<LockOutlined />}
                                placeholder="Mật khẩu"
                            />
                        </Form.Item>

                        <Form.Item
                            name="confirmPassword"
                            dependencies={['password']}
                            rules={[
                                { required: true, message: 'Vui lòng xác nhận mật khẩu!' },
                                ({ getFieldValue }) => ({
                                    validator(_, value) {
                                        if (!value || getFieldValue('password') === value) {
                                            return Promise.resolve();
                                        }
                                        return Promise.reject(new Error('Xác nhận mật khẩu không khớp!'));
                                    },
                                }),
                            ]}
                        >
                            <Input.Password
                                prefix={<LockOutlined />}
                                placeholder="Xác nhận mật khẩu"
                            />
                        </Form.Item>

                        <Form.Item style={{ marginBottom: 16 }}>
                            <Button
                                type="primary"
                                htmlType="submit"
                                loading={loading}
                                block
                                style={{
                                    height: 48,
                                    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                    border: 'none',
                                }}
                            >
                                Đăng ký
                            </Button>
                        </Form.Item>

                        <div style={{ textAlign: 'center' }}>
                            <Text type="secondary">
                                Đã có tài khoản?{' '}
                                <Link to="/login" style={{ color: '#667eea', fontWeight: 600 }}>
                                    Đăng nhập ngay
                                </Link>
                            </Text>
                        </div>
                    </Form>
                </Space>
            </Card>
        </div>
    );
};

export default Register;
