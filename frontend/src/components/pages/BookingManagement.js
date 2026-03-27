import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    Table, Button, Modal, Form, Input, Select, AutoComplete, message, Space, Card, Tag,
    DatePicker, Row, Col, Statistic, Divider, Typography,
    Descriptions, Checkbox, Steps, Alert, Radio, InputNumber, Tabs, Badge, Image
} from 'antd';
import {
    PlusOutlined, MinusCircleOutlined, EyeOutlined, CloseCircleOutlined, CheckCircleOutlined,
    ClockCircleOutlined, CalendarOutlined, UserOutlined,
    ShoppingCartOutlined, ReloadOutlined, MailOutlined, PhoneOutlined, DeleteOutlined,
    FileDoneOutlined, QrcodeOutlined, CreditCardOutlined, SearchOutlined,
    DownloadOutlined, PrinterOutlined, BellOutlined, PictureOutlined
} from '@ant-design/icons';
import { bookingAPI, resourceAPI, comboAPI, paymentAPI, resourceTypeAPI, materialAPI, getUser } from '../../services/api';
import {
    appendPaymentNotificationStore,
    markPaymentNotificationReadById,
    PAYMENT_NOTIFICATION_UPDATED_EVENT,
    readPaymentNotifications,
} from '../../utils/paymentNotifications';
import { MODULE_BOOKING_FIELDS } from '../../utils/moduleBookingConfig';
import dayjs from 'dayjs';
import './BookingManagement.css';

const { Option } = Select;
const { Title, Text } = Typography;
const { RangePicker } = DatePicker;
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';
const CUSTOMER_PROFILES_STORAGE_KEY = 'booking.customer.profiles';

