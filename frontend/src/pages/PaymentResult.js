import React, { useEffect, useMemo, useRef, useState } from 'react';
import { dispatchBookingDomainSync } from '../utils/bookingCrossModule';
import { Alert, Button, Card, Descriptions, Result, Space, Spin, Typography } from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import { useLocation } from 'react-router-dom';

const { Text } = Typography;
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';

const PaymentResult = () => {
    const location = useLocation();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [data, setData] = useState(null);
    const domainSyncSentRef = useRef(false);

    const queryString = useMemo(() => location.search || '', [location.search]);

    const loadResult = async () => {
        if (!queryString) {
            setError('Thiếu tham số trả về từ VNPay.');
            setLoading(false);
            return;
        }

        setLoading(true);
        setError('');
        try {
            const response = await fetch(`${API_BASE_URL}/api/payments/vnpay/return${queryString}`);
            const payload = await response.json().catch(() => null);
            if (!response.ok) {
                throw new Error(payload?.message || 'Không thể xác minh giao dịch thanh toán.');
            }
            setData(payload);
        } catch (e) {
            setError(e.message || 'Không thể xác minh giao dịch thanh toán.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        domainSyncSentRef.current = false;
        loadResult();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [queryString]);

    useEffect(() => {
        if (loading || error || !data || domainSyncSentRef.current) return;
        const ok = Boolean(data?.verified && data?.responseCode === '00' && data?.transactionStatus === '00');
        if (ok) {
            domainSyncSentRef.current = true;
            dispatchBookingDomainSync({ reason: 'vnpay-return-verified', bookingId: data?.bookingId });
        }
    }, [loading, error, data]);

    useEffect(() => {
        if (loading) {
            document.title = 'Đang xác minh thanh toán | Đặt lịch dịch vụ';
            return;
        }

        const isSuccess = Boolean(data?.verified && data?.responseCode === '00' && data?.transactionStatus === '00');
        if (error) {
            document.title = 'Lỗi xác minh thanh toán | Đặt lịch dịch vụ';
            return;
        }

        document.title = isSuccess
            ? 'Thanh toán thành công | Đặt lịch dịch vụ'
            : 'Thanh toán chưa thành công | Đặt lịch dịch vụ';
    }, [loading, data, error]);

    if (loading) {
        return (
            <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f5f7fb' }}>
                <Spin size="large" tip="Đang xác minh thanh toán...">
                    <div style={{ width: 220, height: 120 }} />
                </Spin>
            </div>
        );
    }

    const isSuccess = Boolean(data?.verified && data?.responseCode === '00' && data?.transactionStatus === '00');

    return (
        <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#f5f7fb', padding: 16 }}>
            <Card style={{ width: 'min(760px, 96vw)' }}>
                {error ? (
                    <Result
                        status="error"
                        title="Xác minh thanh toán thất bại"
                        subTitle={error}
                        extra={[
                            <Button key="retry" icon={<ReloadOutlined />} onClick={loadResult}>Thử lại</Button>
                        ]}
                    />
                ) : (
                    <>
                        <Result
                            status={isSuccess ? 'success' : 'error'}
                            title={isSuccess ? 'Thanh toán thành công' : 'Thanh toán chưa thành công'}
                            subTitle={isSuccess
                                ? 'Giao dịch đã được xác nhận thành công.'
                                : (data?.message || 'Giao dịch thất bại hoặc chưa được xác thực.')}
                            icon={isSuccess ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                            extra={[]}
                        />

                        <Descriptions bordered size="small" column={1} style={{ marginTop: 12 }}>
                            <Descriptions.Item label="Mã đặt lịch">{data?.bookingId || '-'}</Descriptions.Item>
                            <Descriptions.Item label="Mã tham chiếu">{data?.txnRef || '-'}</Descriptions.Item>
                            <Descriptions.Item label="Trạng thái xác minh">{data?.verified ? 'Hợp lệ' : 'Không hợp lệ'}</Descriptions.Item>
                            <Descriptions.Item label="Trạng thái thanh toán">{data?.paymentStatus || '-'}</Descriptions.Item>
                            <Descriptions.Item label="Đã thanh toán">{data?.paidAmount != null ? Number(data.paidAmount).toLocaleString('vi-VN') + 'đ' : '-'}</Descriptions.Item>
                            <Descriptions.Item label="Còn lại">{data?.remainingAmount != null ? Number(data.remainingAmount).toLocaleString('vi-VN') + 'đ' : '-'}</Descriptions.Item>
                        </Descriptions>

                        <Space direction="vertical" style={{ marginTop: 12 }}>
                            <Alert
                                type={isSuccess ? 'success' : 'warning'}
                                showIcon
                                message={isSuccess ? 'Đã cập nhật trạng thái thanh toán trên hệ thống.' : 'Trạng thái chưa hoàn tất.'}
                                description="Nếu vừa thanh toán xong, vui lòng quay lại hệ thống và chờ vài giây để realtime đồng bộ."
                            />
                            <Text type="secondary">Trang này dành cho cả người dùng chưa đăng nhập để tránh bị chuyển về màn hình đăng nhập quản trị.</Text>
                        </Space>
                    </>
                )}
            </Card>
        </div>
    );
};

export default PaymentResult;
