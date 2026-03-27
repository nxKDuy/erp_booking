import React, { useState } from 'react';
import { Modal, Steps, Button, Typography, Space, Card, Row, Col } from 'antd';
import {
    CalendarOutlined,
    AppstoreOutlined,
    DashboardOutlined,
    GiftOutlined,
    SettingOutlined,
    CheckCircleOutlined,
    RocketOutlined,
} from '@ant-design/icons';
import { userAPI, setUser, getUser } from '../services/api';

const { Title, Text, Paragraph } = Typography;

/**
 * Tutorial Component — Hướng dẫn sử dụng cho người dùng lần đầu đăng nhập
 *
 * Hiển thị dưới dạng Modal step-by-step giới thiệu các chức năng chính.
 */
const TutorialGuide = ({ visible, onComplete }) => {
    const [currentStep, setCurrentStep] = useState(0);
    const [completing, setCompleting] = useState(false);

    const steps = [
        {
            title: 'Chào mừng!',
            icon: <RocketOutlined style={{ fontSize: 48, color: '#667eea' }} />,
            heading: 'Chào mừng bạn đến với Hệ thống Đặt lịch Dịch vụ',
            content: (
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                    <Paragraph style={{ fontSize: 16, textAlign: 'center' }}>
                        Hệ thống giúp bạn dễ dàng tìm kiếm và đặt lịch các dịch vụ như
                        sân bóng, phòng khách sạn, spa, phòng khám và nhiều hơn nữa.
                    </Paragraph>
                    <Paragraph style={{ fontSize: 14, textAlign: 'center', color: '#666' }}>
                        Hãy cùng tìm hiểu qua các chức năng chính nhé!
                    </Paragraph>
                </Space>
            ),
        },
        {
            title: 'Tổng quan',
            icon: <DashboardOutlined style={{ fontSize: 48, color: '#1890ff' }} />,
            heading: 'Trang Tổng quan',
            content: (
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                    <Paragraph style={{ fontSize: 15 }}>
                        Đây là trang chính sau khi đăng nhập. Bạn sẽ thấy:
                    </Paragraph>
                    <Row gutter={[12, 12]}>
                        <Col span={12}>
                            <Card size="small" style={{ textAlign: 'center', background: '#f0f5ff' }}>
                                <Text strong>📊 Thống kê tổng hợp</Text>
                                <br />
                                <Text type="secondary">Số lượng đặt lịch, doanh thu</Text>
                            </Card>
                        </Col>
                        <Col span={12}>
                            <Card size="small" style={{ textAlign: 'center', background: '#f0f5ff' }}>
                                <Text strong>📋 Hoạt động gần đây</Text>
                                <br />
                                <Text type="secondary">Các đặt lịch mới nhất</Text>
                            </Card>
                        </Col>
                    </Row>
                </Space>
            ),
        },
        {
            title: 'Đặt lịch',
            icon: <CalendarOutlined style={{ fontSize: 48, color: '#52c41a' }} />,
            heading: 'Đặt lịch dịch vụ',
            content: (
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                    <Paragraph style={{ fontSize: 15 }}>
                        Chức năng chính của hệ thống — đặt lịch sử dụng tài nguyên:
                    </Paragraph>
                    <div style={{ padding: '0 16px' }}>
                        <Paragraph>
                            <Text strong>1.</Text> Chọn loại tài nguyên (sân bóng, phòng khách sạn, spa...)
                        </Paragraph>
                        <Paragraph>
                            <Text strong>2.</Text> Chọn thời gian bắt đầu và kết thúc
                        </Paragraph>
                        <Paragraph>
                            <Text strong>3.</Text> Hệ thống tự động tính giá (theo giờ hoặc theo ngày)
                        </Paragraph>
                        <Paragraph>
                            <Text strong>4.</Text> Xác nhận đặt lịch — nhận email thông báo
                        </Paragraph>
                    </div>
                </Space>
            ),
        },
        {
            title: 'Tài nguyên',
            icon: <AppstoreOutlined style={{ fontSize: 48, color: '#faad14' }} />,
            heading: 'Xem tài nguyên',
            content: (
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                    <Paragraph style={{ fontSize: 15 }}>
                        Hệ thống hỗ trợ nhiều loại tài nguyên khác nhau:
                    </Paragraph>
                    <Row gutter={[8, 8]}>
                        {[
                            { icon: '⚽', name: 'Sân bóng', desc: 'Tính theo giờ' },
                            { icon: '🏨', name: 'Khách sạn', desc: 'Tính theo ngày' },
                            { icon: '💆', name: 'Spa', desc: 'Tính theo giờ' },
                            { icon: '🏥', name: 'Phòng khám', desc: 'Tính theo giờ' },
                        ].map((item, i) => (
                            <Col span={12} key={i}>
                                <Card size="small" style={{ textAlign: 'center' }}>
                                    <div style={{ fontSize: 24 }}>{item.icon}</div>
                                    <Text strong>{item.name}</Text>
                                    <br />
                                    <Text type="secondary" style={{ fontSize: 12 }}>{item.desc}</Text>
                                </Card>
                            </Col>
                        ))}
                    </Row>
                </Space>
            ),
        },
        {
            title: 'Gói combo',
            icon: <GiftOutlined style={{ fontSize: 48, color: '#eb2f96' }} />,
            heading: 'Gói dịch vụ Combo',
            content: (
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                    <Paragraph style={{ fontSize: 15 }}>
                        Tiết kiệm hơn với các gói combo kết hợp nhiều dịch vụ:
                    </Paragraph>
                    <Card size="small" style={{ background: '#fff0f6', border: '1px solid #ffadd2' }}>
                        <Text strong>📦 Ví dụ: Gói Sự kiện Công ty</Text>
                        <br />
                        <Text type="secondary">
                            Phòng họp + Máy chiếu + Nước uống + Wifi — Giảm 5%
                        </Text>
                    </Card>
                    <Paragraph style={{ fontSize: 14, color: '#666' }}>
                        Các combo có thể lồng nhau và áp dụng giảm giá theo từng cấp.
                    </Paragraph>
                </Space>
            ),
        },
        {
            title: 'Cài đặt',
            icon: <SettingOutlined style={{ fontSize: 48, color: '#722ed1' }} />,
            heading: 'Cài đặt tài khoản',
            content: (
                <Space direction="vertical" size="middle" style={{ width: '100%' }}>
                    <Paragraph style={{ fontSize: 15 }}>
                        Quản lý thông tin cá nhân trong phần Cài đặt:
                    </Paragraph>
                    <div style={{ padding: '0 16px' }}>
                        <Paragraph>✏️ Cập nhật họ tên, email, số điện thoại</Paragraph>
                        <Paragraph>🔒 Thay đổi mật khẩu</Paragraph>
                        <Paragraph>📜 Xem lịch sử đặt lịch</Paragraph>
                    </div>
                </Space>
            ),
        },
        {
            title: 'Hoàn tất',
            icon: <CheckCircleOutlined style={{ fontSize: 48, color: '#52c41a' }} />,
            heading: 'Bạn đã sẵn sàng!',
            content: (
                <Space direction="vertical" size="middle" style={{ width: '100%', textAlign: 'center' }}>
                    <Paragraph style={{ fontSize: 16 }}>
                        🎉 Bạn đã nắm được các chức năng cơ bản của hệ thống.
                    </Paragraph>
                    <Paragraph style={{ fontSize: 15 }}>
                        Hãy bắt đầu trải nghiệm bằng cách đặt lịch đầu tiên ngay nhé!
                    </Paragraph>
                    <Paragraph style={{ fontSize: 13, color: '#999' }}>
                        Nhấn <Text strong>"Bắt đầu sử dụng"</Text> để vào hệ thống.
                    </Paragraph>
                </Space>
            ),
        },
    ];

    const handleComplete = async () => {
        setCompleting(true);
        try {
            await userAPI.completeTutorial();
            // Cập nhật localStorage
            const user = getUser();
            if (user) {
                user.tutorialCompleted = true;
                setUser(user);
            }
            onComplete();
        } catch (error) {
            console.error('Lỗi hoàn tất tutorial:', error);
            // Vẫn cho đóng nếu API lỗi
            onComplete();
        } finally {
            setCompleting(false);
        }
    };

    const currentStepData = steps[currentStep];
    const isLastStep = currentStep === steps.length - 1;

    return (
        <Modal
            open={visible}
            closable={false}
            maskClosable={false}
            footer={null}
            width={600}
            centered
            styles={{ body: { padding: '24px 24px 16px' } }}
        >
            {/* Progress Steps */}
            <Steps
                current={currentStep}
                size="small"
                style={{ marginBottom: 24 }}
                items={steps.map((s, i) => ({
                    title: i === currentStep ? s.title : '',
                }))}
            />

            {/* Content */}
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
                {currentStepData.icon}
                <Title level={3} style={{ marginTop: 12, marginBottom: 8 }}>
                    {currentStepData.heading}
                </Title>
            </div>

            <div style={{ minHeight: 180, marginBottom: 24 }}>
                {currentStepData.content}
            </div>

            {/* Navigation Buttons */}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <Button
                    disabled={currentStep === 0}
                    onClick={() => setCurrentStep(currentStep - 1)}
                >
                    Quay lại
                </Button>

                <Space>
                    {!isLastStep && (
                        <Button
                            type="link"
                            onClick={handleComplete}
                            loading={completing}
                        >
                            Bỏ qua hướng dẫn
                        </Button>
                    )}

                    {isLastStep ? (
                        <Button
                            type="primary"
                            onClick={handleComplete}
                            loading={completing}
                            icon={<RocketOutlined />}
                            style={{
                                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                                border: 'none',
                            }}
                        >
                            Bắt đầu sử dụng
                        </Button>
                    ) : (
                        <Button
                            type="primary"
                            onClick={() => setCurrentStep(currentStep + 1)}
                        >
                            Tiếp theo
                        </Button>
                    )}
                </Space>
            </div>
        </Modal>
    );
};

export default TutorialGuide;
