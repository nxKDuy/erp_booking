import React, { useState, useEffect } from 'react';
import { Form, Input, Button, Card, Typography, message, Space } from 'antd';
import {
    UserOutlined,
    LockOutlined,
    MailOutlined,
    PhoneOutlined,
    IdcardOutlined,
    UserAddOutlined,
} from '@ant-design/icons';
import { authAPI, getToken } from '../services/api';
import { useNavigate, Link } from 'react-router-dom';

const { Title, Text } = Typography;

const Register = () => {
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    useEffect(() => {
        document.title = 'Đăng ký | Đặt lịch dịch vụ';

        if (getToken()) {
            navigate('/', { replace: true });
        }
    }, [navigate]);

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