const readCustomerProfiles = () => {
    try {
        const raw = localStorage.getItem(CUSTOMER_PROFILES_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const saveCustomerProfiles = (profiles) => {
    localStorage.setItem(CUSTOMER_PROFILES_STORAGE_KEY, JSON.stringify(profiles || []));
};

const toAbsoluteAssetUrl = (url) => {
    if (!url) return null;
    if (/^https?:\/\//i.test(url)) return url;
    return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
};

/**
 * Booking Management Component - Cải tiến
 * - Email validation
 * - Admin/User separation
 * - Minute-accurate duration
 */
function BookingManagement() {
    const [form] = Form.useForm();
    const [bookings, setBookings] = useState([]);
    const [resources, setResources] = useState([]);
    const [resourceTypes, setResourceTypes] = useState([]);
    const [combos, setCombos] = useState([]);
    const [loading, setLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [detailVisible, setDetailVisible] = useState(false);
    const [selectedBooking, setSelectedBooking] = useState(null);
    const [selectedRowKeys, setSelectedRowKeys] = useState([]);
    const [currentStep, setCurrentStep] = useState(0);

    // Form states
    const [selectedResource, setSelectedResource] = useState(null);
    const [startTime, setStartTime] = useState(null);
    const [endTime, setEndTime] = useState(null);
    const [duration, setDuration] = useState({ minutes: 0, hours: 0, days: 0 });
    const [finalPrice, setFinalPrice] = useState(0);
    const [priceBreakdown, setPriceBreakdown] = useState([]);
    const [selectedCombo, setSelectedCombo] = useState(null);
    const [decorators, setDecorators] = useState({
        vat: false,
        serviceFee: false,
        peakHour: false,
        holiday: false,
    });
    const [customDecorators, setCustomDecorators] = useState([]);
    const [resourceBookings, setResourceBookings] = useState([]); // Bookings của resource đang chọn
    const [materialPreview, setMaterialPreview] = useState([]);
    const [materialAdjustments, setMaterialAdjustments] = useState({});
    const [materialPreviewLoading, setMaterialPreviewLoading] = useState(false);
    const [qrModalVisible, setQrModalVisible] = useState(false);
    const [qrPaymentData, setQrPaymentData] = useState(null);
    const [paymentOptionVisible, setPaymentOptionVisible] = useState(false);
    const [paymentTargetBooking, setPaymentTargetBooking] = useState(null);
    const [paymentMethodSelected, setPaymentMethodSelected] = useState('VNPAY');
    const [paymentModeSelected, setPaymentModeSelected] = useState('FULL');
    const [depositAmountSelected, setDepositAmountSelected] = useState(null);
    const [sendPaymentLinkEmail, setSendPaymentLinkEmail] = useState(false);
    const [receiverEmail, setReceiverEmail] = useState('');
    const [paymentSubmitting, setPaymentSubmitting] = useState(false);
    const [paymentLinkDeliveryMap, setPaymentLinkDeliveryMap] = useState({});
    const [paymentMonitorVisible, setPaymentMonitorVisible] = useState(true);
    const [paymentTrackers, setPaymentTrackers] = useState({});
    const [paymentNotifications, setPaymentNotifications] = useState(() => readPaymentNotifications());
    const [nowTick, setNowTick] = useState(Date.now());
    const paymentEventSourcesRef = useRef(new Map());
    const notifiedPaidIdsRef = useRef(new Set());
    const resourcesRef = useRef([]);
    const [filterKeyword, setFilterKeyword] = useState('');
    const [filterDateRange, setFilterDateRange] = useState(null);
    const [slotAnchorDate, setSlotAnchorDate] = useState(dayjs().startOf('day'));

    // Statistics
    const [stats, setStats] = useState({
        total: 0,
        confirmed: 0,
        pending: 0,
        cancelled: 0
    });
    const currentUser = getUser();
    const isAdmin = currentUser?.roles?.includes('ROLE_ADMIN');
    const [eligibleCombos, setEligibleCombos] = useState([]);
    const [customerProfiles, setCustomerProfiles] = useState(() => readCustomerProfiles());
    const watchedCinemaShowSlotKey = Form.useWatch('module_showSlotKey', form);
    const watchedCinemaTicketCount = Form.useWatch('module_ticketCount', form);

    const selectedResourceType = useMemo(() => {
        if (!selectedResource?.type) return null;
        return resourceTypes.find((type) => type.code === selectedResource.type) || null;
    }, [resourceTypes, selectedResource?.type]);

    const selectedModuleCode = useMemo(() => {
        return selectedResource?.dynamicAttributes?.moduleCode
            || selectedResourceType?.moduleCode
            || null;
    }, [selectedResource?.dynamicAttributes?.moduleCode, selectedResourceType?.moduleCode]);

    const selectedModuleFields = useMemo(() => {
        if (!selectedModuleCode) return [];
        return MODULE_BOOKING_FIELDS[selectedModuleCode] || [];
    }, [selectedModuleCode]);

    const unreadPaymentNotificationCount = useMemo(
        () => paymentNotifications.filter((item) => !item.read).length,
        [paymentNotifications]
    );

    const markPaymentNotificationRead = useCallback((id) => {
        const next = markPaymentNotificationReadById(id);
        setPaymentNotifications(next);
    }, []);

    const appendPaymentNotification = useCallback((notification) => {
        const next = appendPaymentNotificationStore(notification);
        setPaymentNotifications(next);
    }, []);

    const stepFields = useMemo(() => ([
        ['customerName', 'customerPhone', 'customerEmail'],
        ['resourceId', 'startTime', 'endTime', ...selectedModuleFields.map((field) => field.name)],
        [],
        []
    ]), [selectedModuleFields]);

    const formatVndInput = useCallback((value) => {
        if (value === null || value === undefined || value === '') return '';
        return `${Number(value).toLocaleString('vi-VN')}`;
    }, []);

    const parseVndInput = useCallback((value) => {
        if (value === null || value === undefined) return null;
        const normalized = String(value).replace(/\./g, '').replace(/,/g, '').replace(/\s/g, '');
        if (!normalized) return null;
        const parsed = Number(normalized);
        return Number.isNaN(parsed) ? null : parsed;
    }, []);

    const fetchApplicableCombos = useCallback(async (resource, start, end) => {
        if (!resource || !start || !end) {
            setEligibleCombos([]);
            return;
        }

        const minutes = dayjs(end).diff(dayjs(start), 'minute');
        if (minutes <= 0) {
            setEligibleCombos([]);
            return;
        }

        let baseAmount;
        if (resource.pricingStrategy === 'DAILY') {
            baseAmount = resource.basePrice * (minutes / 1440);
        } else if (resource.pricingStrategy === 'CUSTOM_UNIT') {
            const unitMinutes = Number(resource?.dynamicAttributes?.billingUnitMinutes || 60);
            const safeUnitMinutes = Number.isNaN(unitMinutes) ? 60 : Math.max(15, unitMinutes);
            const units = Math.max(1, Math.ceil(minutes / safeUnitMinutes));
            baseAmount = resource.basePrice * units;
        } else {
            baseAmount = resource.basePrice * (minutes / 60);
        }

        try {
            const data = await comboAPI.getApplicable(resource.type, Math.max(Math.round(baseAmount), 0));
            setEligibleCombos(Array.isArray(data) ? data : []);
        } catch (error) {
            // fallback local filter nếu backend chưa sẵn sàng
            const fallback = (combos || []).filter(c => {
                if (c.status && c.status !== 'ACTIVE') return false;
                const applicableTypes = c.applicableResourceTypes || [];
                const typeOk = applicableTypes.length === 0 || applicableTypes.includes(resource.type);
                const minBookingAmount = Number(c.minBookingAmount || 0);
                const amountOk = minBookingAmount <= 0 || baseAmount >= minBookingAmount;
                return typeOk && amountOk;
            });
            setEligibleCombos(fallback);
        }

    }, [combos]);

    const materialEstimatedCost = useMemo(() => {
        return (materialPreview || []).reduce((sum, item) => {
            const defaultQty = Number(item?.quantityPerBooking || 0);
            const selectedQty = Number(materialAdjustments?.[item?.materialId] ?? defaultQty);
            const safeDefaultQty = defaultQty > 0 ? defaultQty : 1;
            const unitCost = Number(item?.estimatedCost || 0) / safeDefaultQty;
            const value = unitCost * Math.max(0, selectedQty);
            return sum + (Number.isNaN(value) ? 0 : value);
        }, 0);
    }, [materialAdjustments, materialPreview]);

    const fetchMaterialPreview = useCallback(async (resourceId) => {
        if (!resourceId) {
            setMaterialPreview([]);
            setMaterialAdjustments({});
            return;
        }

        setMaterialPreviewLoading(true);
        try {
            const data = await materialAPI.getPreviewByResource(resourceId);
            const previewList = Array.isArray(data) ? data : [];
            setMaterialPreview(previewList);
            const nextAdjustments = {};
            previewList.forEach((item) => {
                if (item?.materialId) {
                    nextAdjustments[item.materialId] = Number(item.quantityPerBooking || 0);
                }
            });
            setMaterialAdjustments(nextAdjustments);
        } catch (error) {
            setMaterialPreview([]);
            setMaterialAdjustments({});
            message.warning('Không tải được vật tư dự kiến cho tài nguyên này.');
        } finally {
            setMaterialPreviewLoading(false);
        }
    }, []);

    const getPricingUnitLabel = useCallback((resource) => {
        if (!resource) return 'đơn vị';
        if (resource.pricingStrategy === 'HOURLY') return 'giờ';
        if (resource.pricingStrategy === 'DAILY') return 'ngày';
        if (resource.pricingStrategy === 'CUSTOM_UNIT') {
            const label = String(resource.dynamicAttributes?.billingUnitLabel || '').trim();
            if (label) return label;
            const unitMinutes = Number(resource.dynamicAttributes?.billingUnitMinutes || 60);
            return `${Math.max(15, Number.isNaN(unitMinutes) ? 60 : unitMinutes)} phút`;
        }
        return 'đơn vị';
    }, []);

    const fetchResourceBookings = useCallback(async (resourceId) => {
        if (!resourceId) {
            setResourceBookings([]);
            return;
        }

        try {
            const data = await bookingAPI.getByResource(resourceId);
            setResourceBookings(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Lỗi khi tải lịch đặt:', error);
            setResourceBookings([]);
        }
    }, []);

    /**
     * Calculate duration in minutes, hours, and days
     */
    const calculateDuration = useCallback((start, end) => {
        if (!start || !end) return { minutes: 0, hours: 0, days: 0 };
        const minutes = dayjs(end).diff(dayjs(start), 'minute');
        return {
            minutes,
            hours: minutes / 60,
            days: minutes / 1440
        };
    }, []);

    const getConflictingBookings = useCallback((start, end) => {
        if (!start || !end) return [];
        const startMoment = dayjs(start);
        const endMoment = dayjs(end);
        if (!endMoment.isAfter(startMoment)) return [];

        const cleanupBufferMinutes = Math.max(
            0,
            Number(
                selectedResource?.dynamicAttributes?.cleanupBufferMinutes
                ?? selectedResource?.dynamicAttributes?.bufferMinutes
                ?? 1
            ) || 0
        );

        return (resourceBookings || []).filter((booking) => {
            if (booking?.status === 'CANCELLED') return false;
            const bookingStart = dayjs(booking.startTime).subtract(cleanupBufferMinutes, 'minute');
            const bookingEnd = dayjs(booking.endTime).add(cleanupBufferMinutes, 'minute');
            return startMoment.isBefore(bookingEnd) && endMoment.isAfter(bookingStart);
        });
    }, [resourceBookings, selectedResource]);

    const hasTimeConflict = useCallback((start, end) => {
        return getConflictingBookings(start, end).length > 0;
    }, [getConflictingBookings]);

    const parseTimeValue = useCallback((value) => {
        if (!value) return null;
        const match = String(value).trim().match(/^(\d{1,2}):(\d{2})$/);
        if (!match) return null;
        const hour = Number(match[1]);
        const minute = Number(match[2]);
        if (Number.isNaN(hour) || Number.isNaN(minute) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
            return null;
        }
        return { hour, minute };
    }, []);

    const suggestedTimeSlots = useMemo(() => {
        const raw = selectedResource?.dynamicAttributes?.showSlots
            || selectedResource?.dynamicAttributes?.suggestedTimeSlots;
        if (!Array.isArray(raw)) return [];

        const parseLabelRange = (labelValue) => {
            const text = String(labelValue || '').trim();
            const parts = text.split('-').map((s) => s.trim());
            if (parts.length !== 2) return null;
            const start = parseTimeValue(parts[0]);
            const end = parseTimeValue(parts[1]);
            if (!start || !end) return null;
            return { start, end, label: text };
        };

        return raw
            .map((slot, index) => {
                if (typeof slot === 'string') {
                    const parts = slot.split('-').map(s => s.trim());
                    if (parts.length !== 2) return null;
                    const start = parseTimeValue(parts[0]);
                    const end = parseTimeValue(parts[1]);
                    if (!start || !end) return null;
                    return {
                        key: `slot-${index}`,
                        label: slot,
                        start,
                        end,
                        movieTitle: null,
                        ticketPrice: null,
                    };
                }

                if (slot && typeof slot === 'object') {
                    let start = parseTimeValue(slot.start);
                    let end = parseTimeValue(slot.end);
                    let label = typeof slot.label === 'string' ? slot.label : '';

                    if ((!start || !end) && label) {
                        const fromLabel = parseLabelRange(label);
                        if (fromLabel) {
                            start = fromLabel.start;
                            end = fromLabel.end;
                            label = fromLabel.label;
                        }
                    }

                    if (!start || !end) return null;

                    const safeLabel = typeof label === 'string' && label.trim()
                        ? label.trim()
                        : `${String(slot.start || '').trim()} - ${String(slot.end || '').trim()}`;

                    return {
                        key: String(slot.key || `slot-${index}`),
                        label: safeLabel,
                        start,
                        end,
                        movieTitle: typeof slot.movieTitle === 'string' ? slot.movieTitle.trim() : null,
                        ticketPrice: Number(slot.ticketPrice || 0) > 0 ? Number(slot.ticketPrice) : null,
                    };
                }

                return null;
            })
            .filter(Boolean);
    }, [parseTimeValue, selectedResource]);

    const autoSuggestedTimeSlots = useMemo(() => {
        if (suggestedTimeSlots.length > 0) return [];

        const hourlyCount = {};
        (resourceBookings || []).forEach((booking) => {
            if (booking?.status === 'CANCELLED') return;
            const hour = dayjs(booking.startTime).hour();
            hourlyCount[hour] = (hourlyCount[hour] || 0) + 1;
        });

        const topHours = Object.entries(hourlyCount)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([hour]) => Number(hour));

        return topHours.map((hour, idx) => {
            const startHour = Math.max(0, Math.min(hour, 22));
            const endHour = Math.min(startHour + 2, 23);
            return {
                key: `auto-slot-${idx}`,
                label: `${String(startHour).padStart(2, '0')}:00 - ${String(endHour).padStart(2, '0')}:00`,
                start: { hour: startHour, minute: 0 },
                end: { hour: endHour, minute: 0 },
            };
        });
    }, [resourceBookings, suggestedTimeSlots.length]);

    const effectiveSuggestedSlots = suggestedTimeSlots.length > 0 ? suggestedTimeSlots : autoSuggestedTimeSlots;

    const applySuggestedSlot = useCallback((slot) => {
        const baseDate = dayjs(slotAnchorDate || dayjs()).startOf('day');
        let newStart = baseDate.hour(slot.start.hour).minute(slot.start.minute).second(0).millisecond(0);
        let newEnd = baseDate.hour(slot.end.hour).minute(slot.end.minute).second(0).millisecond(0);
        if (!newEnd.isAfter(newStart)) {
            newEnd = newEnd.add(1, 'day');
        }

        const now = dayjs();
        if (!newStart.isAfter(now)) {
            message.warning('Khung giờ gợi ý đã qua thời điểm hiện tại, vui lòng chọn ngày khác.');
            return;
        }
        if (hasTimeConflict(newStart, newEnd)) {
            message.warning('Khung giờ gợi ý đang bị trùng lịch, vui lòng chọn khung khác.');
            return;
        }

        form.setFieldsValue({ startTime: newStart, endTime: newEnd });
        setStartTime(newStart);
        setEndTime(newEnd);
    }, [form, hasTimeConflict, slotAnchorDate]);

    const moduleSlotOptions = useMemo(() => {
        return effectiveSuggestedSlots.map((slot) => ({
            label: [
                slot.label,
                slot.movieTitle ? `- ${slot.movieTitle}` : null,
                slot.ticketPrice ? `(${Number(slot.ticketPrice).toLocaleString('vi-VN')}đ/vé)` : null,
            ].filter(Boolean).join(' '),
            value: slot.key,
        }));
    }, [effectiveSuggestedSlots]);

    const selectedCinemaSlot = useMemo(() => {
        if (!watchedCinemaShowSlotKey) return null;
        return effectiveSuggestedSlots.find((slot) => slot.key === watchedCinemaShowSlotKey) || null;
    }, [effectiveSuggestedSlots, watchedCinemaShowSlotKey]);

    const extractModuleDataFromValues = useCallback((values) => {
        const moduleData = {};
        Object.entries(values || {}).forEach(([key, val]) => {
            if (key.startsWith('module_') && val !== undefined && val !== null && val !== '') {
                moduleData[key.replace(/^module_/, '')] = val;
            }
        });
        return moduleData;
    }, []);

    const renderModuleSpecificFields = useCallback(() => {
        if (!selectedModuleCode || selectedModuleFields.length === 0) return null;

        return (
            <Card size="small" title={`Thông tin chuyên biệt mô-đun (${selectedModuleCode})`} style={{ marginBottom: 16 }}>
                {selectedModuleCode === 'CINEMA_MODULE' && (
                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 12 }}
                        message={`Rạp chiếu: ${selectedResource?.name || '-'} | Định dạng: ${selectedResource?.dynamicAttributes?.screenType || '-'} | Sức chứa: ${selectedResource?.dynamicAttributes?.seatCount || '-'} ghế`}
                        description={selectedCinemaSlot?.ticketPrice
                            ? `Giá vé xuất chiếu đang chọn: ${Number(selectedCinemaSlot.ticketPrice).toLocaleString('vi-VN')}đ/vé`
                            : 'Giá vé sẽ lấy theo cấu hình tài nguyên nếu chưa có giá riêng cho xuất chiếu.'}
                    />
                )}
                <Row gutter={12}>
                    {selectedModuleFields.map((field) => (
                        <Col span={12} key={field.name}>
                            <Form.Item
                                name={field.name}
                                label={field.label}
                                rules={field.required ? [{ required: true, message: `Vui lòng nhập/chọn ${field.label.toLowerCase()}` }] : []}
                            >
                                {field.type === 'select' ? (
                                    <Select
                                        placeholder={`Chọn ${field.label.toLowerCase()}`}
                                        options={field.name === 'module_showSlotKey'
                                            ? moduleSlotOptions
                                            : (field.options || []).map((opt) => ({ label: opt, value: opt }))}
                                        onChange={(value) => {
                                            if (field.name === 'module_showSlotKey') {
                                                const selected = effectiveSuggestedSlots.find((slot) => slot.key === value);
                                                if (selected) {
                                                    applySuggestedSlot(selected);
                                                    if (selected.movieTitle) {
                                                        form.setFieldsValue({ module_movieTitle: selected.movieTitle });
                                                    }
                                                }
                                            }
                                        }}
                                    />
                                ) : field.type === 'number' ? (
                                    <InputNumber
                                        min={field.min ?? 0}
                                        max={field.max}
                                        style={{ width: '100%' }}
                                        placeholder={`Nhập ${field.label.toLowerCase()}`}
                                    />
                                ) : (
                                    <Input placeholder={field.placeholder || `Nhập ${field.label.toLowerCase()}`} />
                                )}
                            </Form.Item>
                        </Col>
                    ))}
                </Row>
            </Card>
        );
    }, [
        applySuggestedSlot,
        effectiveSuggestedSlots,
        moduleSlotOptions,
        selectedModuleCode,
        selectedModuleFields,
        selectedCinemaSlot?.ticketPrice,
        selectedResource?.dynamicAttributes?.screenType,
        selectedResource?.dynamicAttributes?.seatCount,
        selectedResource?.name,
        form,
    ]);

    const buildDisabledMinutesMap = useCallback((date, includePast = false, minMoment = null) => {
        const disabledMinutes = {};
        const disabledHours = new Set();
        const targetDay = dayjs(date);
        const cleanupBufferMinutes = Math.max(
            0,
            Number(
                selectedResource?.dynamicAttributes?.cleanupBufferMinutes
                ?? selectedResource?.dynamicAttributes?.bufferMinutes
                ?? 1
            ) || 0
        );

        const addMinute = (hour, minute) => {
            if (!disabledMinutes[hour]) disabledMinutes[hour] = new Set();
            disabledMinutes[hour].add(minute);
            if (disabledMinutes[hour].size >= 60) {
                disabledHours.add(hour);
            }
        };

        if (includePast) {
            const now = dayjs();
            if (targetDay.isSame(now, 'day')) {
                for (let h = 0; h < now.hour(); h++) {
                    for (let m = 0; m < 60; m++) addMinute(h, m);
                }
                for (let m = 0; m <= now.minute(); m++) addMinute(now.hour(), m);
            }
        }

        if (minMoment && targetDay.isSame(minMoment, 'day')) {
            for (let h = 0; h < minMoment.hour(); h++) {
                for (let m = 0; m < 60; m++) addMinute(h, m);
            }
            for (let m = 0; m <= minMoment.minute(); m++) addMinute(minMoment.hour(), m);
        }

        (resourceBookings || []).forEach((booking) => {
            if (booking?.status === 'CANCELLED') return;
            const bookingStart = dayjs(booking.startTime).subtract(cleanupBufferMinutes, 'minute');
            const bookingEnd = dayjs(booking.endTime).add(cleanupBufferMinutes, 'minute');
            if (!targetDay.isSame(bookingStart, 'day')
                && !targetDay.isSame(bookingEnd, 'day')
                && !(targetDay.isAfter(bookingStart, 'day') && targetDay.isBefore(bookingEnd, 'day'))) {
                return;
            }

            const startHour = targetDay.isSame(bookingStart, 'day') ? bookingStart.hour() : 0;
            const endHour = targetDay.isSame(bookingEnd, 'day') ? bookingEnd.hour() : 23;

            for (let hour = startHour; hour <= endHour; hour++) {
                const fromMinute = (hour === startHour && targetDay.isSame(bookingStart, 'day')) ? bookingStart.minute() : 0;
                const toMinuteExclusive = (hour === endHour && targetDay.isSame(bookingEnd, 'day')) ? bookingEnd.minute() : 60;
                for (let minute = fromMinute; minute < toMinuteExclusive; minute++) {
                    addMinute(hour, minute);
                }
            }
        });

        return {
            disabledHours: Array.from(disabledHours).sort((a, b) => a - b),
            disabledMinutes: Object.fromEntries(
                Object.entries(disabledMinutes).map(([hour, minuteSet]) => [Number(hour), Array.from(minuteSet).sort((a, b) => a - b)])
            )
        };
    }, [resourceBookings, selectedResource]);

    const mergeDisabledByPredicate = useCallback((selectedDate, baseMap, predicate) => {
        const hourToMinutes = new Map();

        for (let hour = 0; hour < 24; hour++) {
            hourToMinutes.set(hour, new Set(baseMap.disabledMinutes[hour] || []));
        }

        for (let hour = 0; hour < 24; hour++) {
            for (let minute = 0; minute < 60; minute++) {
                const candidate = dayjs(selectedDate)
                    .hour(hour)
                    .minute(minute)
                    .second(0)
                    .millisecond(0);
                if (predicate(candidate)) {
                    hourToMinutes.get(hour).add(minute);
                }
            }
        }

        const disabledHours = [];
        const disabledMinutes = {};

        for (let hour = 0; hour < 24; hour++) {
            const minutes = Array.from(hourToMinutes.get(hour)).sort((a, b) => a - b);
            if (minutes.length >= 60) {
                disabledHours.push(hour);
            }
            if (minutes.length > 0) {
                disabledMinutes[hour] = minutes;
            }
        }

        return {
            disabledHours,
            disabledMinutes
        };
    }, []);

    const buildStartPickerLockMap = useCallback((selectedDate) => {
        const baseMap = buildDisabledMinutesMap(selectedDate, true, null);
        if (!endTime) {
            return baseMap;
        }

        const endMoment = dayjs(endTime);
        return mergeDisabledByPredicate(selectedDate, baseMap, (candidateStart) => {
            if (!candidateStart.isBefore(endMoment)) {
                return true;
            }
            return hasTimeConflict(candidateStart, endMoment);
        });
    }, [buildDisabledMinutesMap, endTime, hasTimeConflict, mergeDisabledByPredicate]);

    const buildEndPickerLockMap = useCallback((selectedDate) => {
        const minEndMoment = startTime ? dayjs(startTime) : null;
        const baseMap = buildDisabledMinutesMap(selectedDate, true, minEndMoment);
        if (!minEndMoment) {
            return baseMap;
        }

        return mergeDisabledByPredicate(selectedDate, baseMap, (candidateEnd) => {
            if (!candidateEnd.isAfter(minEndMoment)) {
                return true;
            }
            return hasTimeConflict(minEndMoment, candidateEnd);
        });
    }, [buildDisabledMinutesMap, hasTimeConflict, mergeDisabledByPredicate, startTime]);

    const countDisabledMinutes = useCallback((lockMap) => {
        let count = 0;
        for (let hour = 0; hour < 24; hour++) {
            count += (lockMap?.disabledMinutes?.[hour] || []).length;
        }
        return count;
    }, []);

    const isDayFullyLockedForStart = useCallback((dateValue) => {
        const day = dayjs(dateValue).startOf('day');
        const lockMap = buildStartPickerLockMap(day);
        return countDisabledMinutes(lockMap) >= 1440;
    }, [buildStartPickerLockMap, countDisabledMinutes]);

    const isDayFullyLockedForEnd = useCallback((dateValue) => {
        const day = dayjs(dateValue).startOf('day');
        const lockMap = buildEndPickerLockMap(day);
        return countDisabledMinutes(lockMap) >= 1440;
    }, [buildEndPickerLockMap, countDisabledMinutes]);

    /**
     * Calculate price with combos and decorators
     */
    const calculatePrice = useCallback((resource, start, end, decs, combo, customDecs) => {
        if (!resource || !start || !end) {
            setFinalPrice(0);
            setPriceBreakdown([]);
            return;
        }

        const dur = calculateDuration(start, end);
        setDuration(dur);

        let price = 0;
        const breakdown = [];

        // Luôn tính giá cơ bản theo strategy trước
        if (selectedModuleCode === 'CINEMA_MODULE') {
            const ticketCount = Math.max(1, Number(watchedCinemaTicketCount || 1));
            const ticketPrice = Number(
                selectedCinemaSlot?.ticketPrice
                || resource?.dynamicAttributes?.defaultTicketPrice
                || resource.basePrice
                || 0
            );
            price = ticketPrice * ticketCount;
            breakdown.push({
                name: `Giá vé phim (${ticketCount} vé)`,
                formula: `${Number(ticketPrice).toLocaleString('vi-VN')} × ${ticketCount} vé`,
                amount: price,
            });
        } else if (resource.pricingStrategy === 'HOURLY') {
            price = resource.basePrice * dur.hours;
            breakdown.push({
                name: `Giá cơ bản (${dur.minutes} phút ~ ${dur.hours.toFixed(2)} giờ)`,
                formula: `${resource.basePrice.toLocaleString('vi-VN')} × ${dur.hours.toFixed(2)} giờ`,
                amount: price
            });
        } else if (resource.pricingStrategy === 'DAILY') {
            price = resource.basePrice * dur.days;
            breakdown.push({
                name: `Giá cơ bản (${dur.minutes} phút ~ ${dur.days.toFixed(2)} ngày)`,
                formula: `${resource.basePrice.toLocaleString('vi-VN')} × ${dur.days.toFixed(2)} ngày`,
                amount: price
            });
        } else if (resource.pricingStrategy === 'CUSTOM_UNIT') {
            const unitMinutes = Number(resource?.dynamicAttributes?.billingUnitMinutes || 60);
            const safeUnitMinutes = Number.isNaN(unitMinutes) ? 60 : Math.max(15, unitMinutes);
            const units = Math.max(1, Math.ceil(dur.minutes / safeUnitMinutes));
            const unitLabel = getPricingUnitLabel(resource);
            price = resource.basePrice * units;
            breakdown.push({
                name: `Giá cơ bản (${dur.minutes} phút ~ ${units} ${unitLabel})`,
                formula: `${resource.basePrice.toLocaleString('vi-VN')} × ${units} ${unitLabel}`,
                amount: price
            });
        }

        // Combo giảm giá theo điều kiện (không ghi đè giá cứng finalPrice)
        if (combo) {
            const applicableTypes = combo.applicableResourceTypes || [];
            const typeOk = applicableTypes.length === 0 || applicableTypes.includes(resource.type);
            const minAmount = Number(combo.minBookingAmount || 0);

            if (typeOk && price >= minAmount) {
                const percent = Number(combo.discountPercent || 0);
                let comboDiscount = (price * percent) / 100;
                const maxDiscount = Number(combo.maxDiscountAmount || 0);
                if (maxDiscount > 0) {
                    comboDiscount = Math.min(comboDiscount, maxDiscount);
                }

                price -= comboDiscount;
                breakdown.push({
                    name: `Combo ${combo.name}`,
                    formula: `-${percent}%${maxDiscount > 0 ? ` (tối đa ${maxDiscount.toLocaleString('vi-VN')}đ)` : ''}`,
                    amount: -comboDiscount,
                    type: 'combo'
                });
            } else {
                breakdown.push({
                    name: `Combo ${combo.name}`,
                    formula: `Không đủ điều kiện áp dụng`,
                    amount: 0,
                    type: 'combo-invalid'
                });
            }
        }

        let totalPrice = price;
        const basePrice = price; // Lưu giá cơ bản để tính phụ phí

        // Decorators - Tính trên GIÁ CƠ BẢN (basePrice), KHÔNG tích lũy
        if (decs.vat) {
            const vat = basePrice * 0.1;
            totalPrice += vat;
            breakdown.push({
                name: 'VAT 10%',
                formula: `${basePrice.toLocaleString('vi-VN')} × 10%`,
                amount: vat,
                type: 'tax'
            });
        }

        if (decs.serviceFee) {
            const fee = basePrice * 0.05;
            totalPrice += fee;
            breakdown.push({
                name: 'Phí dịch vụ 5%',
                formula: `${basePrice.toLocaleString('vi-VN')} × 5%`,
                amount: fee,
                type: 'fee'
            });
        }

        if (decs.peakHour) {
            const peak = basePrice * 0.2;
            totalPrice += peak;
            breakdown.push({
                name: 'Phụ thu giờ cao điểm 20%',
                formula: `${basePrice.toLocaleString('vi-VN')} × 20%`,
                amount: peak,
                type: 'surcharge'
            });
        }

        if (decs.holiday) {
            const holiday = basePrice * 0.3;
            totalPrice += holiday;
            breakdown.push({
                name: 'Phụ thu ngày lễ 30%',
                formula: `${basePrice.toLocaleString('vi-VN')} × 30%`,
                amount: holiday,
                type: 'surcharge'
            });
        }

        // Custom Decorators - Phí do admin nhập trực tiếp
        customDecs.forEach((cd) => {
            if (cd.name && cd.price) {
                const priceStr = String(cd.price).trim();
                let customFee = 0;
                let formula = '';

                // Xử lý ký tự %, +, -
                if (priceStr.includes('%')) {
                    // Phần trăm: +10%, -5%, 10%
                    const percentMatch = priceStr.match(/([+-]?\d+\.?\d*)%/);
                    if (percentMatch) {
                        const percent = parseFloat(percentMatch[1]);
                        customFee = totalPrice * (percent / 100);
                        formula = `${(totalPrice).toLocaleString('vi-VN')} × ${percent}%`;
                    }
                } else {
                    // Số tiền cố định: +50000, -10000, 50000
                    const amount = parseFloat(priceStr.replace(/[.,\s]/g, ''));
                    if (!isNaN(amount)) {
                        customFee = amount;
                        formula = priceStr.startsWith('-') ? 'Giảm trừ' : 'Phụ thu cố định';
                    }
                }

                if (customFee !== 0) {
                    totalPrice += customFee;
                    breakdown.push({
                        name: cd.name,
                        formula: formula,
                        amount: customFee,
                        type: 'custom'
                    });
                }
            }
        });

        setFinalPrice(Math.round(totalPrice));
        setPriceBreakdown(breakdown);
    }, [calculateDuration, getPricingUnitLabel, selectedCinemaSlot?.ticketPrice, selectedModuleCode, watchedCinemaTicketCount]);

    const mapBookingsWithResource = useCallback((bookingsRes, resourcesRes) => {
        return (bookingsRes || []).map(booking => {
            const resource = (resourcesRes || []).find(r => r.id === booking.resourceId);
            return {
                ...booking,
                resourceName: resource?.name || booking.resourceName || 'Không xác định',
                resourceBasePrice: resource?.basePrice || booking.resourceBasePrice || 0,
                resourceType: resource?.type || booking.resourceType || ''
            };
        });
    }, []);

    const updateStatsFromBookings = useCallback((bookingsData) => {
        const total = bookingsData?.length || 0;
        const confirmed = bookingsData?.filter(b => b.status === 'CONFIRMED')?.length || 0;
        const pending = bookingsData?.filter(b => b.status === 'PENDING')?.length || 0;
        const cancelled = bookingsData?.filter(b => b.status === 'CANCELLED')?.length || 0;
        setStats({ total, confirmed, pending, cancelled });
    }, []);

    const fetchCatalogData = useCallback(async () => {
        let loadedResources = [];
        const [resourcesResult, combosResult, resourceTypesResult] = await Promise.allSettled([
            resourceAPI.getAll(),
            comboAPI.getAll(),
            resourceTypeAPI.getAll()
        ]);

        if (resourcesResult.status === 'fulfilled') {
            loadedResources = Array.isArray(resourcesResult.value) ? resourcesResult.value : [];
            setResources(loadedResources);
        } else {
            message.warning('Tải danh sách tài nguyên chậm, sẽ thử lại sau.');
        }

        if (combosResult.status === 'fulfilled') {
            setCombos(combosResult.value || []);
        } else {
            message.warning('Tải combo chậm, đã chuyển sang chế độ tối giản.');
        }

        if (resourceTypesResult.status === 'fulfilled') {
            setResourceTypes(Array.isArray(resourceTypesResult.value) ? resourceTypesResult.value : []);
        } else {
            message.warning('Không tải được metadata loại tài nguyên, một số logic mô-đun có thể bị giới hạn.');
        }

        return loadedResources;
    }, []);

    const fetchBookingsData = useCallback(async (silent = false, resourcesSource = null) => {
        if (!silent) setLoading(true);
        try {
            const bookingsRes = await bookingAPI.getAll();
            const resourcesForMap = Array.isArray(resourcesSource) ? resourcesSource : resourcesRef.current;
            const bookingsWithResource = mapBookingsWithResource(bookingsRes, resourcesForMap);
            setBookings(bookingsWithResource);
            updateStatsFromBookings(bookingsWithResource);
        } catch (error) {
            if (!silent) {
                message.error('Không thể tải danh sách đặt lịch: ' + error.message);
            }
        } finally {
            if (!silent) setLoading(false);
        }
    }, [mapBookingsWithResource, updateStatsFromBookings]);

    const fetchData = useCallback(async () => {
        const loadedResources = await fetchCatalogData();
        await fetchBookingsData(false, loadedResources);
    }, [fetchBookingsData, fetchCatalogData]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    useEffect(() => {
        const eventSources = paymentEventSourcesRef.current;
        return () => {
            eventSources.forEach((source) => source.close());
            eventSources.clear();
        };
    }, []);

    useEffect(() => {
        const timer = setInterval(() => setNowTick(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        const handleNotificationSync = () => {
            setPaymentNotifications(readPaymentNotifications());
        };
        window.addEventListener(PAYMENT_NOTIFICATION_UPDATED_EVENT, handleNotificationSync);
        return () => window.removeEventListener(PAYMENT_NOTIFICATION_UPDATED_EVENT, handleNotificationSync);
    }, []);

    useEffect(() => {
        const handleFocusPayment = (event) => {
            const bookingId = event?.detail?.bookingId;
            setPaymentMonitorVisible(true);
            if (!bookingId) return;

            const booking = (bookings || []).find((b) => b.id === bookingId);
            if (booking) {
                setSelectedBooking(booking);
                setDetailVisible(true);
            }
            setPaymentTrackers((prev) => {
                if (!prev[bookingId]) return prev;
                return {
                    ...prev,
                    [bookingId]: {
                        ...prev[bookingId],
                        closed: false,
                    },
                };
            });
        };

        window.addEventListener('booking-payment-focus', handleFocusPayment);
        return () => window.removeEventListener('booking-payment-focus', handleFocusPayment);
    }, [bookings]);

    useEffect(() => {
        resourcesRef.current = resources;
    }, [resources]);

    useEffect(() => {
        if (!resources.length) return;
        setBookings((prevBookings) => {
            if (!prevBookings.length) return prevBookings;
            const remapped = mapBookingsWithResource(prevBookings, resources);
            updateStatsFromBookings(remapped);
            return remapped;
        });
    }, [resources, mapBookingsWithResource, updateStatsFromBookings]);

    useEffect(() => {
        setCustomerProfiles((prev) => {
            const map = new Map();
            [...prev, ...(bookings || []).map((b) => ({
                customerName: b.customerName,
                customerPhone: b.customerPhone,
                customerEmail: b.customerEmail,
            }))].forEach((profile) => {
                const name = String(profile?.customerName || '').trim();
                const phone = String(profile?.customerPhone || '').trim();
                const email = String(profile?.customerEmail || '').trim();
                if (!name && !phone && !email) return;
                const key = `${name.toLowerCase()}|${phone}|${email.toLowerCase()}`;
                map.set(key, { customerName: name, customerPhone: phone, customerEmail: email });
            });
            const next = Array.from(map.values()).slice(-200);
            saveCustomerProfiles(next);
            return next;
        });
    }, [bookings]);

    /**
     * Auto-fill customer info only for end-user
     */
    useEffect(() => {
        if (!modalVisible) return;
        const user = getUser();
        const userIsAdmin = user?.roles?.includes('ROLE_ADMIN');
        const userIsStaff = user?.roles?.includes('ROLE_STAFF');
        if (user && !userIsAdmin && !userIsStaff) {
            form.setFieldsValue({
                customerName: user.fullName || '',
                customerEmail: user.email || '',
                customerPhone: user.phone || '',
            });
        }
    }, [form, modalVisible]);

    /**
     * Row selection for table
     */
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
     * Submit tạo booking mới
     */
    const handleSubmit = async (values) => {
        if (submitting) return;
        setSubmitting(true);
        try {
            const allValues = form.getFieldsValue(true);
            const validated = await form.validateFields();
            const merged = { ...allValues, ...validated, ...values };

            const start = merged.startTime || form.getFieldValue('startTime') || startTime;
            const end = merged.endTime || form.getFieldValue('endTime') || endTime;
            const moduleData = extractModuleDataFromValues(merged);

            if (!start || !end) {
                message.error('Vui lòng chọn thời gian bắt đầu và kết thúc');
                setSubmitting(false);
                return;
            }

            if (selectedModuleCode === 'CINEMA_MODULE') {
                const selectedSlotKey = merged.module_showSlotKey;
                const movieTitle = String(merged.module_movieTitle || '').trim();
                const seatLabel = String(merged.module_seatLabel || '').trim();
                const ticketCount = Number(merged.module_ticketCount || 0);
                const seatCount = Number(selectedResource?.dynamicAttributes?.seatCount || 0);
                const seatTokens = seatLabel.split(',').map((item) => item.trim()).filter(Boolean);

                if (!selectedSlotKey) {
                    message.error('Vui lòng chọn xuất chiếu cho mô-đun rạp phim');
                    setSubmitting(false);
                    return;
                }
                if (!movieTitle) {
                    message.error('Vui lòng nhập tên phim cho mô-đun rạp phim');
                    setSubmitting(false);
                    return;
                }
                if (!seatLabel) {
                    message.error('Vui lòng nhập ghế ngồi cho mô-đun rạp phim');
                    setSubmitting(false);
                    return;
                }
                if (!ticketCount || ticketCount < 1) {
                    message.error('Số vé phải lớn hơn hoặc bằng 1');
                    setSubmitting(false);
                    return;
                }
                if (seatCount > 0 && ticketCount > seatCount) {
                    message.error(`Số vé vượt quá sức chứa phòng chiếu (${seatCount} ghế)`);
                    setSubmitting(false);
                    return;
                }
                if (seatTokens.length > 0 && seatTokens.length !== ticketCount) {
                    message.error('Số ghế nhập vào phải khớp với số vé');
                    setSubmitting(false);
                    return;
                }
            }

            // Kiểm tra trùng thời gian với các booking hiện có (chỉ log, không chặn vì disabledTime đã xử lý)
            console.log('[DEBUG] Kiểm tra trùng lịch:', {
                resourceBookings: resourceBookings.length,
                newStart: dayjs(start).format('YYYY-MM-DD HH:mm'),
                newEnd: dayjs(end).format('YYYY-MM-DD HH:mm')
            });

            // Build decorators list from selections
            const decoratorsList = [];
            if (decorators.vat) decoratorsList.push('VAT');
            if (decorators.serviceFee) decoratorsList.push('ServiceFee');
            if (decorators.peakHour) decoratorsList.push('PeakHour');
            if (decorators.holiday) decoratorsList.push('Holiday');

            // Add custom decorators
            customDecorators.forEach(dec => {
                if (dec.name && dec.price) {
                    decoratorsList.push(`${dec.name}:${dec.price}`);
                }
            });

            const isSelectedComboEligible = !!selectedCombo?.id
                && eligibleCombos.some(c => String(c?.id) === String(selectedCombo.id));

            const materialAdjustmentEntries = (materialPreview || [])
                .filter((item) => item?.materialId)
                .map((item) => ({
                    materialId: item.materialId,
                    quantityPerBooking: Math.max(0, Number(materialAdjustments?.[item.materialId] ?? item.quantityPerBooking ?? 0)),
                }));

            const moduleContextPayload = {
                ...(selectedModuleCode ? { moduleCode: selectedModuleCode } : {}),
                ...moduleData,
                ...(materialAdjustmentEntries.length > 0 ? { materialAdjustments: materialAdjustmentEntries } : {}),
            };

            const hasModuleContext = Object.keys(moduleContextPayload).length > 0;

            const bookingData = {
                customerName: merged.customerName,
                customerPhone: merged.customerPhone,
                customerEmail: merged.customerEmail,
                resourceId: merged.resourceId,
                startTime: dayjs(start).format('YYYY-MM-DDTHH:mm:ss'),
                endTime: dayjs(end).format('YYYY-MM-DDTHH:mm:ss'),
                pricingStrategy: selectedResource?.pricingStrategy || 'HOURLY',
                notes: merged.notes || '',
                decorators: decoratorsList,
                comboId: isSelectedComboEligible ? selectedCombo.id : null,
                moduleContext: hasModuleContext ? moduleContextPayload : null,
            };

            // Realtime availability check (backend strategy)
            const availability = await bookingAPI.checkAvailability({
                resourceId: bookingData.resourceId,
                startTime: bookingData.startTime,
                endTime: bookingData.endTime,
            });

            if (!availability?.available) {
                message.error(availability?.message || 'Khung giờ không khả dụng');
                setSubmitting(false);
                return;
            }

            // Validation guard
            if (!bookingData.customerName || !bookingData.customerPhone || !bookingData.customerEmail || !bookingData.resourceId) {
                message.error('Vui lòng điền đầy đủ thông tin khách hàng và chọn tài nguyên');
                setSubmitting(false);
                return;
            }

            console.log('Sending booking data:', bookingData);
            console.log('Decorators:', decoratorsList);
            console.log('Combo:', selectedCombo);

            await bookingAPI.create(bookingData);
            message.success('Tạo đặt lịch thành công! Email xác nhận đã được gửi.');
            mergeCustomerProfiles([bookingData]);

            // Refresh resource bookings to update conflict list
            const resourceId = bookingData.resourceId;
            if (resourceId) {
                await fetchResourceBookings(resourceId);
            }

            // Reset form và state
            setModalVisible(false);
            form.resetFields();
            setCurrentStep(0);
            setSelectedResource(null);
            setStartTime(null);
            setEndTime(null);
            setSelectedCombo(null);
            setDecorators({ vat: false, serviceFee: false, peakHour: false, holiday: false });
            setCustomDecorators([]);
            setFinalPrice(0);
            setPriceBreakdown([]);
            setResourceBookings([]); // Clear resource bookings
            setMaterialPreview([]);
            setMaterialAdjustments({});

            // Refresh data
            await fetchBookingsData(true);
        } catch (error) {
            message.error('Lỗi tạo đặt lịch: ' + (error.message || 'Lỗi chưa xác định'));
        } finally {
            setSubmitting(false);
        }
    };

    /**
     * Calculate price when dependencies change
     */
    useEffect(() => {
        calculatePrice(selectedResource, startTime, endTime, decorators, selectedCombo, customDecorators);
    }, [selectedResource, startTime, endTime, decorators, selectedCombo, customDecorators, calculatePrice]);

    useEffect(() => {
        fetchApplicableCombos(selectedResource, startTime, endTime);
    }, [selectedResource, startTime, endTime, fetchApplicableCombos]);

    useEffect(() => {
        if (selectedCombo && !eligibleCombos.some(c => String(c?.id) === String(selectedCombo.id))) {
            setSelectedCombo(null);
        }
    }, [eligibleCombos, selectedCombo]);

    const filteredBookings = useMemo(() => {
        const keyword = (filterKeyword || '').trim().toLowerCase();
        const hasDateFilter = Array.isArray(filterDateRange) && filterDateRange[0] && filterDateRange[1];
        const rangeStart = hasDateFilter ? dayjs(filterDateRange[0]).startOf('day') : null;
        const rangeEnd = hasDateFilter ? dayjs(filterDateRange[1]).endOf('day') : null;

        return (bookings || []).filter((booking) => {
            const hitKeyword = !keyword || [
                booking.id,
                booking.customerName,
                booking.customerPhone,
                booking.customerEmail,
                booking.resourceName
            ].some((field) => String(field || '').toLowerCase().includes(keyword));

            const hitDate = !hasDateFilter || (
                dayjs(booking.startTime).isBefore(rangeEnd) && dayjs(booking.endTime).isAfter(rangeStart)
            );

            return hitKeyword && hitDate;
        });
    }, [bookings, filterKeyword, filterDateRange]);

    const mergeCustomerProfiles = useCallback((incomingProfiles) => {
        const map = new Map();
        [...customerProfiles, ...(incomingProfiles || [])].forEach((profile) => {
            const name = String(profile?.customerName || '').trim();
            const phone = String(profile?.customerPhone || '').trim();
            const email = String(profile?.customerEmail || '').trim();
            if (!name && !phone && !email) return;
            const key = `${name.toLowerCase()}|${phone}|${email.toLowerCase()}`;
            map.set(key, { customerName: name, customerPhone: phone, customerEmail: email });
        });

        const next = Array.from(map.values()).slice(-200);
        setCustomerProfiles(next);
        saveCustomerProfiles(next);
    }, [customerProfiles]);

    const customerNameOptions = useMemo(() => {
        const seen = new Set();
        return customerProfiles
            .map((p) => p.customerName)
            .filter((name) => {
                const value = String(name || '').trim();
                if (!value) return false;
                const key = value.toLowerCase();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            })
            .map((name) => ({ value: name }));
    }, [customerProfiles]);

    const customerPhoneOptions = useMemo(() => {
        const seen = new Set();
        return customerProfiles
            .map((p) => p.customerPhone)
            .filter((phone) => {
                const value = String(phone || '').trim();
                if (!value) return false;
                if (seen.has(value)) return false;
                seen.add(value);
                return true;
            })
            .map((phone) => ({ value: phone }));
    }, [customerProfiles]);

    const customerEmailOptions = useMemo(() => {
        const seen = new Set();
        return customerProfiles
            .map((p) => p.customerEmail)
            .filter((email) => {
                const value = String(email || '').trim();
                if (!value) return false;
                const key = value.toLowerCase();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            })
            .map((email) => ({ value: email }));
    }, [customerProfiles]);

    const autofillProfileByField = useCallback((field, value) => {
        const target = String(value || '').trim().toLowerCase();
        if (!target) return;

        const found = customerProfiles.find((p) => {
            if (field === 'customerName') return String(p.customerName || '').trim().toLowerCase() === target;
            if (field === 'customerPhone') return String(p.customerPhone || '').trim() === String(value || '').trim();
            return String(p.customerEmail || '').trim().toLowerCase() === target;
        });

        if (!found) return;

        form.setFieldsValue({
            customerName: found.customerName || form.getFieldValue('customerName'),
            customerPhone: found.customerPhone || form.getFieldValue('customerPhone'),
            customerEmail: found.customerEmail || form.getFieldValue('customerEmail'),
        });
    }, [customerProfiles, form]);

    useEffect(() => {
        if (!selectedBooking?.id) return;
        const latest = (bookings || []).find((b) => b.id === selectedBooking.id);
        if (latest) {
            setSelectedBooking(latest);
        }
    }, [bookings, selectedBooking?.id]);

    /**
     * Show detail modal
     */
    const showDetail = useCallback((booking) => {
        // Đảm bảo booking có resourceName/resourceBasePrice
        if (!booking.resourceName || booking.resourceBasePrice === 0) {
            const resource = resources.find(r => r.id === booking.resourceId);
            booking = {
                ...booking,
                resourceName: resource?.name || 'Không xác định',
                resourceBasePrice: resource?.basePrice || 0
            };
        }
        setSelectedBooking(booking);
        setDetailVisible(true);
    }, [resources]);

    const handleExportCsv = useCallback(() => {
        const rows = filteredBookings.map((booking) => ({
            id: booking.id,
            customerName: booking.customerName,
            customerPhone: booking.customerPhone,
            customerEmail: booking.customerEmail,
            resourceName: booking.resourceName,
            startTime: dayjs(booking.startTime).format('YYYY-MM-DD HH:mm'),
            endTime: dayjs(booking.endTime).format('YYYY-MM-DD HH:mm'),
            totalPrice: Number(booking.totalPrice || 0),
            paidAmount: Number(booking.paidAmount || 0),
            remainingAmount: Number(booking.remainingAmount || 0),
            paymentStatus: booking.paymentStatus || 'UNPAID',
            status: booking.status || '',
        }));

        if (rows.length === 0) {
            message.warning('Không có dữ liệu để xuất CSV.');
            return;
        }

        const headers = Object.keys(rows[0]);
        const csv = [
            headers.join(','),
            ...rows.map((row) => headers.map((key) => {
                const value = String(row[key] ?? '');
                return `"${value.replace(/"/g, '""')}"`;
            }).join(','))
        ].join('\n');

        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `bookings-${dayjs().format('YYYYMMDD-HHmmss')}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        message.success('Đã xuất CSV danh sách đặt lịch.');
    }, [filteredBookings]);

    const handlePrintReport = useCallback(() => {
        const printWindow = window.open('', '_blank', 'width=1000,height=700');
        if (!printWindow) {
            message.error('Trình duyệt đã chặn cửa sổ in. Vui lòng cho phép popup.');
            return;
        }

        const rowsHtml = filteredBookings.map((booking, index) => `
            <tr>
                <td>${index + 1}</td>
                <td>${booking.customerName || ''}</td>
                <td>${booking.resourceName || ''}</td>
                <td>${dayjs(booking.startTime).format('DD/MM/YYYY HH:mm')}</td>
                <td>${dayjs(booking.endTime).format('DD/MM/YYYY HH:mm')}</td>
                <td>${Number(booking.totalPrice || 0).toLocaleString('vi-VN')}đ</td>
                <td>${booking.status || ''}</td>
            </tr>
        `).join('');

        printWindow.document.write(`
            <html>
            <head>
                <title>Báo cáo đặt lịch</title>
                <style>
                    body { font-family: Arial, sans-serif; padding: 24px; }
                    h1 { margin-bottom: 8px; }
                    .meta { margin-bottom: 16px; color: #555; }
                    table { width: 100%; border-collapse: collapse; }
                    th, td { border: 1px solid #d9d9d9; padding: 8px; font-size: 12px; }
                    th { background: #fafafa; }
                </style>
            </head>
            <body>
                <h1>Báo cáo đặt lịch</h1>
                <div class="meta">In lúc: ${dayjs().format('DD/MM/YYYY HH:mm:ss')}</div>
                <table>
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Khách hàng</th>
                            <th>Tài nguyên</th>
                            <th>Bắt đầu</th>
                            <th>Kết thúc</th>
                            <th>Tổng tiền</th>
                            <th>Trạng thái</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </body>
            </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
    }, [filteredBookings]);

    /**
     * Cancel single booking
     */
    const handleCancel = useCallback(async (id) => {
        try {
            await bookingAPI.cancel(id);
            message.success('Đã hủy đơn đặt lịch');
            fetchBookingsData(true);
        } catch (error) {
            message.error('Lỗi khi hủy');
        }
    }, [fetchBookingsData]);

    /**
     * Confirm single booking
     */
    const handleConfirm = useCallback(async (id) => {
        try {
            await bookingAPI.confirm(id);
            message.success('Đã xác nhận đơn đặt lịch');
            fetchBookingsData(true);
        } catch (error) {
            message.error('Lỗi khi xác nhận');
        }
    }, [fetchBookingsData]);

    const updateBookingPaymentLocally = useCallback((bookingId, patch) => {
        setBookings((prev) => prev.map((booking) => {
            if (booking.id !== bookingId) return booking;
            return { ...booking, ...patch };
        }));
    }, []);

    const stopPaymentStream = useCallback((bookingId) => {
        const source = paymentEventSourcesRef.current.get(bookingId);
        if (source) {
            source.close();
            paymentEventSourcesRef.current.delete(bookingId);
        }
    }, []);

    const handlePaymentStreamPayload = useCallback((payload) => {
        if (!payload || !payload.bookingId) return;

        setBookings((prev) => prev.map((booking) => {
            if (booking.id !== payload.bookingId) return booking;
            const nextStatus = payload.paymentStatus === 'PAID' && booking.status === 'PENDING'
                ? 'CONFIRMED'
                : booking.status;

            return {
                ...booking,
                paymentStatus: payload.paymentStatus,
                paymentMethod: payload.paymentMethod,
                paymentMode: payload.paymentMode,
                paymentAmount: payload.paymentAmount,
                paidAmount: payload.paidAmount,
                remainingAmount: payload.remainingAmount,
                paidAt: payload.paidAt,
                status: nextStatus,
            };
        }));

        if (payload.paymentStatus === 'PAID') {
            setPaymentTrackers((prev) => ({
                ...prev,
                [payload.bookingId]: {
                    ...(prev[payload.bookingId] || {}),
                    bookingId: payload.bookingId,
                    paymentStatus: payload.paymentStatus,
                    paymentMethod: payload.paymentMethod,
                    paymentAmount: payload.paymentAmount,
                    remainingAmount: payload.remainingAmount,
                    paidAt: payload.paidAt,
                    closed: false,
                }
            }));

            if (!notifiedPaidIdsRef.current.has(payload.bookingId)) {
                notifiedPaidIdsRef.current.add(payload.bookingId);
                const id = `paid-${payload.bookingId}-${Date.now()}`;
                appendPaymentNotification({
                    id,
                    bookingId: payload.bookingId,
                    title: `Đơn #${String(payload.bookingId).slice(0, 8)} đã thanh toán thành công`,
                    description: `Số tiền: ${Number(payload.paymentAmount || 0).toLocaleString('vi-VN')}đ`,
                    read: false,
                    createdAt: dayjs().toISOString(),
                });
            }

            stopPaymentStream(payload.bookingId);
        }
    }, [appendPaymentNotification, stopPaymentStream]);

    const startPaymentStream = useCallback((bookingId) => {
        if (!bookingId || paymentEventSourcesRef.current.has(bookingId)) {
            return;
        }

        const streamUrl = paymentAPI.getPaymentStreamUrl(bookingId);
        if (!streamUrl) {
            return;
        }

        const source = new EventSource(streamUrl);
        source.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                handlePaymentStreamPayload(data);
            } catch (_) {
                // ignore malformed payload
            }
        };
        source.addEventListener('payment-status', (event) => {
            try {
                const data = JSON.parse(event.data);
                handlePaymentStreamPayload(data);
            } catch (_) {
                // ignore malformed payload
            }
        });
        source.onerror = () => {
            // EventSource tự reconnect, không đóng stream tại đây.
        };

        paymentEventSourcesRef.current.set(bookingId, source);
    }, [handlePaymentStreamPayload]);

    useEffect(() => {
        const shouldStreamIds = new Set(
            (bookings || [])
                .filter((booking) => ['PENDING', 'PARTIALLY_PAID'].includes(booking.paymentStatus))
                .map((booking) => booking.id)
        );

        shouldStreamIds.forEach((bookingId) => {
            startPaymentStream(bookingId);
        });

        Array.from(paymentEventSourcesRef.current.keys()).forEach((bookingId) => {
            if (!shouldStreamIds.has(bookingId)) {
                stopPaymentStream(bookingId);
            }
        });
    }, [bookings, startPaymentStream, stopPaymentStream]);

    const openPaymentOptionModal = (booking) => {
        setPaymentTargetBooking(booking);
        setPaymentMethodSelected('VNPAY');
        setPaymentModeSelected('FULL');
        setDepositAmountSelected(null);
        setSendPaymentLinkEmail(Boolean(booking?.customerEmail));
        setReceiverEmail(booking?.customerEmail || '');
        setPaymentOptionVisible(true);
    };

    const handleConfirmPaymentOption = async () => {
        if (!paymentTargetBooking?.id || paymentSubmitting) return;

        if (paymentModeSelected === 'DEPOSIT') {
            const total = Number(paymentTargetBooking?.totalPrice || 0);
            const amount = Number(depositAmountSelected || 0);
            if (amount <= 0) {
                message.error('Vui lòng nhập số tiền cọc lớn hơn 0');
                return;
            }
            if (total > 0 && amount >= total) {
                message.error('Số tiền cọc phải nhỏ hơn tổng tiền đơn');
                return;
            }
        }

        if (paymentMethodSelected === 'VNPAY' && sendPaymentLinkEmail) {
            const email = (receiverEmail || '').trim();
            if (!email) {
                message.error('Vui lòng nhập email nhận link thanh toán');
                return;
            }
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(email)) {
                message.error('Email nhận link không hợp lệ');
                return;
            }
        }

        setPaymentSubmitting(true);
        try {
            if (paymentMethodSelected === 'VNPAY') {
                const response = await paymentAPI.createVnpay(
                    paymentTargetBooking.id,
                    '',
                    window.location.origin + '/payment-result',
                    paymentModeSelected,
                    null,
                    paymentModeSelected === 'DEPOSIT' ? depositAmountSelected : null,
                    sendPaymentLinkEmail,
                    (receiverEmail || '').trim() || null
                );

                updateBookingPaymentLocally(paymentTargetBooking.id, {
                    paymentMethod: 'VNPAY',
                    paymentStatus: response?.paymentStatus || 'PENDING',
                    paymentMode: response?.paymentMode || paymentModeSelected,
                    paymentAmount: response?.amountToPay,
                    remainingAmount: response?.remainingAmount,
                });

                setPaymentTrackers((prev) => ({
                    ...prev,
                    [paymentTargetBooking.id]: {
                        bookingId: paymentTargetBooking.id,
                        paymentStatus: response?.paymentStatus || 'PENDING',
                        paymentMethod: 'VNPAY',
                        paymentAmount: response?.amountToPay,
                        remainingAmount: response?.remainingAmount,
                        expiresAt: response?.expiresAt,
                        closed: false,
                    }
                }));
                setPaymentMonitorVisible(true);

                const sentByEmail = Boolean(sendPaymentLinkEmail && response?.paymentLinkEmailSent);

                if (sendPaymentLinkEmail) {
                    if (sentByEmail) {
                        setPaymentLinkDeliveryMap((prev) => ({
                            ...prev,
                            [paymentTargetBooking.id]: {
                                status: 'SENT',
                                email: response?.paymentLinkEmail || (receiverEmail || '').trim(),
                                message: `Đã gửi email lúc ${dayjs().format('HH:mm:ss')}`,
                                at: dayjs().toISOString(),
                            },
                        }));
                        message.success(`Đã gửi thanh toán VNPay qua email tới ${response.paymentLinkEmail}. Hạn link: ${response.expiresAt}`);
                    } else {
                        const reason = response?.paymentLinkEmailError || 'Chưa gửi được email link thanh toán. Vui lòng kiểm tra cấu hình SMTP hoặc thử lại.';
                        setPaymentLinkDeliveryMap((prev) => ({
                            ...prev,
                            [paymentTargetBooking.id]: {
                                status: 'FAILED',
                                email: (receiverEmail || '').trim(),
                                message: reason,
                                at: dayjs().toISOString(),
                            },
                        }));
                        message.error(reason);
                    }
                } else {
                    message.success('Đã tạo link thanh toán. Hệ thống sẽ mở trang thanh toán VNPay.');
                    if (response?.paymentUrl) {
                        window.open(response.paymentUrl, '_blank', 'noopener,noreferrer');
                    }
                }

                startPaymentStream(paymentTargetBooking.id);
            } else {
                const response = await paymentAPI.createQr(
                    paymentTargetBooking.id,
                    paymentModeSelected,
                    null,
                    paymentModeSelected === 'DEPOSIT' ? depositAmountSelected : null
                );

                updateBookingPaymentLocally(paymentTargetBooking.id, {
                    paymentMethod: 'QR',
                    paymentStatus: response?.paymentStatus || 'PENDING',
                    paymentMode: response?.paymentMode || paymentModeSelected,
                    paymentAmount: response?.amountToPay,
                    remainingAmount: response?.remainingAmount,
                });

                setQrPaymentData(response);
                setQrModalVisible(true);
                message.success('Đã tạo mã QR tại quầy.');
                startPaymentStream(paymentTargetBooking.id);
            }

            setPaymentOptionVisible(false);
            setPaymentTargetBooking(null);
        } catch (error) {
            message.error(error.message || 'Không thể tạo thanh toán');
        } finally {
            setPaymentSubmitting(false);
        }
    };

    const handleStepChange = async (targetStep) => {
        if (targetStep === currentStep) return;
        if (targetStep < currentStep) {
            setCurrentStep(targetStep);
            return;
        }
        try {
            for (let idx = currentStep; idx < targetStep; idx++) {
                const fields = stepFields[idx] || [];
                if (fields.length > 0) {
                    await form.validateFields(fields);
                }
            }
            setCurrentStep(targetStep);
        } catch (error) {
            message.error('Vui lòng hoàn thành thông tin bắt buộc trước khi chuyển bước');
        }
    };

    const handleConfirmQrPaid = useCallback(async () => {
        try {
            if (!qrPaymentData?.bookingId) return;
            const updated = await paymentAPI.confirmQr(qrPaymentData.bookingId, 'ADMIN_QR_CONFIRMED');
            updateBookingPaymentLocally(qrPaymentData.bookingId, {
                paymentMethod: updated?.paymentMethod || 'QR',
                paymentStatus: updated?.paymentStatus || 'PAID',
                paidAmount: updated?.paidAmount,
                remainingAmount: updated?.remainingAmount,
                paidAt: updated?.paidAt,
            });
            message.success('Đã xác nhận thanh toán QR');
            setQrModalVisible(false);
            setQrPaymentData(null);
            startPaymentStream(qrPaymentData.bookingId);
        } catch (error) {
            message.error('Xác nhận thanh toán QR thất bại: ' + error.message);
        }
    }, [qrPaymentData, startPaymentStream, updateBookingPaymentLocally]);

    /**
     * Complete booking - Hoàn thành booking (trigger trừ vật tư)
     */
    const handleComplete = useCallback(async (id) => {
        try {
            await bookingAPI.complete(id);
            message.success('Đã hoàn thành booking! Vật tư tiêu hao đã được xử lý.');
            fetchBookingsData(true);
        } catch (error) {
            message.error('Lỗi khi hoàn thành: ' + (error.message || ''));
        }
    }, [fetchBookingsData]);

    /**
     * Handle resource selection
     */
    const handleResourceChange = (resourceId) => {
        const resource = resources.find(r => r.id === resourceId);
        setSelectedResource(resource);
        setMaterialAdjustments({});
        form.setFieldsValue({ resourceId });
        const currentValues = form.getFieldsValue(true);
        const clearedModuleFields = {};
        Object.keys(currentValues || {}).forEach((key) => {
            if (key.startsWith('module_')) {
                clearedModuleFields[key] = undefined;
            }
        });
        if (Object.keys(clearedModuleFields).length > 0) {
            form.setFieldsValue(clearedModuleFields);
        }
        setSlotAnchorDate(startTime ? dayjs(startTime).startOf('day') : dayjs().startOf('day'));
        fetchResourceBookings(resourceId); // Fetch bookings của resource này
        fetchMaterialPreview(resourceId);
    };

    /**
     * Handle combo selection
     */
    const handleComboChange = (comboId) => {
        const combo = eligibleCombos.find(c => String(c?.id) === String(comboId));
        setSelectedCombo(combo);
    };
    /**
     * Handle next step in form wizard
     */
    const handleNext = async () => {
        try {
            const fields = stepFields[currentStep] || [];
            if (fields.length > 0) {
                await form.validateFields(fields);
            }
            setCurrentStep((prev) => prev + 1);
        } catch (error) {
            message.error('Vui lòng điền đầy đủ thông tin!');
        }
    };

    /**
     * Handle previous step in form wizard
     */
    const handlePrev = () => {
        setCurrentStep((prev) => Math.max(prev - 1, 0));
    };

    /**
     * Open create booking modal
     */
    const openCreateModal = () => {
        setModalVisible(true);
        setCurrentStep(0);
        form.resetFields();
        setMaterialAdjustments({});
        setSlotAnchorDate(dayjs().startOf('day'));
    };

    /**
     * Close create booking modal
     */
    const closeModal = () => {
        setModalVisible(false);
        setCurrentStep(0);
        form.resetFields();
        setSelectedResource(null);
        setStartTime(null);
        setEndTime(null);
        setSelectedCombo(null);
        setDecorators({ vat: false, serviceFee: false, peakHour: false, holiday: false });
        setCustomDecorators([]);
        setFinalPrice(0);
        setPriceBreakdown([]);
        setEligibleCombos([]);
        setResourceBookings([]);
        setMaterialPreview([]);
        setMaterialAdjustments({});
        setSlotAnchorDate(dayjs().startOf('day'));
    };

    const columns = useMemo(() => [
        {
            title: 'Mã đơn & Khách hàng',
            key: 'bookingSummary',
            width: 260,
            render: (_, record) => {
                const idStr = String(record?.id || '');
                const shortId = idStr.length > 8 ? idStr.substring(0, 8) : idStr;
                return (
                    <Space direction="vertical" size={2}>
                        <Text code>#{shortId}</Text>
                        <Text strong>{record.customerName || 'Không xác định'}</Text>
                        <Text type="secondary" style={{ fontSize: 12 }}>{record.customerPhone || '-'}</Text>
                    </Space>
                );
            },
        },
        {
            title: 'Lịch hẹn',
            key: 'schedule',
            width: 320,
            render: (_, record) => (
                <Space direction="vertical" size={2}>
                    <Text strong>{record.resourceName || 'Không xác định'}</Text>
                    <Text>{dayjs(record.startTime).format('DD/MM/YYYY HH:mm')}</Text>
                    <Text type="secondary" style={{ fontSize: 12 }}>
                        đến {dayjs(record.endTime).format('DD/MM/YYYY HH:mm')}
                    </Text>
                </Space>
            ),
        },
        {
            title: 'Thanh toán',
            key: 'paymentSummary',
            width: 250,
            render: (_, record) => {
                const paymentStatus = record.paymentStatus;
                const colorMap = {
                    PAID: 'success',
                    PARTIALLY_PAID: 'processing',
                    PENDING: 'warning',
                    FAILED: 'error',
                    UNPAID: 'default'
                };
                const textMap = {
                    PAID: 'Đã thanh toán',
                    PARTIALLY_PAID: 'Đã cọc một phần',
                    PENDING: 'Đang chờ thanh toán',
                    FAILED: 'Thanh toán thất bại',
                    UNPAID: 'Chưa thanh toán'
                };
                const status = paymentStatus || 'UNPAID';
                return (
                    <Space direction="vertical" size={2}>
                        <Tag color={colorMap[status] || 'default'}>{textMap[status] || status}</Tag>
                        <Text strong>{Number(record.totalPrice || 0).toLocaleString('vi-VN')}đ</Text>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Còn lại: {Number(record.remainingAmount || 0).toLocaleString('vi-VN')}đ
                        </Text>
                    </Space>
                );
            }
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            width: 130,
            render: (status) => {
                const colorMap = {
                    PENDING: 'warning',
                    CONFIRMED: 'success',
                    CANCELLED: 'error',
                    COMPLETED: 'default'
                };
                const textMap = {
                    PENDING: 'Chờ xử lý',
                    CONFIRMED: 'Đã xác nhận',
                    CANCELLED: 'Đã hủy',
                    COMPLETED: 'Hoàn thành'
                };
                return <Tag color={colorMap[status]}>{textMap[status]}</Tag>;
            },
        },
        {
            title: 'Hành động',
            key: 'action',
            render: (_, record) => (
                <Space size="small">
                    <Button
                        type="link"
                        icon={<EyeOutlined />}
                        onClick={() => showDetail(record)}
                    >
                        Chi tiết
                    </Button>
                </Space>
            ),
        },
    ], [showDetail]);

    /**
     * Form steps configuration
     */
    const steps = [
        {
            title: 'Thông tin KH',
            content: (
                <div>
                    <Form.Item
                        label="Tên khách hàng"
                        name="customerName"
                        rules={[{ required: true, message: 'Vui lòng nhập tên!' }]}
                    >
                        <AutoComplete
                            options={customerNameOptions}
                            onSelect={(value) => autofillProfileByField('customerName', value)}
                            onBlur={(e) => autofillProfileByField('customerName', e?.target?.value)}
                            placeholder="Nguyễn Văn A"
                        >
                            <Input prefix={<UserOutlined />} />
                        </AutoComplete>
                    </Form.Item>
                    <Form.Item
                        label="Số điện thoại"
                        name="customerPhone"
                        rules={[
                            { required: true, message: 'Vui lòng nhập SĐT!' },
                            { pattern: /^[0-9]{10}$/, message: 'SĐT phải 10 số!' }
                        ]}
                    >
                        <AutoComplete
                            options={customerPhoneOptions}
                            onSelect={(value) => autofillProfileByField('customerPhone', value)}
                            onBlur={(e) => autofillProfileByField('customerPhone', e?.target?.value)}
                            placeholder="0912345678"
                        >
                            <Input prefix={<PhoneOutlined />} />
                        </AutoComplete>
                    </Form.Item>
                    <Form.Item
                        label="Email"
                        name="customerEmail"
                        rules={[
                            { required: true, message: 'Vui lòng nhập email!' },
                            { type: 'email', message: 'Email không hợp lệ!' }
                        ]}
                    >
                        <AutoComplete
                            options={customerEmailOptions}
                            onSelect={(value) => autofillProfileByField('customerEmail', value)}
                            onBlur={(e) => autofillProfileByField('customerEmail', e?.target?.value)}
                            placeholder="example@email.com"
                        >
                            <Input prefix={<MailOutlined />} />
                        </AutoComplete>
                    </Form.Item>
                </div>
            )
        },
        {
            title: 'Chọn tài nguyên',
            content: (
                <div>
                    <Form.Item
                        label="Tài nguyên"
                        name="resourceId"
                        rules={[{ required: true, message: 'Vui lòng chọn tài nguyên!' }]}
                    >
                        <Select
                            placeholder="Chọn tài nguyên"
                            onChange={handleResourceChange}
                            showSearch
                            filterOption={(input, option) => {
                                const keyword = String(input || '').trim().toLowerCase();
                                if (!keyword) return true;
                                return String(option?.searchText || '').includes(keyword);
                            }}
                        >
                            {resources.map(r => (
                                <Option
                                    key={r.id}
                                    value={r.id}
                                    searchText={`${r.name || ''} ${r.type || ''}`.toLowerCase()}
                                >
                                    <Space>
                                        {r.imageUrl ? (
                                            <Image
                                                src={toAbsoluteAssetUrl(r.imageUrl)}
                                                alt={r.name}
                                                width={24}
                                                height={24}
                                                style={{ objectFit: 'cover', borderRadius: 4 }}
                                                preview={{ src: toAbsoluteAssetUrl(r.imageUrl) }}
                                            />
                                        ) : (
                                            <PictureOutlined />
                                        )}
                                        <span>
                                            {r.name} - {r.basePrice?.toLocaleString('vi-VN')}đ/{getPricingUnitLabel(r)}
                                        </span>
                                    </Space>
                                </Option>
                            ))}
                        </Select>
                    </Form.Item>
                    <Form.Item
                        label="Thời gian bắt đầu"
                        name="startTime"
                        rules={[
                            { required: true, message: 'Vui lòng chọn thời gian!' },
                            {
                                validator: (_, value) => {
                                    const end = form.getFieldValue('endTime');
                                    if (!value || !end) return Promise.resolve();
                                    if (!dayjs(end).isAfter(dayjs(value))) {
                                        return Promise.reject(new Error('Thời gian kết thúc phải sau thời gian bắt đầu'));
                                    }
                                    if (hasTimeConflict(value, end)) {
                                        return Promise.reject(new Error('Khung giờ bị trùng với lịch đã có, vui lòng chọn thời gian khác'));
                                    }
                                    return Promise.resolve();
                                }
                            }
                        ]}
                    >
                        <DatePicker
                            showTime
                            format="DD/MM/YYYY HH:mm"
                            placeholder="Chọn thời gian bắt đầu"
                            style={{ width: '100%' }}
                            onChange={(value) => setStartTime(value)}
                            disabled={selectedModuleCode === 'CINEMA_MODULE' && effectiveSuggestedSlots.length > 0}
                            disabledDate={(current) => {
                                // Không cho chọn ngày quá khứ (trước hôm nay)
                                if (!current) return false;
                                if (current < dayjs().startOf('day')) return true;
                                return isDayFullyLockedForStart(current);
                            }}
                            disabledTime={(current) => {
                                const selectedDate = current ? dayjs(current) : dayjs();
                                const lockMap = buildStartPickerLockMap(selectedDate);
                                return {
                                    disabledHours: () => lockMap.disabledHours,
                                    disabledMinutes: (hour) => lockMap.disabledMinutes[hour] || []
                                };
                            }}
                            showNow={true}
                        />
                    </Form.Item>
                    <Form.Item
                        label="Thời gian kết thúc"
                        name="endTime"
                        dependencies={['startTime']}
                        rules={[
                            { required: true, message: 'Vui lòng chọn thời gian!' },
                            {
                                validator: (_, value) => {
                                    const start = form.getFieldValue('startTime');
                                    if (!start || !value) return Promise.resolve();
                                    if (!dayjs(value).isAfter(dayjs(start))) {
                                        return Promise.reject(new Error('Thời gian kết thúc phải sau thời gian bắt đầu'));
                                    }
                                    if (hasTimeConflict(start, value)) {
                                        return Promise.reject(new Error('Khung giờ bị trùng với lịch đã có, vui lòng chọn thời gian khác'));
                                    }
                                    return Promise.resolve();
                                }
                            }
                        ]}
                    >
                        <DatePicker
                            showTime
                            format="DD/MM/YYYY HH:mm"
                            placeholder="Chọn thời gian kết thúc"
                            style={{ width: '100%' }}
                            onChange={(value) => setEndTime(value)}
                            disabled={selectedModuleCode === 'CINEMA_MODULE' && effectiveSuggestedSlots.length > 0}
                            disabledDate={(current) => {
                                // Không cho chọn trước startTime
                                if (!current) return false;
                                if (!startTime) {
                                    if (current < dayjs().startOf('day')) return true;
                                    return isDayFullyLockedForEnd(current);
                                }
                                if (current < dayjs(startTime).startOf('day')) return true;
                                return isDayFullyLockedForEnd(current);
                            }}
                            disabledTime={(current) => {
                                const selectedDate = current ? dayjs(current) : dayjs();
                                const lockMap = buildEndPickerLockMap(selectedDate);
                                return {
                                    disabledHours: () => lockMap.disabledHours,
                                    disabledMinutes: (hour) => lockMap.disabledMinutes[hour] || []
                                };
                            }}
                        />
                    </Form.Item>
                    {duration.minutes > 0 && (
                        <Alert
                            message={`Thời lượng: ${duration.minutes} phút (~${duration.hours.toFixed(2)} giờ / ${duration.days.toFixed(2)} ngày)`}
                            type="info"
                            showIcon
                            style={{ marginBottom: 16 }}
                        />
                    )}
                    {effectiveSuggestedSlots.length > 0 && (
                        <Card size="small" title="Khung giờ gợi ý" style={{ marginBottom: 16 }}>
                            <Space direction="vertical" style={{ width: '100%' }} size={10}>
                                <DatePicker
                                    style={{ width: 220 }}
                                    value={slotAnchorDate}
                                    format="DD/MM/YYYY"
                                    onChange={(value) => setSlotAnchorDate(value || dayjs().startOf('day'))}
                                    disabledDate={(current) => current && current < dayjs().startOf('day')}
                                />
                                <Space wrap>
                                    {effectiveSuggestedSlots.map((slot) => (
                                        <Button key={slot.key} size="small" onClick={() => applySuggestedSlot(slot)}>
                                            {slot.label}
                                        </Button>
                                    ))}
                                </Space>
                                <Text type="secondary">
                                    {suggestedTimeSlots.length > 0
                                        ? 'Khung giờ do quản trị viên cấu hình cho tài nguyên này.'
                                        : 'Khung giờ gợi ý tự động dựa trên lịch sử đặt lịch phổ biến của tài nguyên.'}
                                </Text>
                                {selectedModuleCode === 'CINEMA_MODULE' && (
                                    <Text type="warning">
                                        Mô-đun rạp phim: vui lòng chọn suất chiếu từ danh sách trên, không nhập tay khung giờ.
                                    </Text>
                                )}
                            </Space>
                        </Card>
                    )}
                    {renderModuleSpecificFields()}
                </div>
            )
        },
        {
            title: 'Combo & Phụ phí',
            content: (
                <div>
                    <Card title="Vật tư dự kiến" style={{ marginBottom: 16 }}>
                        <Space style={{ marginBottom: 12 }} wrap>
                            <Button
                                size="small"
                                icon={<MinusCircleOutlined />}
                                onClick={() => {
                                    const zeroed = {};
                                    (materialPreview || []).forEach((item) => {
                                        if (item?.materialId) {
                                            zeroed[item.materialId] = 0;
                                        }
                                    });
                                    setMaterialAdjustments(zeroed);
                                }}
                            >
                                Bỏ hết vật tư
                            </Button>
                            <Button
                                size="small"
                                onClick={() => {
                                    const defaults = {};
                                    (materialPreview || []).forEach((item) => {
                                        if (item?.materialId) {
                                            defaults[item.materialId] = Number(item.quantityPerBooking || 0);
                                        }
                                    });
                                    setMaterialAdjustments(defaults);
                                }}
                            >
                                Khôi phục định mức
                            </Button>
                            <Text type="secondary">Bạn có thể chỉnh số lượng về 0 để bỏ vật tư khỏi booking hiện tại.</Text>
                        </Space>
                        <Table
                            size="small"
                            rowKey={(record) => record.materialId || `${record.name}-${record.unit}`}
                            loading={materialPreviewLoading}
                            pagination={false}
                            dataSource={materialPreview}
                            locale={{ emptyText: 'Không có vật tư cấu hình cho loại tài nguyên này' }}
                            columns={[
                                {
                                    title: 'Vật tư',
                                    dataIndex: 'name',
                                    key: 'name',
                                    render: (value, record) => (
                                        <Space direction="vertical" size={0}>
                                            <Text strong>{value}</Text>
                                            <Text type="secondary">{record.deductionMode === 'CONFIRM_REQUIRED' ? 'Chờ xác nhận sử dụng' : 'Tự động trừ khi hoàn thành'}</Text>
                                        </Space>
                                    )
                                },
                                {
                                    title: 'Định mức',
                                    key: 'quota',
                                    render: (_, record) => {
                                        const value = Number(materialAdjustments?.[record.materialId] ?? record.quantityPerBooking ?? 0);
                                        return (
                                            <InputNumber
                                                min={0}
                                                max={9999}
                                                value={value}
                                                onChange={(next) => {
                                                    const safeQty = Math.max(0, Number(next || 0));
                                                    setMaterialAdjustments((prev) => ({
                                                        ...prev,
                                                        [record.materialId]: safeQty,
                                                    }));
                                                }}
                                                addonAfter={record.unit || ''}
                                            />
                                        );
                                    }
                                },
                                {
                                    title: 'Tồn kho',
                                    key: 'stock',
                                    render: (_, record) => {
                                        const selectedQty = Number(materialAdjustments?.[record.materialId] ?? record.quantityPerBooking ?? 0);
                                        const enough = Number(record.stockQuantity || 0) >= Math.max(0, selectedQty);
                                        return (
                                        <Tag color={enough ? 'green' : 'red'}>
                                            {record.stockQuantity || 0} {record.unit || ''}
                                        </Tag>
                                    );
                                    }
                                },
                                {
                                    title: 'Ước tính',
                                    key: 'estimatedCost',
                                    align: 'right',
                                    render: (_, record) => {
                                        const defaultQty = Number(record.quantityPerBooking || 0);
                                        const selectedQty = Number(materialAdjustments?.[record.materialId] ?? defaultQty);
                                        const safeDefaultQty = defaultQty > 0 ? defaultQty : 1;
                                        const unitCost = Number(record.estimatedCost || 0) / safeDefaultQty;
                                        const estimated = Math.max(0, selectedQty) * (Number.isNaN(unitCost) ? 0 : unitCost);
                                        return `${Number(estimated || 0).toLocaleString('vi-VN')}đ`;
                                    }
                                },
                                {
                                    title: 'Thao tác',
                                    key: 'actions',
                                    render: (_, record) => {
                                        const defaultQty = Number(record.quantityPerBooking || 0);
                                        const selectedQty = Number(materialAdjustments?.[record.materialId] ?? defaultQty);
                                        const isRemoved = selectedQty <= 0;
                                        return isRemoved ? (
                                            <Button
                                                size="small"
                                                type="link"
                                                onClick={() => setMaterialAdjustments((prev) => ({
                                                    ...prev,
                                                    [record.materialId]: Math.max(1, defaultQty || 1),
                                                }))}
                                            >
                                                Khôi phục
                                            </Button>
                                        ) : (
                                            <Button
                                                size="small"
                                                type="link"
                                                danger
                                                onClick={() => setMaterialAdjustments((prev) => ({
                                                    ...prev,
                                                    [record.materialId]: 0,
                                                }))}
                                            >
                                                Bỏ dùng
                                            </Button>
                                        );
                                    }
                                }
                            ]}
                        />
                        {materialPreview.length > 0 && (
                            <Alert
                                style={{ marginTop: 12 }}
                                type="info"
                                showIcon
                                message={`Chi phí vật tư dự kiến: ${materialEstimatedCost.toLocaleString('vi-VN')}đ`}
                                description="Chi phí này là tham chiếu vận hành, chưa cộng vào tổng giá booking mặc định."
                            />
                        )}
                    </Card>

                    {/* Hiển thị chi tiết giá dạng table */}
                    {finalPrice > 0 && (
                        <Card title="Chi tiết giá" style={{ marginBottom: 16 }}>
                            {priceBreakdown.map((item, idx) => (
                                <Row key={idx} style={{ marginBottom: 8 }}>
                                    <Col span={12}>
                                        <Text>{item.name}</Text>
                                    </Col>
                                    <Col span={12} style={{ textAlign: 'right' }}>
                                        <Text strong>{item.amount >= 0 ? '+' : ''}{item.amount?.toLocaleString('vi-VN')}đ</Text>
                                    </Col>
                                    {item.formula && (
                                        <Col span={24} style={{ fontSize: '12px', color: '#888' }}>
                                            {item.formula}
                                        </Col>
                                    )}
                                </Row>
                            ))}
                            <Divider />
                            <Row>
                                <Col span={12}>
                                    <Text strong style={{ fontSize: 16 }}>Tổng cộng:</Text>
                                </Col>
                                <Col span={12} style={{ textAlign: 'right' }}>
                                    <Text strong style={{ fontSize: 18, color: '#52c41a' }}>
                                        {finalPrice?.toLocaleString('vi-VN')}đ
                                    </Text>
                                </Col>
                            </Row>
                        </Card>
                    )}

                    <Form.Item label="Gói Combo">
                        <Select
                            placeholder="Chọn combo (tùy chọn)"
                            onChange={handleComboChange}
                            allowClear
                            value={selectedCombo?.id}
                            notFoundContent="Không có combo phù hợp cho dịch vụ/giá trị hiện tại"
                        >
                            {eligibleCombos.map(c => (
                                <Option key={c.id} value={c.id}>
                                    {c.name} - giảm {c.discountPercent || 0}%
                                    {Number(c.minBookingAmount || 0) > 0 ? ` | từ ${Number(c.minBookingAmount).toLocaleString('vi-VN')}đ` : ''}
                                    {Number(c.maxDiscountAmount || 0) > 0 ? ` (max ${Number(c.maxDiscountAmount).toLocaleString('vi-VN')}đ)` : ''}
                                </Option>
                            ))
                            }
                        </Select>
                    </Form.Item>
                    <Form.Item label="Phụ phí bổ sung">
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <Checkbox
                                checked={decorators.vat}
                                onChange={(e) => setDecorators({ ...decorators, vat: e.target.checked })}
                            >
                                VAT 10%
                            </Checkbox>
                            <Checkbox
                                checked={decorators.serviceFee}
                                onChange={(e) => setDecorators({ ...decorators, serviceFee: e.target.checked })}
                            >
                                Phí dịch vụ 5%
                            </Checkbox>
                            <Checkbox
                                checked={decorators.peakHour}
                                onChange={(e) => setDecorators({ ...decorators, peakHour: e.target.checked })}
                            >
                                Giờ cao điểm +20%
                            </Checkbox>
                            <Checkbox
                                checked={decorators.holiday}
                                onChange={(e) => setDecorators({ ...decorators, holiday: e.target.checked })}
                            >
                                Ngày lễ +30%
                            </Checkbox>
                        </div>
                    </Form.Item>
                    <Divider>Phụ phí tùy chỉnh</Divider>
                    <Form.Item>
                        {customDecorators.map((dec, index) => (
                            <Row key={index} gutter={8} style={{ marginBottom: 8 }}>
                                <Col span={10}>
                                    <Input
                                        placeholder="Tên phụ phí"
                                        value={dec.name}
                                        onChange={(e) => {
                                            const newDecs = [...customDecorators];
                                            newDecs[index].name = e.target.value;
                                            setCustomDecorators(newDecs);
                                        }}
                                    />
                                </Col>
                                <Col span={10}>
                                    <Input
                                        placeholder="VD: 50.000 hoặc +10% hoặc -5%"
                                        value={dec.price}
                                        onChange={(e) => {
                                            const newDecs = [...customDecorators];
                                            const input = e.target.value;
                                            if (input.includes('%')) {
                                                newDecs[index].price = input;
                                            } else {
                                                const negative = input.trim().startsWith('-');
                                                const normalized = input.replace(/[.,\s]/g, '').replace(/[^0-9]/g, '');
                                                if (!normalized) {
                                                    newDecs[index].price = input;
                                                } else {
                                                    const formatted = Number(normalized).toLocaleString('vi-VN');
                                                    newDecs[index].price = `${negative ? '-' : ''}${formatted}`;
                                                }
                                            }
                                            setCustomDecorators(newDecs);
                                        }}
                                        style={{ width: '100%' }}
                                    />
                                </Col>
                                <Col span={4}>
                                    <Button
                                        type="text"
                                        danger
                                        icon={<MinusCircleOutlined />}
                                        onClick={() => {
                                            const newDecs = customDecorators.filter((_, i) => i !== index);
                                            setCustomDecorators(newDecs);
                                        }}
                                    />
                                </Col>
                            </Row>
                        ))}
                        <Button
                            type="dashed"
                            onClick={() => setCustomDecorators([...customDecorators, { name: '', price: '' }])}
                            icon={<PlusOutlined />}
                            style={{ width: '100%' }}
                        >
                            Thêm phụ phí
                        </Button>
                    </Form.Item>
                    <Form.Item label="Ghi chú" name="notes">
                        <Input.TextArea rows={3} placeholder="Ghi chú thêm..." />
                    </Form.Item>
                </div>
            )
        },
        {
            title: 'Xác nhận',
            content: (
                <div>
                    <Card title="Chi tiết đơn đặt lịch" style={{ marginBottom: 16 }}>
                        <Descriptions column={1} bordered size="small">
                            <Descriptions.Item label="Khách hàng">
                                {form.getFieldValue('customerName')}
                            </Descriptions.Item>
                            <Descriptions.Item label="SĐT">
                                {form.getFieldValue('customerPhone')}
                            </Descriptions.Item>
                            <Descriptions.Item label="Email">
                                {form.getFieldValue('customerEmail')}
                            </Descriptions.Item>
                            <Descriptions.Item label="Tài nguyên">
                                {selectedResource?.name}
                            </Descriptions.Item>
                            <Descriptions.Item label="Thời gian">
                                {startTime && endTime && (
                                    <>
                                        {dayjs(startTime).format('DD/MM/YYYY HH:mm')}
                                        {' → '}
                                        {dayjs(endTime).format('DD/MM/YYYY HH:mm')}
                                    </>
                                )}
                            </Descriptions.Item>
                            <Descriptions.Item label="Thời lượng">
                                {duration.minutes} phút (~{duration.hours.toFixed(2)} giờ)
                            </Descriptions.Item>
                        </Descriptions>
                    </Card>
                    <Card title="Chi tiết giá" style={{ marginBottom: 16 }}>
                        {priceBreakdown.map((item, idx) => (
                            <Row key={idx} style={{ marginBottom: 8 }}>
                                <Col span={12}>
                                    <Text>{item.name}</Text>
                                </Col>
                                <Col span={12} style={{ textAlign: 'right' }}>
                                    <Text strong>{item.amount >= 0 ? '+' : ''}{item.amount?.toLocaleString('vi-VN')}đ</Text>
                                </Col>
                                <Col span={24} style={{ fontSize: '12px', color: '#888' }}>
                                    {item.formula}
                                </Col>
                            </Row>
                        ))}
                        <Divider />
                        <Row>
                            <Col span={12}>
                                <Text strong style={{ fontSize: 16 }}>Tổng cộng:</Text>
                            </Col>
                            <Col span={12} style={{ textAlign: 'right' }}>
                                <Text strong style={{ fontSize: 18, color: '#52c41a' }}>
                                    {finalPrice?.toLocaleString('vi-VN')}đ
                                </Text>
                            </Col>
                        </Row>
                    </Card>
                </div>
            )
        }
    ];

    return (
        <div className="booking-management">
            {/* Quản lý đặt lịch */}
            <Title level={2}>
                <CalendarOutlined /> Quản lý đặt lịch
            </Title>

            {/* Statistics */}
            <Row gutter={16} style={{ marginBottom: 20 }}>
                <Col span={6}>
                    <Card>
                        <Statistic
                            title="Tổng đơn"
                            value={stats.total}
                            prefix={<ShoppingCartOutlined />}
                        />
                    </Card>
                </Col>
                <Col span={6}>
                    <Card>
                        <Statistic
                            title="Đã xác nhận"
                            value={stats.confirmed}
                            valueStyle={{ color: '#3f8600' }}
                            prefix={<CheckCircleOutlined />}
                        />
                    </Card>
                </Col>
                <Col span={6}>
                    <Card>
                        <Statistic
                            title="Chờ xử lý"
                            value={stats.pending}
                            valueStyle={{ color: '#faad14' }}
                            prefix={<ClockCircleOutlined />}
                        />
                    </Card>
                </Col>
                <Col span={6}>
                    <Card>
                        <Statistic
                            title="Đã hủy"
                            value={stats.cancelled}
                            valueStyle={{ color: '#cf1322' }}
                            prefix={<CloseCircleOutlined />}
                        />
                    </Card>
                </Col>
            </Row>

            <Card size="small" style={{ marginBottom: 12 }}>
                <Space wrap>
                    <RangePicker
                        format="DD/MM/YYYY"
                        value={filterDateRange}
                        onChange={(value) => setFilterDateRange(value)}
                        placeholder={['Từ ngày', 'Đến ngày']}
                    />
                    <Input
                        allowClear
                        style={{ width: 320 }}
                        prefix={<SearchOutlined />}
                        placeholder="Tìm theo mã đơn, khách hàng, SĐT, email, tài nguyên"
                        value={filterKeyword}
                        onChange={(e) => setFilterKeyword(e.target.value)}
                    />
                    <Button onClick={() => {
                        setFilterDateRange(null);
                        setFilterKeyword('');
                    }}>
                        Xóa bộ lọc
                    </Button>
                    <Text type="secondary">Kết quả: {filteredBookings.length} / {bookings.length}</Text>
                </Space>
            </Card>

            {/* Actions */}
            <Space style={{ marginBottom: 16 }}>
                <Button
                    type="primary"
                    icon={<PlusOutlined />}
                    onClick={openCreateModal}
                >
                    Tạo đặt lịch mới
                </Button>
                <Button icon={<ReloadOutlined />} onClick={fetchData}>
                    Làm mới
                </Button>
                <Button icon={<DownloadOutlined />} onClick={handleExportCsv}>
                    Xuất CSV
                </Button>
                <Button icon={<PrinterOutlined />} onClick={handlePrintReport}>
                    In báo cáo
                </Button>
                <Button icon={<BellOutlined />} onClick={() => setPaymentMonitorVisible((v) => !v)}>
                    Theo dõi thanh toán
                    <Badge
                        count={unreadPaymentNotificationCount}
                        size="small"
                        offset={[6, -2]}
                        style={{ marginInlineStart: 4 }}
                    />
                </Button>
                <Button
                    danger
                    icon={<DeleteOutlined />}
                    disabled={selectedRowKeys.length === 0}
                    onClick={async () => {
                        Modal.confirm({
                            title: 'Xác nhận xóa',
                            content: `Bạn có chắc muốn xóa ${selectedRowKeys.length} đặt lịch đã chọn?`,
                            okText: 'Xóa',
                            okType: 'danger',
                            cancelText: 'Hủy',
                            onOk: async () => {
                                try {
                                    await Promise.all(selectedRowKeys.map(id => bookingAPI.delete(id)));
                                    message.success(`Đã xóa ${selectedRowKeys.length} đặt lịch`);
                                    setSelectedRowKeys([]);
                                    fetchBookingsData(false);
                                } catch (error) {
                                    message.error('Lỗi khi xóa: ' + error.message);
                                }
                            }
                        });
                    }}
                >
                    Xóa đã chọn ({selectedRowKeys.length})
                </Button>
            </Space>

            {paymentMonitorVisible && (
                <Card
                    size="small"
                    style={{ marginBottom: 12, border: '1px solid #d6e4ff', background: '#f8fbff' }}
                    title={<Space><BellOutlined /> Trung tâm theo dõi thanh toán</Space>}
                    extra={<Button size="small" onClick={() => setPaymentMonitorVisible(false)}>Ẩn</Button>}
                >
                    <Space direction="vertical" style={{ width: '100%' }} size={8}>
                        {Object.values(paymentTrackers)
                            .filter((item) => !item.closed)
                            .slice(0, 6)
                            .map((item) => {
                                const secLeft = item.expiresAt ? Math.max(0, dayjs(item.expiresAt).diff(dayjs(nowTick), 'second')) : null;
                                const mm = secLeft != null ? String(Math.floor(secLeft / 60)).padStart(2, '0') : null;
                                const ss = secLeft != null ? String(secLeft % 60).padStart(2, '0') : null;
                                return (
                                    <Alert
                                        key={item.bookingId}
                                        showIcon
                                        type={item.paymentStatus === 'PAID' ? 'success' : 'info'}
                                        message={
                                            item.paymentStatus === 'PAID'
                                                ? `Đơn #${String(item.bookingId).slice(0, 8)}: Thanh toán thành công`
                                                : `Đơn #${String(item.bookingId).slice(0, 8)}: Đang chờ thanh toán`
                                        }
                                        description={
                                            <Space direction="vertical" size={2}>
                                                <Text>Số tiền: {Number(item.paymentAmount || 0).toLocaleString('vi-VN')}đ</Text>
                                                <Text type="secondary">Còn lại: {Number(item.remainingAmount || 0).toLocaleString('vi-VN')}đ</Text>
                                                {secLeft != null && item.paymentStatus !== 'PAID' && (
                                                    <Text type={secLeft <= 60 ? 'danger' : 'secondary'}>
                                                        Thời gian còn lại: {mm}:{ss}
                                                    </Text>
                                                )}
                                            </Space>
                                        }
                                        action={
                                            <Button
                                                size="small"
                                                onClick={() => setPaymentTrackers((prev) => ({
                                                    ...prev,
                                                    [item.bookingId]: { ...prev[item.bookingId], closed: true }
                                                }))}
                                            >
                                                Đóng
                                            </Button>
                                        }
                                    />
                                );
                            })}

                        {paymentNotifications.length > 0 && (
                            <Card size="small" title="Thông báo thanh toán" style={{ marginTop: 4 }}>
                                <Space direction="vertical" style={{ width: '100%' }} size={6}>
                                    {paymentNotifications.slice(0, 8).map((n) => (
                                        <Alert
                                            key={n.id}
                                            type={n.read ? 'info' : 'success'}
                                            showIcon
                                            message={n.title}
                                            description={
                                                <Space direction="vertical" size={0}>
                                                    <Text type="secondary" style={{ fontSize: 12 }}>{n.description}</Text>
                                                    <Text type="secondary" style={{ fontSize: 11 }}>{dayjs(n.createdAt).format('HH:mm:ss DD/MM')}</Text>
                                                </Space>
                                            }
                                            action={
                                                <Button
                                                    size="small"
                                                    onClick={() => {
                                                        markPaymentNotificationRead(n.id);
                                                        const booking = bookings.find((b) => b.id === n.bookingId);
                                                        if (booking) {
                                                            showDetail(booking);
                                                        }
                                                    }}
                                                >
                                                    Xem
                                                </Button>
                                            }
                                        />
                                    ))}
                                </Space>
                            </Card>
                        )}
                    </Space>
                </Card>
            )}

            {/* Table */}
            <Table
                className="booking-table-compact"
                rowSelection={rowSelection}
                columns={columns}
                dataSource={filteredBookings}
                rowKey="id"
                loading={loading}
                pagination={{ pageSize: 10 }}
            />

            {/* Create booking modal */}
            <Modal
                title="Tạo đặt lịch mới"
                open={modalVisible}
                onCancel={closeModal}
                footer={null}
                width="min(960px, 95vw)"
                destroyOnHidden
            >
                <Steps current={currentStep} style={{ marginBottom: 24 }} onChange={handleStepChange}>
                    {steps.map((item) => (
                        <Steps.Step key={item.title} title={item.title} />
                    ))}
                </Steps>
                <Form
                    form={form}
                    layout="vertical"
                    preserve
                    onValuesChange={(changedValues) => {
                        if (Object.prototype.hasOwnProperty.call(changedValues, 'startTime')) {
                            setStartTime(changedValues.startTime || null);
                        }
                        if (Object.prototype.hasOwnProperty.call(changedValues, 'endTime')) {
                            setEndTime(changedValues.endTime || null);
                        }
                        if (Object.prototype.hasOwnProperty.call(changedValues, 'resourceId')) {
                            const resource = resources.find(r => r.id === changedValues.resourceId);
                            setSelectedResource(resource || null);
                        }
                    }}
                >
                    {steps[currentStep].content}
                    <div style={{ marginTop: 24, textAlign: 'right' }}>
                        {currentStep > 0 && (
                            <Button style={{ marginRight: 8 }} onClick={handlePrev}>
                                Quay lại
                            </Button>
                        )}
                        {currentStep < steps.length - 1 && (
                            <Button type="primary" onClick={handleNext}>
                                Tiếp theo
                            </Button>
                        )}
                        {currentStep === steps.length - 1 && (
                            <Button type="primary" onClick={() => handleSubmit()} loading={submitting}>
                                Xác nhận đặt lịch
                            </Button>
                        )}
                    </div>
                </Form>
            </Modal>

            {/* Detail modal */}
            <Modal
                title={<span><QrcodeOutlined /> Thanh toán QR (Admin)</span>}
                open={qrModalVisible}
                onCancel={() => {
                    setQrModalVisible(false);
                    setQrPaymentData(null);
                }}
                footer={[
                    <Button key="cancel" onClick={() => {
                        setQrModalVisible(false);
                        setQrPaymentData(null);
                    }}>
                        Đóng
                    </Button>,
                    <Button key="confirm" type="primary" onClick={handleConfirmQrPaid}>
                        Đã nhận tiền, xác nhận PAID
                    </Button>
                ]}
                width="min(560px, 95vw)"
            >
                {qrPaymentData && (
                    <div style={{ textAlign: 'center' }}>
                        <p><strong>Booking:</strong> {qrPaymentData.bookingId}</p>
                        <p><strong>Hình thức:</strong> {qrPaymentData.paymentModeLabel || qrPaymentData.paymentMode}</p>
                        <p><strong>Cần thanh toán:</strong> {qrPaymentData.amountToPay?.toLocaleString('vi-VN')}đ</p>
                        <p><strong>Còn lại sau đợt này:</strong> {qrPaymentData.remainingAmount?.toLocaleString('vi-VN')}đ</p>
                        <p><strong>Nội dung CK:</strong> {qrPaymentData.content}</p>
                        <img
                            src={qrPaymentData.qrImageUrl}
                            alt="QR Payment"
                            style={{ maxWidth: '100%', border: '1px solid #f0f0f0', borderRadius: 8 }}
                        />
                    </div>
                )}
            </Modal>

            <Modal
                title={<span><CreditCardOutlined /> Tạo thanh toán</span>}
                open={paymentOptionVisible}
                onCancel={() => {
                    setPaymentOptionVisible(false);
                    setPaymentTargetBooking(null);
                }}
                onOk={handleConfirmPaymentOption}
                okButtonProps={{ loading: paymentSubmitting }}
                okText={paymentMethodSelected === 'VNPAY' ? 'Gửi thanh toán' : 'Tạo mã QR tại quầy'}
                cancelText="Hủy"
            >
                <Space direction="vertical" style={{ width: '100%' }} size="middle">
                    <Alert
                        type="info"
                        showIcon
                        message={`Đơn #${paymentTargetBooking?.id || ''}`}
                        description={`Tổng tiền: ${Number(paymentTargetBooking?.totalPrice || 0).toLocaleString('vi-VN')}đ`}
                    />

                    <div>
                        <Text strong>Phương thức thanh toán</Text>
                        <Radio.Group
                            style={{ display: 'flex', marginTop: 8, gap: 16 }}
                            value={paymentMethodSelected}
                            onChange={(e) => setPaymentMethodSelected(e.target.value)}
                        >
                            <Radio value="VNPAY">Link thanh toán VNPay</Radio>
                            <Radio value="QR" disabled={!isAdmin}>QR tại quầy</Radio>
                        </Radio.Group>
                    </div>

                    <div>
                        <Text strong>Chế độ thanh toán</Text>
                        <Radio.Group
                            style={{ display: 'flex', marginTop: 8, gap: 16 }}
                            value={paymentModeSelected}
                            onChange={(e) => setPaymentModeSelected(e.target.value)}
                        >
                            <Radio value="FULL">Thanh toán toàn phần</Radio>
                            <Radio value="DEPOSIT">Thanh toán đặt cọc</Radio>
                        </Radio.Group>
                    </div>

                    {paymentModeSelected === 'DEPOSIT' && (
                        <div>
                            <Text strong>Số tiền đặt cọc (VND)</Text>
                            <div style={{ marginTop: 8 }}>
                                <InputNumber
                                    min={1000}
                                    value={depositAmountSelected}
                                    onChange={(value) => setDepositAmountSelected(Number(value || 0))}
                                    formatter={formatVndInput}
                                    parser={parseVndInput}
                                    addonAfter="đ"
                                    style={{ width: '100%' }}
                                />
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                    Ví dụ: 1.500.000đ
                                </Text>
                            </div>
                        </div>
                    )}

                    {paymentMethodSelected === 'VNPAY' && (
                        <Card size="small" style={{ background: '#fafcff' }}>
                            <Space direction="vertical" style={{ width: '100%' }} size={8}>
                                <Checkbox
                                    checked={sendPaymentLinkEmail}
                                    onChange={(e) => setSendPaymentLinkEmail(e.target.checked)}
                                >
                                    Gửi link thanh toán qua email cho khách
                                </Checkbox>
                                {sendPaymentLinkEmail && (
                                    <Input
                                        prefix={<MailOutlined />}
                                        placeholder="Email nhận link thanh toán"
                                        value={receiverEmail}
                                        onChange={(e) => setReceiverEmail(e.target.value)}
                                    />
                                )}
                                <Text type="secondary" style={{ fontSize: 12 }}>
                                    Link VNPay mặc định có hiệu lực 15 phút. Khách mở link để tự nhập thông tin thẻ.
                                </Text>
                                {paymentTargetBooking?.id && paymentLinkDeliveryMap[paymentTargetBooking.id] && (
                                    <Alert
                                        showIcon
                                        type={paymentLinkDeliveryMap[paymentTargetBooking.id].status === 'SENT' ? 'success' : 'error'}
                                        message={paymentLinkDeliveryMap[paymentTargetBooking.id].status === 'SENT'
                                            ? 'Trạng thái gửi mail: ĐÃ GỬI'
                                            : 'Trạng thái gửi mail: THẤT BẠI'}
                                        description={
                                            <Space direction="vertical" size={2}>
                                                <Text>{paymentLinkDeliveryMap[paymentTargetBooking.id].message}</Text>
                                                {paymentLinkDeliveryMap[paymentTargetBooking.id].email && (
                                                    <Text type="secondary">Email: {paymentLinkDeliveryMap[paymentTargetBooking.id].email}</Text>
                                                )}
                                            </Space>
                                        }
                                    />
                                )}
                            </Space>
                        </Card>
                    )}

                    {paymentMethodSelected === 'QR' && (
                        <Alert
                            type="info"
                            showIcon
                            message="QR tại quầy"
                            description="Hệ thống sẽ tạo mã QR để khách quét và thanh toán trực tiếp tại quầy."
                        />
                    )}
                </Space>
            </Modal>

            {/* Detail modal */}
            <Modal
                title={<span style={{ fontSize: '18px', fontWeight: 'bold' }}><CalendarOutlined /> Chi tiết đặt lịch</span>}
                open={detailVisible}
                onCancel={() => setDetailVisible(false)}
                footer={null}
                width="min(960px, 95vw)"
            >
                {selectedBooking && (
                    <Tabs
                        items={[
                            {
                                key: 'detail',
                                label: 'Chi tiết đặt lịch',
                                children: (
                                    <Descriptions bordered column={2} size="middle">
                                        {/* Mã đơn */}
                                        <Descriptions.Item label={<Text strong>Mã đơn</Text>} span={2}>
                                            <Text copyable code style={{ fontSize: '13px' }}>{selectedBooking.id}</Text>
                                        </Descriptions.Item>

                                        {/* Thông tin khách hàng */}
                                        <Descriptions.Item label={<Text strong>Khách hàng</Text>} span={2}>
                                            {selectedBooking.customerName}
                                        </Descriptions.Item>
                                        <Descriptions.Item label={<Text strong>Số điện thoại</Text>}>
                                            <Text copyable>{selectedBooking.customerPhone}</Text>
                                        </Descriptions.Item>
                                        <Descriptions.Item label={<Text strong>Email</Text>}>
                                            <Text copyable>{selectedBooking.customerEmail || 'Không có'}</Text>
                                        </Descriptions.Item>

                                        {/* Thông tin tài nguyên */}
                                        <Descriptions.Item label={<Text strong>Tài nguyên</Text>} span={2}>
                                            <Tag color="blue" style={{ fontSize: '13px' }}>
                                                {selectedBooking.resourceName || 'Không xác định'}
                                            </Tag>
                                        </Descriptions.Item>

                                        {/* Thời gian */}
                                        <Descriptions.Item label={<Text strong>Thời gian bắt đầu</Text>}>
                                            <Text type="secondary">
                                                <ClockCircleOutlined /> {dayjs(selectedBooking.startTime).format('DD/MM/YYYY HH:mm')}
                                            </Text>
                                        </Descriptions.Item>
                                        <Descriptions.Item label={<Text strong>Thời gian kết thúc</Text>}>
                                            <Text type="secondary">
                                                <ClockCircleOutlined /> {dayjs(selectedBooking.endTime).format('DD/MM/YYYY HH:mm')}
                                            </Text>
                                        </Descriptions.Item>

                                        {/* Thời lượng */}
                                        <Descriptions.Item label={<Text strong>Thời lượng</Text>} span={2}>
                                            {(() => {
                                                const start = dayjs(selectedBooking.startTime);
                                                const end = dayjs(selectedBooking.endTime);
                                                const minutes = end.diff(start, 'minute');
                                                const hours = (minutes / 60).toFixed(1);
                                                const days = (minutes / 1440).toFixed(1);
                                                return (
                                                    <Text>
                                                        {minutes} phút ({hours} giờ / {days} ngày)
                                                    </Text>
                                                );
                                            })()}
                                        </Descriptions.Item>

                                        {/* Chiến lược giá */}
                                        <Descriptions.Item label={<Text strong>Chiến lược giá</Text>} span={2}>
                                            <Tag color={selectedBooking.pricingStrategy === 'HOURLY' ? 'blue' : selectedBooking.pricingStrategy === 'DAILY' ? 'purple' : 'gold'}>
                                                {selectedBooking.pricingStrategy === 'HOURLY'
                                                    ? 'Theo giờ'
                                                    : selectedBooking.pricingStrategy === 'DAILY'
                                                        ? 'Theo ngày'
                                                        : selectedBooking.pricingStrategy === 'CUSTOM_UNIT'
                                                            ? 'Đơn vị tùy chỉnh'
                                                            : selectedBooking.pricingStrategy}
                                            </Tag>
                                        </Descriptions.Item>

                                        {/* Giá cơ bản với công thức */}
                                        <Descriptions.Item label={<Text strong>Giá cơ bản</Text>} span={2}>
                                            {(() => {
                                                const basePrice = selectedBooking.resourceBasePrice || 0;
                                                const start = dayjs(selectedBooking.startTime);
                                                const end = dayjs(selectedBooking.endTime);
                                                const minutes = end.diff(start, 'minute');
                                                const strategy = selectedBooking.pricingStrategy;
                                                let duration;
                                                let unit;
                                                let calculatedPrice;

                                                if (strategy === 'HOURLY') {
                                                    duration = (minutes / 60).toFixed(1);
                                                    unit = 'giờ';
                                                    calculatedPrice = basePrice * (minutes / 60);
                                                } else if (strategy === 'DAILY') {
                                                    duration = (minutes / 1440).toFixed(1);
                                                    unit = 'ngày';
                                                    calculatedPrice = basePrice * (minutes / 1440);
                                                } else {
                                                    const unitMinutesRaw = Number(selectedBooking?.resource?.dynamicAttributes?.billingUnitMinutes || 60);
                                                    const unitMinutes = Number.isNaN(unitMinutesRaw) ? 60 : Math.max(15, unitMinutesRaw);
                                                    const units = Math.max(1, Math.ceil(minutes / unitMinutes));
                                                    const unitLabel = String(selectedBooking?.resource?.dynamicAttributes?.billingUnitLabel || '').trim();
                                                    unit = unitLabel || `${unitMinutes} phút`;
                                                    duration = String(units);
                                                    calculatedPrice = basePrice * units;
                                                }

                                                return (
                                                    <div style={{ padding: '8px', background: '#f0f5ff', borderRadius: '4px' }}>
                                                        <Text>
                                                            <Text strong style={{ color: '#1890ff' }}>{basePrice.toLocaleString('vi-VN')}đ/{unit}</Text>
                                                            {' × '}
                                                            <Text strong style={{ color: '#1890ff' }}>{duration} {unit}</Text>
                                                            {' = '}
                                                            <Text strong style={{ color: '#52c41a', fontSize: '15px' }}>
                                                                {calculatedPrice.toLocaleString('vi-VN')}đ
                                                            </Text>
                                                        </Text>
                                                    </div>
                                                );
                                            })()}
                                        </Descriptions.Item>

                                        {/* Decorators áp dụng */}
                                        <Descriptions.Item label={<Text strong>Phụ phí áp dụng</Text>} span={2}>
                                            {selectedBooking.decorators && selectedBooking.decorators.length > 0 ? (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                    {selectedBooking.decorators.map((d, i) => {
                                                        // Parse decorator string: "VAT: +50000đ" hoặc "ServiceFee: +25000đ"
                                                        const parts = d.split(': ');
                                                        let name = parts[0];
                                                        const value = parts[1];

                                                        // Map English decorator names to Vietnamese
                                                        const decoratorNameMap = {
                                                            'VAT': 'Thuế VAT 10%',
                                                            'ServiceFee': 'Phí dịch vụ 5%',
                                                            'Service Fee': 'Phí dịch vụ 5%',
                                                            'PeakHour': 'Giờ cao điểm +20%',
                                                            'Peak Hour': 'Giờ cao điểm +20%',
                                                            'Holiday': 'Ngày lễ +30%'
                                                        };

                                                        name = decoratorNameMap[name] || name;

                                                        return (
                                                            <div key={i} style={{
                                                                display: 'flex',
                                                                justifyContent: 'space-between',
                                                                alignItems: 'center',
                                                                padding: '8px 12px',
                                                                background: '#fff7e6',
                                                                borderRadius: '4px',
                                                                border: '1px solid #ffd591'
                                                            }}>
                                                                <Text strong style={{ color: '#d46b08' }}>{name}</Text>
                                                                <Text strong style={{ fontSize: '14px', color: '#52c41a' }}>{value}</Text>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <Text type="secondary" italic>Không có phụ phí</Text>
                                            )}
                                        </Descriptions.Item>

                                        {/* Tổng tiền */}
                                        <Descriptions.Item label={<Text strong style={{ fontSize: '15px' }}>Tổng tiền</Text>} span={2}>
                                            <div style={{ padding: '12px', background: '#f6ffed', borderRadius: '4px', border: '2px solid #52c41a' }}>
                                                <Text strong style={{ color: '#52c41a', fontSize: 20 }}>
                                                    {selectedBooking.totalPrice?.toLocaleString('vi-VN')}đ
                                                </Text>
                                            </div>
                                        </Descriptions.Item>

                                        <Descriptions.Item label={<Text strong>Hình thức thanh toán</Text>}>
                                            <Tag color={selectedBooking.paymentMode === 'DEPOSIT' ? 'gold' : 'blue'}>
                                                {selectedBooking.paymentMode === 'DEPOSIT' ? 'Đặt cọc' : 'Toàn phần'}
                                            </Tag>
                                        </Descriptions.Item>

                                        <Descriptions.Item label={<Text strong>Đã thanh toán</Text>}>
                                            <Text strong style={{ color: '#52c41a' }}>
                                                {Number(selectedBooking.paidAmount || 0).toLocaleString('vi-VN')}đ
                                            </Text>
                                        </Descriptions.Item>

                                        <Descriptions.Item label={<Text strong>Còn phải thanh toán</Text>} span={2}>
                                            <Text strong style={{ color: '#fa8c16' }}>
                                                {Number(selectedBooking.remainingAmount || 0).toLocaleString('vi-VN')}đ
                                            </Text>
                                        </Descriptions.Item>

                                        {/* Ghi chú */}
                                        {selectedBooking.notes && (
                                            <Descriptions.Item label={<Text strong>Ghi chú</Text>} span={2}>
                                                <Text italic style={{ color: '#595959' }}>
                                                    {selectedBooking.notes}
                                                </Text>
                                            </Descriptions.Item>
                                        )}

                                        {/* Trạng thái */}
                                        <Descriptions.Item label={<Text strong>Trạng thái</Text>} span={2}>
                                            <Tag
                                                icon={
                                                    selectedBooking.status === 'PENDING' ? <ClockCircleOutlined /> :
                                                        selectedBooking.status === 'CONFIRMED' ? <CheckCircleOutlined /> :
                                                            selectedBooking.status === 'CANCELLED' ? <CloseCircleOutlined /> : null
                                                }
                                                color={
                                                    selectedBooking.status === 'PENDING' ? 'warning' :
                                                        selectedBooking.status === 'CONFIRMED' ? 'success' :
                                                            selectedBooking.status === 'CANCELLED' ? 'error' : 'default'
                                                }
                                                style={{ fontSize: '14px', padding: '4px 12px' }}
                                            >
                                                {selectedBooking.status === 'PENDING' ? 'Chờ xử lý' :
                                                    selectedBooking.status === 'CONFIRMED' ? 'Đã xác nhận' :
                                                        selectedBooking.status === 'CANCELLED' ? 'Đã hủy' : 'Hoàn thành'}
                                            </Tag>
                                        </Descriptions.Item>

                                        {/* Ngày tạo */}
                                        {selectedBooking.createdAt && (
                                            <Descriptions.Item label={<Text strong>Ngày tạo</Text>} span={2}>
                                                <Text type="secondary">
                                                    {dayjs(selectedBooking.createdAt).format('DD/MM/YYYY HH:mm:ss')}
                                                </Text>
                                            </Descriptions.Item>
                                        )}
                                    </Descriptions>
                                )
                            },
                            {
                                key: 'actions',
                                label: 'Thanh toán & trạng thái',
                                children: (
                                    <Space direction="vertical" style={{ width: '100%' }} size={14}>
                                        <Descriptions bordered column={1} size="small">
                                            <Descriptions.Item label="Trạng thái thanh toán">
                                                <Tag color={selectedBooking.paymentStatus === 'PAID' ? 'success' : 'warning'}>
                                                    {selectedBooking.paymentStatus || 'UNPAID'}
                                                </Tag>
                                            </Descriptions.Item>
                                            <Descriptions.Item label="Đã thanh toán">
                                                {Number(selectedBooking.paidAmount || 0).toLocaleString('vi-VN')}đ
                                            </Descriptions.Item>
                                            <Descriptions.Item label="Còn lại">
                                                {Number(selectedBooking.remainingAmount || 0).toLocaleString('vi-VN')}đ
                                            </Descriptions.Item>
                                        </Descriptions>
                                        <Space>
                                            <Button
                                                type="primary"
                                                icon={<CreditCardOutlined />}
                                                disabled={selectedBooking.paymentStatus === 'PAID'}
                                                onClick={() => openPaymentOptionModal(selectedBooking)}
                                            >
                                                Tạo thanh toán
                                            </Button>
                                            <Button
                                                type="primary"
                                                icon={<CheckCircleOutlined />}
                                                disabled={selectedBooking.status !== 'PENDING'}
                                                onClick={async () => {
                                                    await handleConfirm(selectedBooking.id);
                                                }}
                                            >
                                                Xác nhận
                                            </Button>
                                            <Button
                                                danger
                                                icon={<CloseCircleOutlined />}
                                                disabled={selectedBooking.status !== 'PENDING'}
                                                onClick={async () => {
                                                    await handleCancel(selectedBooking.id);
                                                }}
                                            >
                                                Hủy
                                            </Button>
                                            <Button
                                                icon={<FileDoneOutlined />}
                                                disabled={!(selectedBooking.status === 'CONFIRMED' || selectedBooking.status === 'PENDING')}
                                                onClick={async () => {
                                                    await handleComplete(selectedBooking.id);
                                                }}
                                            >
                                                Hoàn thành
                                            </Button>
                                        </Space>
                                    </Space>
                                )
                            }
                        ]}
                    />
                )}
            </Modal>
        </div>
    );
}

export default BookingManagement;

