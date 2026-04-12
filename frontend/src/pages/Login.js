import React, { useState, useEffect } from 'react';
import { Form, Input, Button, Card, Typography, message, Space } from 'antd';
import { UserOutlined, LockOutlined, LoginOutlined } from '@ant-design/icons';
import { authAPI, getToken, getUser, removeToken, removeUser } from '../services/api';
import { useNavigate, useLocation, Link } from 'react-router-dom';

const { Title, Text } = Typography;

const Login = () => {
    const [loading, setLoading] = useState(false);
    const [messageApi, contextHolder] = message.useMessage();
    const navigate = useNavigate();
    const location = useLocation();

    const from = location.state?.from?.pathname || '/';

    // Kiểm tra nếu đã đăng nhập
    useEffect(() => {
        document.title = 'Đăng nhập | Đặt lịch dịch vụ';

        const token = getToken();
        const user = getUser();

        if (token && user) {
            navigate(from, { replace: true });
            return;
        }

        if (token && !user) {
            // Token cũ nhưng user cache hỏng/thiếu -> dọn trạng thái để tránh loop điều hướng
            removeToken();
            removeUser();
        }
    }, [navigate, from]);

    const onFinish = async (values) => {
        setLoading(true);
        try {
            await authAPI.login((values.username || '').trim(), values.password);
            messageApi.success('Đăng nhập thành công!');
            navigate(from, { replace: true });
        } catch (error) {
            messageApi.error(error.message || 'Đăng nhập thất bại!');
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
            {contextHolder}
            <Card
                style={{
                    width: 400,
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
                            <LoginOutlined style={{ fontSize: 36, color: '#fff' }} />
                        </div>
                        <Title level={2} style={{ marginBottom: 0 }}>Đăng nhập</Title>
                        <Text type="secondary">Hệ thống quản lý đặt lịch</Text>
                    </div>

                    <Form
                        name="login"
                        layout="vertical"
                        onFinish={onFinish}
                        autoComplete="off"
                        size="large"
                    >
                        <Form.Item
                            name="username"
                            rules={[
                                { required: true, message: 'Vui lòng nhập tên đăng nhập!' }
                            ]}
                        >
                            <Input
                                prefix={<UserOutlined />}
                                placeholder="Tên đăng nhập"
                            />
                        </Form.Item>

                        <Form.Item
                            name="password"
                            rules={[
                                { required: true, message: 'Vui lòng nhập mật khẩu!' }
                            ]}
                        >
                            <Input.Password
                                prefix={<LockOutlined />}
                                placeholder="Mật khẩu"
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
                                Đăng nhập
                            </Button>
                        </Form.Item>

                        <div style={{ textAlign: 'center' }}>
                            <Text type="secondary">
                                Chưa có tài khoản?{' '}
                                <Link to="/register" style={{ color: '#667eea', fontWeight: 600 }}>
                                    Đăng ký ngay
                                </Link>
                            </Text>
                        </div>
                    </Form>
                </Space>
            </Card>
        </div>
    );
};

export default Login;
