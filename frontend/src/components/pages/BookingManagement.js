import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    Table, Button, Modal, Form, Input, Select, AutoComplete, message, Space, Card, Tag,
    DatePicker, Row, Col, Statistic, Divider, Typography,
    Descriptions, Checkbox, Steps, Alert, Radio, InputNumber, Tabs, Badge, Image, Spin, Segmented
} from 'antd';
import {
    PlusOutlined, MinusCircleOutlined, EyeOutlined, CloseCircleOutlined, CheckCircleOutlined,
    ClockCircleOutlined, CalendarOutlined, UserOutlined, DollarOutlined,
    ShoppingCartOutlined, ReloadOutlined, MailOutlined, PhoneOutlined, DeleteOutlined,
    FileDoneOutlined, SearchOutlined,
    DownloadOutlined, PrinterOutlined, BellOutlined, PictureOutlined, AuditOutlined
} from '@ant-design/icons';
import { bookingAPI, resourceAPI, comboAPI, paymentAPI, resourceTypeAPI, materialAPI, getUser, invoiceAPI } from '../../services/api';
import {
    appendPaymentNotificationStore,
    PAYMENT_NOTIFICATION_UPDATED_EVENT,
    readPaymentNotifications,
} from '../../utils/paymentNotifications';
import { MODULE_BOOKING_FIELDS } from '../../utils/moduleBookingConfig';
import {
    navigateToBillPayment,
    BOOKING_DOMAIN_SYNC_EVENT,
    BOOKING_DETAIL_NAV_EVENT,
    BOOKING_DETAIL_STORAGE_KEY,
    dispatchBookingDomainSync,
} from '../../utils/bookingCrossModule';
import dayjs from 'dayjs';
import './BookingManagement.css';

const { Option } = Select;
const { Title, Text } = Typography;
const { RangePicker } = DatePicker;
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';
const CUSTOMER_PROFILES_STORAGE_KEY = 'booking.customer.profiles';
const BOOKING_PAGE_CACHE_KEY = 'booking.page.cache.v1';
const BOOKING_PAGE_CACHE_TTL_MS = 60 * 1000;

let bookingPageMemoryCache = { timestamp: 0, data: null };

const writeBookingPageCache = (payload) => {
    const snapshot = {
        timestamp: Date.now(),
        data: {
            resources: Array.isArray(payload?.resources) ? payload.resources : [],
            combos: Array.isArray(payload?.combos) ? payload.combos : [],
            resourceTypes: Array.isArray(payload?.resourceTypes) ? payload.resourceTypes : [],
            bookings: Array.isArray(payload?.bookings) ? payload.bookings : [],
        },
    };
    bookingPageMemoryCache = snapshot;
    try {
        sessionStorage.setItem(BOOKING_PAGE_CACHE_KEY, JSON.stringify(snapshot));
    } catch {
        // ignore cache storage failures
    }
};

const readBookingPageCache = () => {
    if (bookingPageMemoryCache?.data && bookingPageMemoryCache?.timestamp) {
        return bookingPageMemoryCache;
    }
    try {
        const raw = sessionStorage.getItem(BOOKING_PAGE_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed?.data) return null;
        bookingPageMemoryCache = parsed;
        return parsed;
    } catch {
        return null;
    }
};

const BOOKING_STATUS_TEXT = {
    PENDING: 'Chờ xác nhận',
    CONFIRMED: 'Đã xác nhận',
    COMPLETED: 'Hoàn thành',
    CANCELLED: 'Đã hủy',
};

const BOOKING_STATUS_COLOR = {
    PENDING: 'warning',
    CONFIRMED: 'processing',
    COMPLETED: 'success',
    CANCELLED: 'error',
};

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
    const currentUser = getUser();
    const isAdmin = currentUser?.roles?.includes('ROLE_ADMIN');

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
    const [invoiceModalVisible, setInvoiceModalVisible] = useState(false);
    const [currentInvoice, setCurrentInvoice] = useState(null);
    const [invoiceLoading, setInvoiceLoading] = useState(false);
    // Material confirmation before completing booking
    const [matConfirmVisible, setMatConfirmVisible] = useState(false);
    const [matConfirmBooking, setMatConfirmBooking] = useState(null);
    // Cancel modal
    const [cancelModalVisible, setCancelModalVisible] = useState(false);
    const [cancelTargetBooking, setCancelTargetBooking] = useState(null);
    const [cancelReason, setCancelReason] = useState('');
    // 'refund' | 'keep' | 'partial'
    const [depositOption, setDepositOption] = useState('refund');
    const [retainDeposit, setRetainDeposit] = useState(null);
    // 'amount' | 'percent'
    const [retainMode, setRetainMode] = useState('amount');
    const [retainPercent, setRetainPercent] = useState(null);
    // override khi booking không có depositAmount (người dùng nhập tay)
    const [cancelDepositOverride, setCancelDepositOverride] = useState(null);
    const [selectedRowKeys, setSelectedRowKeys] = useState([]);
    const [currentStep, setCurrentStep] = useState(0);

    // Form states
    const [selectedResource, setSelectedResource] = useState(null);
    const [selectedPricingStrategy, setSelectedPricingStrategy] = useState(null);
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
    // Payment monitoring (SSE passive – không tạo thanh toán từ trang này)
    const [, setPaymentTrackers] = useState({});
    const [paymentNotifications, setPaymentNotifications] = useState(() => readPaymentNotifications());
    const [, setNowTick] = useState(Date.now());
    const paymentEventSourcesRef = useRef(new Map());
    const notifiedPaidIdsRef = useRef(new Set());
    const resourcesRef = useRef([]);
    const combosRef = useRef([]);
    const resourceTypesRef = useRef([]);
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

    const appendPaymentNotification = useCallback((notification) => {
        const next = appendPaymentNotificationStore(notification);
        setPaymentNotifications(next);
    }, []);

    const stepFields = useMemo(() => ([
        ['customerName', 'customerPhone', 'customerEmail'],
        ['resourceId', 'pricingStrategy', 'startTime', 'endTime', ...selectedModuleFields.map((field) => field.name)],
        ['depositAmount'],
        []
    ]), [selectedModuleFields]);

    const pricingStrategyMeta = useMemo(() => ({
        HOURLY: { label: 'Theo giờ', hint: 'Linh hoạt cho booking ngắn' },
        DAILY: { label: 'Theo ngày', hint: 'Phù hợp booking dài, theo ngày' },
        CUSTOM_UNIT: { label: 'Đơn vị tùy chỉnh', hint: 'Tính theo block thời gian tùy biến' },
        SMART_FLEX: { label: 'Thông minh ngày/giờ', hint: 'Tự tối ưu giá thấp hơn giữa theo giờ và theo ngày' },
    }), []);

    const pricingStrategyOptions = useMemo(() => {
        if (!selectedResource) return [];

        const rawAllowed = selectedResource?.dynamicAttributes?.allowedPricingStrategies;
        const normalizedAllowed = Array.isArray(rawAllowed)
            ? rawAllowed.map((item) => String(item || '').toUpperCase()).filter(Boolean)
            : [];

        const fallback = ['HOURLY', 'DAILY', 'CUSTOM_UNIT', 'SMART_FLEX'];
        const source = normalizedAllowed.length > 0
            ? normalizedAllowed
            : [String(selectedResource?.pricingStrategy || 'HOURLY').toUpperCase(), ...fallback];

        const unique = Array.from(new Set(source));

        return unique
            .filter((code) => ['HOURLY', 'DAILY', 'CUSTOM_UNIT', 'SMART_FLEX'].includes(code))
            .map((code) => {
                const unitMinutes = Number(selectedResource?.dynamicAttributes?.billingUnitMinutes || 60);
                const customUnitReady = code !== 'CUSTOM_UNIT'
                    || (!Number.isNaN(unitMinutes) && Math.max(15, unitMinutes) >= 15);
                return {
                    value: code,
                    label: pricingStrategyMeta[code]?.label || code,
                    hint: pricingStrategyMeta[code]?.hint || '',
                    disabled: !customUnitReady,
                };
            });
    }, [pricingStrategyMeta, selectedResource]);

    useEffect(() => {
        if (!selectedResource) return;
        const available = pricingStrategyOptions.filter((item) => !item.disabled).map((item) => item.value);
        if (available.length === 0) return;

        const current = String(selectedPricingStrategy || '').toUpperCase();
        if (current && available.includes(current)) return;

        const fallback = available[0];
        setSelectedPricingStrategy(fallback);
        form.setFieldsValue({ pricingStrategy: fallback });
    }, [form, pricingStrategyOptions, selectedPricingStrategy, selectedResource]);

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

        const bookingQuantity = selectedModuleCode === 'CINEMA_MODULE'
            ? Math.max(1, Number(watchedCinemaTicketCount || 1))
            : 1;

        const activePricingStrategy = String(selectedPricingStrategy || resource.pricingStrategy || 'HOURLY').toUpperCase();

        let baseAmount;
        if (activePricingStrategy === 'DAILY') {
            baseAmount = resource.basePrice * (minutes / 1440);
        } else if (activePricingStrategy === 'SMART_FLEX') {
            const hourlyAmount = resource.basePrice * (minutes / 60);
            const dailyUnits = Math.max(1, Math.ceil(minutes / 1440));
            const dailyAmount = resource.basePrice * dailyUnits;
            baseAmount = Math.min(hourlyAmount, dailyAmount);
        } else if (activePricingStrategy === 'CUSTOM_UNIT') {
            const unitMinutes = Number(resource?.dynamicAttributes?.billingUnitMinutes || 60);
            const safeUnitMinutes = Number.isNaN(unitMinutes) ? 60 : Math.max(15, unitMinutes);
            const units = Math.max(1, Math.ceil(minutes / safeUnitMinutes));
            baseAmount = resource.basePrice * units;
        } else {
            baseAmount = resource.basePrice * (minutes / 60);
        }

        try {
            const data = await comboAPI.getApplicable(
                resource.type,
                Math.max(Math.round(baseAmount), 0),
                minutes,
                bookingQuantity
            );
            setEligibleCombos(Array.isArray(data) ? data : []);
        } catch (error) {
            // fallback local filter nếu backend chưa sẵn sàng
            const rulePass = (combo) => {
                const ruleItem = (combo?.items || []).find((it) => {
                    const type = String(it?.itemType || '').toUpperCase();
                    return type === 'RULE' || type === 'CONDITION';
                });
                if (!ruleItem) return true;
                const minDuration = Number(ruleItem.minDurationMinutes || 0);
                const maxDuration = Number(ruleItem.maxDurationMinutes || 0);
                const minQty = Number(ruleItem.minQuantity || 0);
                const maxQty = Number(ruleItem.maxQuantity || 0);

                if (minDuration > 0 && minutes < minDuration) return false;
                if (maxDuration > 0 && minutes > maxDuration) return false;
                if (minQty > 0 && bookingQuantity < minQty) return false;
                if (maxQty > 0 && bookingQuantity > maxQty) return false;
                return true;
            };

            const fallback = (combos || []).filter(c => {
                if (c.status && c.status !== 'ACTIVE') return false;
                const applicableTypes = c.applicableResourceTypes || [];
                const typeOk = applicableTypes.length === 0 || applicableTypes.includes(resource.type);
                const minBookingAmount = Number(c.minBookingAmount || 0);
                const amountOk = minBookingAmount <= 0 || baseAmount >= minBookingAmount;
                return typeOk && amountOk && rulePass(c);
            });
            setEligibleCombos(fallback);
        }

    }, [combos, selectedModuleCode, selectedPricingStrategy, watchedCinemaTicketCount]);

    const comboOptionDiagnostics = useMemo(() => {
        if (!selectedResource || !startTime || !endTime) {
            return [];
        }

        const minutes = dayjs(endTime).diff(dayjs(startTime), 'minute');
        if (minutes <= 0) {
            return [];
        }

        const bookingQuantity = selectedModuleCode === 'CINEMA_MODULE'
            ? Math.max(1, Number(watchedCinemaTicketCount || 1))
            : 1;

        const activePricingStrategy = String(selectedPricingStrategy || selectedResource.pricingStrategy || 'HOURLY').toUpperCase();

        let baseAmount;
        if (activePricingStrategy === 'DAILY') {
            baseAmount = selectedResource.basePrice * (minutes / 1440);
        } else if (activePricingStrategy === 'SMART_FLEX') {
            const hourlyAmount = selectedResource.basePrice * (minutes / 60);
            const dailyUnits = Math.max(1, Math.ceil(minutes / 1440));
            const dailyAmount = selectedResource.basePrice * dailyUnits;
            baseAmount = Math.min(hourlyAmount, dailyAmount);
        } else if (activePricingStrategy === 'CUSTOM_UNIT') {
            const unitMinutes = Number(selectedResource?.dynamicAttributes?.billingUnitMinutes || 60);
            const safeUnitMinutes = Number.isNaN(unitMinutes) ? 60 : Math.max(15, unitMinutes);
            const units = Math.max(1, Math.ceil(minutes / safeUnitMinutes));
            baseAmount = selectedResource.basePrice * units;
        } else {
            baseAmount = selectedResource.basePrice * (minutes / 60);
        }

        const parseDateValue = (value) => {
            if (!value) return null;
            const v = dayjs(value);
            return v.isValid() ? v.startOf('day') : null;
        };

        const today = dayjs().startOf('day');
        const eligibleIds = new Set((eligibleCombos || []).map((c) => String(c?.id)));

        const list = (combos || []).map((combo) => {
            const reasons = [];
            if (String(combo?.status || '').toUpperCase() !== 'ACTIVE') {
                reasons.push('combo đang tắt');
            }

            const applicableTypes = (combo?.applicableResourceTypes || []).map((t) => String(t || '').toUpperCase());
            const resourceType = String(selectedResource?.type || '').toUpperCase();
            if (applicableTypes.length > 0 && !applicableTypes.includes(resourceType)) {
                reasons.push('không áp dụng cho loại tài nguyên');
            }

            const minBookingAmount = Number(combo?.minBookingAmount || 0);
            if (minBookingAmount > 0 && baseAmount < minBookingAmount) {
                reasons.push(`chưa đạt mức tối thiểu ${minBookingAmount.toLocaleString('vi-VN')}đ`);
            }

            const ruleItem = (combo?.items || []).find((it) => {
                const type = String(it?.itemType || '').toUpperCase();
                return type === 'RULE' || type === 'CONDITION';
            });

            if (ruleItem) {
                const minDuration = Number(ruleItem?.minDurationMinutes || 0);
                const maxDuration = Number(ruleItem?.maxDurationMinutes || 0);
                const minQty = Number(ruleItem?.minQuantity || 0);
                const maxQty = Number(ruleItem?.maxQuantity || 0);

                if (minDuration > 0 && minutes < minDuration) {
                    reasons.push(`cần tối thiểu ${minDuration} phút`);
                }
                if (maxDuration > 0 && minutes > maxDuration) {
                    reasons.push(`vượt quá ${maxDuration} phút`);
                }
                if (minQty > 0 && bookingQuantity < minQty) {
                    reasons.push(`số lượng tối thiểu ${minQty}`);
                }
                if (maxQty > 0 && bookingQuantity > maxQty) {
                    reasons.push(`vượt số lượng tối đa ${maxQty}`);
                }

                const validFrom = parseDateValue(ruleItem?.validFrom);
                const validTo = parseDateValue(ruleItem?.validTo);
                if (validFrom && today.isBefore(validFrom)) {
                    reasons.push(`chưa tới ngày áp dụng (${validFrom.format('DD/MM/YYYY')})`);
                }
                if (validTo && today.isAfter(validTo)) {
                    reasons.push(`đã hết hạn (${validTo.format('DD/MM/YYYY')})`);
                }
            }

            const isApplicable = eligibleIds.has(String(combo?.id));
            const discountPercent = Number(combo?.discountPercent || 0);
            const maxDiscount = Number(combo?.maxDiscountAmount || 0);
            let estimatedDiscount = 0;
            if (isApplicable && discountPercent > 0) {
                const rawDiscount = (baseAmount * discountPercent) / 100;
                estimatedDiscount = maxDiscount > 0 ? Math.min(rawDiscount, maxDiscount) : rawDiscount;
            }
            const reasonText = reasons.length > 0
                ? reasons.join('; ')
                : (isApplicable ? '' : 'không phù hợp điều kiện hiện tại');

            return {
                combo,
                applicable: isApplicable,
                estimatedDiscount,
                reasonText,
            };
        });

        return list.sort((a, b) => {
            const scoreDiff = Number(b.applicable) - Number(a.applicable);
            if (scoreDiff !== 0) return scoreDiff;
            return Number(b.estimatedDiscount || 0) - Number(a.estimatedDiscount || 0);
        });
    }, [combos, eligibleCombos, endTime, selectedModuleCode, selectedPricingStrategy, selectedResource, startTime, watchedCinemaTicketCount]);

    const bestComboSuggestion = useMemo(() => {
        return (comboOptionDiagnostics || []).find((item) => item.applicable) || null;
    }, [comboOptionDiagnostics]);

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

    const getPricingUnitLabel = useCallback((resource, strategyOverride = null) => {
        if (!resource) return 'đơn vị';
        const strategy = String(strategyOverride || resource.pricingStrategy || 'HOURLY').toUpperCase();
        if (strategy === 'HOURLY') return 'giờ';
        if (strategy === 'DAILY') return 'ngày';
        if (strategy === 'SMART_FLEX') return 'gói tối ưu';
        if (strategy === 'CUSTOM_UNIT') {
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
            if (booking?.status === 'CANCELLED' || booking?.status === 'COMPLETED') return false;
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
            if (booking?.status === 'CANCELLED' || booking?.status === 'COMPLETED') return;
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

    const availableSuggestedSlots = useMemo(() => {
        const baseDate = dayjs(slotAnchorDate || dayjs()).startOf('day');
        const now = dayjs();
        return (effectiveSuggestedSlots || []).filter((slot) => {
            let slotStart = baseDate
                .hour(Number(slot?.start?.hour || 0))
                .minute(Number(slot?.start?.minute || 0))
                .second(0)
                .millisecond(0);
            let slotEnd = baseDate
                .hour(Number(slot?.end?.hour || 0))
                .minute(Number(slot?.end?.minute || 0))
                .second(0)
                .millisecond(0);

            if (!slotEnd.isAfter(slotStart)) {
                slotEnd = slotEnd.add(1, 'day');
            }

            if (!slotStart.isAfter(now)) {
                return false;
            }

            if (hasTimeConflict(slotStart, slotEnd)) {
                return false;
            }

            return true;
        });
    }, [effectiveSuggestedSlots, hasTimeConflict, slotAnchorDate]);

    const fallbackSmartSlots = useMemo(() => {
        if ((availableSuggestedSlots || []).length > 0) return [];

        const baseDate = dayjs(slotAnchorDate || dayjs()).startOf('day');
        const now = dayjs();
        const templates = [
            { start: { hour: 6, minute: 0 }, end: { hour: 8, minute: 0 }, label: '06:00 - 08:00' },
            { start: { hour: 8, minute: 0 }, end: { hour: 10, minute: 0 }, label: '08:00 - 10:00' },
            { start: { hour: 10, minute: 0 }, end: { hour: 12, minute: 0 }, label: '10:00 - 12:00' },
            { start: { hour: 12, minute: 0 }, end: { hour: 14, minute: 0 }, label: '12:00 - 14:00' },
            { start: { hour: 14, minute: 0 }, end: { hour: 16, minute: 0 }, label: '14:00 - 16:00' },
            { start: { hour: 16, minute: 0 }, end: { hour: 18, minute: 0 }, label: '16:00 - 18:00' },
            { start: { hour: 18, minute: 0 }, end: { hour: 20, minute: 0 }, label: '18:00 - 20:00' },
            { start: { hour: 20, minute: 0 }, end: { hour: 22, minute: 0 }, label: '20:00 - 22:00' },
        ];

        return templates
            .map((slot, idx) => ({ ...slot, key: `smart-slot-${idx}` }))
            .filter((slot) => {
                const slotStart = baseDate.hour(slot.start.hour).minute(slot.start.minute).second(0).millisecond(0);
                const slotEnd = baseDate.hour(slot.end.hour).minute(slot.end.minute).second(0).millisecond(0);
                if (!slotStart.isAfter(now)) return false;
                if (hasTimeConflict(slotStart, slotEnd)) return false;
                return true;
            })
            .slice(0, 6);
    }, [availableSuggestedSlots, hasTimeConflict, slotAnchorDate]);

    const displaySuggestedSlots = useMemo(() => {
        if ((availableSuggestedSlots || []).length > 0) return availableSuggestedSlots;
        return fallbackSmartSlots;
    }, [availableSuggestedSlots, fallbackSmartSlots]);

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
        return displaySuggestedSlots.map((slot) => ({
            label: [
                slot.label,
                slot.movieTitle ? `- ${slot.movieTitle}` : null,
                slot.ticketPrice ? `(${Number(slot.ticketPrice).toLocaleString('vi-VN')}đ/vé)` : null,
            ].filter(Boolean).join(' '),
            value: slot.key,
        }));
    }, [displaySuggestedSlots]);

    const selectedCinemaSlot = useMemo(() => {
        if (!watchedCinemaShowSlotKey) return null;
        return displaySuggestedSlots.find((slot) => slot.key === watchedCinemaShowSlotKey) || null;
    }, [displaySuggestedSlots, watchedCinemaShowSlotKey]);

    const selectedComboRule = useMemo(() => {
        if (!selectedCombo?.items || !Array.isArray(selectedCombo.items)) return null;
        return selectedCombo.items.find((it) => {
            const type = String(it?.itemType || '').toUpperCase();
            return type === 'RULE' || type === 'CONDITION';
        }) || null;
    }, [selectedCombo]);

    const selectedComboChildItems = useMemo(() => {
        if (!selectedCombo?.items || !Array.isArray(selectedCombo.items)) return [];
        return selectedCombo.items.filter((it) => {
            const type = String(it?.itemType || '').toUpperCase();
            return type === 'RESOURCE' || type === 'COMBO';
        });
    }, [selectedCombo]);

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
                                                const selected = displaySuggestedSlots.find((slot) => slot.key === value);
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
        displaySuggestedSlots,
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
            if (booking?.status === 'CANCELLED' || booking?.status === 'COMPLETED') return;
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

    // Hàm helper: merge thêm một dải [fromMs, toMs) vào disabled map
    const mergeBlockRange = useCallback((disabledMins, disabledHrsSet, selDayStart, fromMs, toMs) => {
        const selDayStartMs = selDayStart.valueOf();
        const selDayEndMs = selDayStartMs + 24 * 60 * 60 * 1000;
        const clampFrom = Math.max(fromMs, selDayStartMs);
        const clampTo = Math.min(toMs, selDayEndMs);
        if (clampFrom >= clampTo) return;

        const fromMinOfDay = Math.floor((clampFrom - selDayStartMs) / 60000);
        const toMinOfDay = Math.ceil((clampTo - selDayStartMs) / 60000);

        for (let minOfDay = fromMinOfDay; minOfDay < toMinOfDay; minOfDay++) {
            const h = Math.floor(minOfDay / 60);
            const m = minOfDay % 60;
            if (!disabledMins[h]) disabledMins[h] = new Set();
            disabledMins[h].add(m);
        }
        for (let h = 0; h < 24; h++) {
            if (disabledMins[h] && disabledMins[h].size >= 60) disabledHrsSet.add(h);
        }
    }, []);

    const finalizeMap = useCallback((disabledMins, disabledHrsSet) => {
        const result = { disabledHours: Array.from(disabledHrsSet).sort((a, b) => a - b), disabledMinutes: {} };
        for (const h of Object.keys(disabledMins)) {
            const arr = Array.from(disabledMins[h]).sort((a, b) => a - b);
            if (arr.length > 0) result.disabledMinutes[Number(h)] = arr;
        }
        return result;
    }, []);

    /**
     * buildStartPickerLockMap - O(n bookings) thay vì O(1440 × n)
     * Không còn tạo 1440 dayjs objects nữa.
     */
    const buildStartPickerLockMap = useCallback((selectedDate) => {
        const baseMap = buildDisabledMinutesMap(selectedDate, true, null);

        const disabledMins = {};
        const disabledHrsSet = new Set(baseMap.disabledHours);
        for (const [h, mins] of Object.entries(baseMap.disabledMinutes)) {
            disabledMins[Number(h)] = new Set(mins);
        }

        const selDayStart = dayjs(selectedDate).startOf('day');

        if (!endTime) {
            return finalizeMap(disabledMins, disabledHrsSet);
        }

        const endMs = dayjs(endTime).valueOf();
        const cleanupBuffer = Math.max(0, Number(
            selectedResource?.dynamicAttributes?.cleanupBufferMinutes
            ?? selectedResource?.dynamicAttributes?.bufferMinutes
            ?? 1
        ) || 0);

        // Block start >= endTime (start phải trước end)
        mergeBlockRange(disabledMins, disabledHrsSet, selDayStart, endMs, Infinity);

        // Block start < bookingEnd + buffer cho các booking có endTime > bookingStart - buffer
        // Nghĩa là: với endTime cố định, nếu endMs > bStartMs thì mọi start < bEndMs đều xung đột
        let minValidStartMs = -Infinity;
        for (const booking of (resourceBookings || [])) {
            if (booking?.status === 'CANCELLED' || booking?.status === 'COMPLETED') continue;
            const bStartMs = dayjs(booking.startTime).subtract(cleanupBuffer, 'minute').valueOf();
            const bEndMs = dayjs(booking.endTime).add(cleanupBuffer, 'minute').valueOf();
            if (endMs > bStartMs) {
                minValidStartMs = Math.max(minValidStartMs, bEndMs);
            }
        }
        if (minValidStartMs > -Infinity) {
            // Block all start times < minValidStartMs
            mergeBlockRange(disabledMins, disabledHrsSet, selDayStart, -Infinity, minValidStartMs);
        }

        return finalizeMap(disabledMins, disabledHrsSet);
    }, [buildDisabledMinutesMap, endTime, resourceBookings, selectedResource, mergeBlockRange, finalizeMap]);

    /**
     * buildEndPickerLockMap - O(n bookings) thay vì O(1440 × n)
     * Không còn tạo 1440 dayjs objects nữa.
     */
    const buildEndPickerLockMap = useCallback((selectedDate) => {
        const minEndMoment = startTime ? dayjs(startTime) : null;
        const baseMap = buildDisabledMinutesMap(selectedDate, true, minEndMoment);

        const disabledMins = {};
        const disabledHrsSet = new Set(baseMap.disabledHours);
        for (const [h, mins] of Object.entries(baseMap.disabledMinutes)) {
            disabledMins[Number(h)] = new Set(mins);
        }

        const selDayStart = dayjs(selectedDate).startOf('day');

        if (!minEndMoment) {
            return finalizeMap(disabledMins, disabledHrsSet);
        }

        const minEndMs = minEndMoment.valueOf();
        const cleanupBuffer = Math.max(0, Number(
            selectedResource?.dynamicAttributes?.cleanupBufferMinutes
            ?? selectedResource?.dynamicAttributes?.bufferMinutes
            ?? 1
        ) || 0);

        // Block end <= startTime (end phải sau start)
        mergeBlockRange(disabledMins, disabledHrsSet, selDayStart, -Infinity, minEndMs + 1);

        // Block end > bookingStart - buffer cho các booking có minEnd < bookingEnd + buffer
        // Nghĩa là: với startTime cố định, nếu minEndMs < bEndMs thì mọi end > bStartMs đều xung đột
        let maxValidEndMs = Infinity;
        for (const booking of (resourceBookings || [])) {
            if (booking?.status === 'CANCELLED' || booking?.status === 'COMPLETED') continue;
            const bStartMs = dayjs(booking.startTime).subtract(cleanupBuffer, 'minute').valueOf();
            const bEndMs = dayjs(booking.endTime).add(cleanupBuffer, 'minute').valueOf();
            if (minEndMs < bEndMs) {
                maxValidEndMs = Math.min(maxValidEndMs, bStartMs);
            }
        }
        if (maxValidEndMs !== Infinity) {
            // Block all end times >= maxValidEndMs
            mergeBlockRange(disabledMins, disabledHrsSet, selDayStart, maxValidEndMs, Infinity);
        }

        return finalizeMap(disabledMins, disabledHrsSet);
    }, [buildDisabledMinutesMap, startTime, resourceBookings, selectedResource, mergeBlockRange, finalizeMap]);

    const countDisabledMinutes = useCallback((lockMap) => {
        let count = 0;
        for (let hour = 0; hour < 24; hour++) {
            count += (lockMap?.disabledMinutes?.[hour] || []).length;
        }
        return count;
    }, []);

    // Cache lockMap theo ngày để tránh tính lại khi Ant Design gọi disabledTime liên tục
    const startLockCacheRef = useRef({ depKey: null, map: new Map() });
    const endLockCacheRef = useRef({ depKey: null, map: new Map() });

    const startLockDepKey = `${endTime ? dayjs(endTime).valueOf() : ''}_${(resourceBookings || []).length}_${selectedResource?.id || ''}`;
    const endLockDepKey = `${startTime ? dayjs(startTime).valueOf() : ''}_${(resourceBookings || []).length}_${selectedResource?.id || ''}`;

    const buildStartPickerLockMapCached = useCallback((selectedDate) => {
        const dateKey = dayjs(selectedDate).format('YYYY-MM-DD');
        const cache = startLockCacheRef.current;
        if (cache.depKey !== startLockDepKey) {
            cache.depKey = startLockDepKey;
            cache.map = new Map();
        }
        if (!cache.map.has(dateKey)) {
            cache.map.set(dateKey, buildStartPickerLockMap(selectedDate));
        }
        return cache.map.get(dateKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [buildStartPickerLockMap, startLockDepKey]);

    const buildEndPickerLockMapCached = useCallback((selectedDate) => {
        const dateKey = dayjs(selectedDate).format('YYYY-MM-DD');
        const cache = endLockCacheRef.current;
        if (cache.depKey !== endLockDepKey) {
            cache.depKey = endLockDepKey;
            cache.map = new Map();
        }
        if (!cache.map.has(dateKey)) {
            cache.map.set(dateKey, buildEndPickerLockMap(selectedDate));
        }
        return cache.map.get(dateKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [buildEndPickerLockMap, endLockDepKey]);

    const isDayFullyLockedForStart = useCallback((dateValue) => {
        const day = dayjs(dateValue).startOf('day');
        const lockMap = buildStartPickerLockMapCached(day);
        return countDisabledMinutes(lockMap) >= 1440;
    }, [buildStartPickerLockMapCached, countDisabledMinutes]);

    const isDayFullyLockedForEnd = useCallback((dateValue) => {
        const day = dayjs(dateValue).startOf('day');
        const lockMap = buildEndPickerLockMapCached(day);
        return countDisabledMinutes(lockMap) >= 1440;
    }, [buildEndPickerLockMapCached, countDisabledMinutes]);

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

        const activePricingStrategy = String(selectedPricingStrategy || resource?.pricingStrategy || 'HOURLY').toUpperCase();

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
        } else if (activePricingStrategy === 'HOURLY') {
            price = resource.basePrice * dur.hours;
            breakdown.push({
                name: `Giá cơ bản (${dur.minutes} phút ~ ${dur.hours.toFixed(2)} giờ)`,
                formula: `${resource.basePrice.toLocaleString('vi-VN')} × ${dur.hours.toFixed(2)} giờ`,
                amount: price
            });
        } else if (activePricingStrategy === 'DAILY') {
            price = resource.basePrice * dur.days;
            breakdown.push({
                name: `Giá cơ bản (${dur.minutes} phút ~ ${dur.days.toFixed(2)} ngày)`,
                formula: `${resource.basePrice.toLocaleString('vi-VN')} × ${dur.days.toFixed(2)} ngày`,
                amount: price
            });
        } else if (activePricingStrategy === 'SMART_FLEX') {
            const hourlyPrice = resource.basePrice * dur.hours;
            const dailyUnits = Math.max(1, Math.ceil(dur.minutes / 1440));
            const dailyPrice = resource.basePrice * dailyUnits;
            price = Math.min(hourlyPrice, dailyPrice);
            breakdown.push({
                name: `Giá cơ bản SMART_FLEX (${dur.minutes} phút)`,
                formula: `min(Theo giờ: ${Math.round(hourlyPrice).toLocaleString('vi-VN')}đ, Theo ngày: ${Math.round(dailyPrice).toLocaleString('vi-VN')}đ)`,
                amount: price
            });
        } else if (activePricingStrategy === 'CUSTOM_UNIT') {
            const unitMinutes = Number(resource?.dynamicAttributes?.billingUnitMinutes || 60);
            const safeUnitMinutes = Number.isNaN(unitMinutes) ? 60 : Math.max(15, unitMinutes);
            const units = Math.max(1, Math.ceil(dur.minutes / safeUnitMinutes));
            const unitLabel = getPricingUnitLabel(resource, activePricingStrategy);
            price = resource.basePrice * units;
            breakdown.push({
                name: `Giá cơ bản (${dur.minutes} phút ~ ${units} ${unitLabel})`,
                formula: `${resource.basePrice.toLocaleString('vi-VN')} × ${units} ${unitLabel}`,
                amount: price
            });
        }

        // Vật tư tiêu hao - cộng vào tổng bill (khớp với backend)
        const materialItems = (materialPreview || []).filter(item => {
            const qty = Number(materialAdjustments?.[item?.materialId] ?? item?.quantityPerBooking ?? 0);
            const unitPrice = Number(item?.unitPrice || 0);
            return qty > 0 && unitPrice > 0;
        });
        if (materialItems.length > 0) {
            materialItems.forEach(item => {
                const qty = Number(materialAdjustments?.[item?.materialId] ?? item?.quantityPerBooking ?? 1);
                const unitPrice = Number(item?.unitPrice || 0);
                const subtotal = unitPrice * qty;
                price += subtotal;
                breakdown.push({
                    name: `Vật tư: ${item.name}`,
                    formula: `${unitPrice.toLocaleString('vi-VN')}đ/${item.unit} × ${qty} ${item.unit}`,
                    amount: subtotal,
                    type: 'material'
                });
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

        // Decorators - Tính TUẦN TỰ (sequential) để khớp với backend Decorator Pattern
        // Mỗi phụ phí tính trên tổng sau khi đã cộng phụ phí trước đó
        if (decs.serviceFee) {
            const base = totalPrice;
            const fee = base * 0.05;
            totalPrice += fee;
            breakdown.push({
                name: 'Phí dịch vụ 5%',
                formula: `${Math.round(base).toLocaleString('vi-VN')} × 5%`,
                amount: fee,
                type: 'fee'
            });
        }

        if (decs.vat) {
            const base = totalPrice;
            const vat = base * 0.1;
            totalPrice += vat;
            breakdown.push({
                name: 'VAT 10%',
                formula: `${Math.round(base).toLocaleString('vi-VN')} × 10%`,
                amount: vat,
                type: 'tax'
            });
        }

        if (decs.peakHour) {
            const base = totalPrice;
            const peak = base * 0.2;
            totalPrice += peak;
            breakdown.push({
                name: 'Phụ thu giờ cao điểm 20%',
                formula: `${Math.round(base).toLocaleString('vi-VN')} × 20%`,
                amount: peak,
                type: 'surcharge'
            });
        }

        if (decs.holiday) {
            const base = totalPrice;
            const holiday = base * 0.3;
            totalPrice += holiday;
            breakdown.push({
                name: 'Phụ thu ngày lễ 30%',
                formula: `${Math.round(base).toLocaleString('vi-VN')} × 30%`,
                amount: holiday,
                type: 'surcharge'
            });
        }

        // Custom Decorators - Phí do admin nhập trực tiếp (cũng tính tuần tự)
        customDecs.forEach((cd) => {
            if (cd.name && cd.price) {
                const priceStr = String(cd.price).trim();
                let customFee = 0;
                let formula = '';

                if (priceStr.includes('%')) {
                    const percentMatch = priceStr.match(/([+-]?\d+\.?\d*)%/);
                    if (percentMatch) {
                        const percent = parseFloat(percentMatch[1]);
                        customFee = totalPrice * (percent / 100);
                        formula = `${Math.round(totalPrice).toLocaleString('vi-VN')} × ${percent}%`;
                    }
                } else {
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
    }, [calculateDuration, getPricingUnitLabel, materialAdjustments, materialPreview, selectedCinemaSlot?.ticketPrice, selectedModuleCode, selectedPricingStrategy, watchedCinemaTicketCount]);

    /** Chuẩn hoá field audit từ API (camelCase hoặc snake_case) */
    const normalizeBookingAudit = useCallback((booking) => {
        if (!booking || typeof booking !== 'object') return booking;
        return {
            ...booking,
            createdByDisplayName: booking.createdByDisplayName ?? booking.created_by_display_name ?? null,
            cancelledByDisplayName: booking.cancelledByDisplayName ?? booking.cancelled_by_display_name ?? null,
            cancelledAt: booking.cancelledAt ?? booking.cancelled_at ?? null,
            cancellationReason: booking.cancellationReason ?? booking.cancellation_reason ?? null,
        };
    }, []);

    const mapBookingsWithResource = useCallback((bookingsRes, resourcesRes) => {
        return (bookingsRes || []).map((booking) => {
            const b = normalizeBookingAudit(booking);
            const resource = (resourcesRes || []).find(r => r.id === b.resourceId);
            return {
                ...b,
                resourceName: resource?.name || b.resourceName || 'Không xác định',
                resourceBasePrice: resource?.basePrice || b.resourceBasePrice || 0,
                resourceType: resource?.type || b.resourceType || ''
            };
        });
    }, [normalizeBookingAudit]);

    const updateStatsFromBookings = useCallback((bookingsData) => {
        const total = bookingsData?.length || 0;
        const confirmed = bookingsData?.filter(b => b.status === 'CONFIRMED')?.length || 0;
        const pending = bookingsData?.filter(b => b.status === 'PENDING')?.length || 0;
        const cancelled = bookingsData?.filter(b => b.status === 'CANCELLED')?.length || 0;
        setStats({ total, confirmed, pending, cancelled });
    }, []);

    const fetchCatalogData = useCallback(async () => {
        let loadedResources = [];
        let loadedCombos = [];
        let loadedResourceTypes = [];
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
            loadedCombos = Array.isArray(combosResult.value) ? combosResult.value : [];
            setCombos(loadedCombos);
        } else {
            message.warning('Tải combo chậm, đã chuyển sang chế độ tối giản.');
        }

        if (resourceTypesResult.status === 'fulfilled') {
            loadedResourceTypes = Array.isArray(resourceTypesResult.value) ? resourceTypesResult.value : [];
            setResourceTypes(loadedResourceTypes);
        } else {
            message.warning('Không tải được metadata loại tài nguyên, một số logic mô-đun có thể bị giới hạn.');
        }

        return {
            resources: loadedResources,
            combos: loadedCombos,
            resourceTypes: loadedResourceTypes,
        };
    }, []);

    const fetchBookingsData = useCallback(async (silent = false, resourcesSource = null) => {
        if (!silent) setLoading(true);
        try {
            const bookingsRes = await bookingAPI.getAll();
            const resourcesForMap = Array.isArray(resourcesSource) ? resourcesSource : resourcesRef.current;
            const bookingsWithResource = mapBookingsWithResource(bookingsRes, resourcesForMap);
            setBookings(bookingsWithResource);
            updateStatsFromBookings(bookingsWithResource);
            writeBookingPageCache({
                resources: resourcesForMap,
                combos: combosRef.current,
                resourceTypes: resourceTypesRef.current,
                bookings: bookingsWithResource,
            });
            return bookingsWithResource;
        } catch (error) {
            if (!silent) {
                message.error('Không thể tải danh sách đặt lịch: ' + error.message);
            }
            return null;
        } finally {
            if (!silent) setLoading(false);
        }
    }, [mapBookingsWithResource, updateStatsFromBookings]);

    const applyBookingPageCache = useCallback((cacheData) => {
        const cachedResources = Array.isArray(cacheData?.resources) ? cacheData.resources : [];
        const cachedCombos = Array.isArray(cacheData?.combos) ? cacheData.combos : [];
        const cachedResourceTypes = Array.isArray(cacheData?.resourceTypes) ? cacheData.resourceTypes : [];
        const cachedBookings = Array.isArray(cacheData?.bookings) ? cacheData.bookings : [];

        setResources(cachedResources);
        setCombos(cachedCombos);
        setResourceTypes(cachedResourceTypes);
        setBookings(cachedBookings);
        updateStatsFromBookings(cachedBookings);

        resourcesRef.current = cachedResources;
        combosRef.current = cachedCombos;
        resourceTypesRef.current = cachedResourceTypes;
    }, [updateStatsFromBookings]);

    const fetchData = useCallback(async ({ preferCache = true, force = false } = {}) => {
        const cache = readBookingPageCache();
        const hasCache = Boolean(cache?.data);

        if (preferCache && hasCache) {
            applyBookingPageCache(cache.data);
        }

        const isCacheFresh = hasCache && (Date.now() - Number(cache.timestamp || 0) < BOOKING_PAGE_CACHE_TTL_MS);
        if (!force && isCacheFresh) {
            return;
        }

        const silentRefresh = preferCache && hasCache;
        if (!silentRefresh) setLoading(true);
        try {
            const catalog = await fetchCatalogData();
            const bookingsWithResource = await fetchBookingsData(true, catalog.resources || []);
            writeBookingPageCache({
                resources: catalog.resources || [],
                combos: catalog.combos || [],
                resourceTypes: catalog.resourceTypes || [],
                bookings: bookingsWithResource || [],
            });
        } finally {
            if (!silentRefresh) setLoading(false);
        }
    }, [applyBookingPageCache, fetchBookingsData, fetchCatalogData]);

    useEffect(() => {
        fetchData({ preferCache: true, force: false });
    }, [fetchData]);

    useEffect(() => {
        const onDomainSync = () => {
            fetchData({ preferCache: false, force: true });
        };
        window.addEventListener(BOOKING_DOMAIN_SYNC_EVENT, onDomainSync);
        return () => window.removeEventListener(BOOKING_DOMAIN_SYNC_EVENT, onDomainSync);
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
        combosRef.current = combos;
    }, [combos]);

    useEffect(() => {
        resourceTypesRef.current = resourceTypes;
    }, [resourceTypes]);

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

            const depositAmt = Number(merged.depositAmount || 0);
            if (!Number.isNaN(depositAmt) && depositAmt < 0) {
                message.error('Tiền cọc không được âm');
                setSubmitting(false);
                return;
            }
            if (!Number.isNaN(depositAmt) && Number(finalPrice || 0) > 0 && depositAmt > Number(finalPrice || 0)) {
                message.error('Tiền cọc không được vượt tổng thanh toán tạm tính');
                setSubmitting(false);
                return;
            }
            const bookingData = {
                customerName: merged.customerName,
                customerPhone: merged.customerPhone,
                customerEmail: merged.customerEmail,
                resourceId: merged.resourceId,
                startTime: dayjs(start).format('YYYY-MM-DDTHH:mm:ss'),
                endTime: dayjs(end).format('YYYY-MM-DDTHH:mm:ss'),
                pricingStrategy: String(merged.pricingStrategy || selectedPricingStrategy || selectedResource?.pricingStrategy || 'HOURLY').toUpperCase(),
                notes: merged.notes || '',
                decorators: decoratorsList,
                comboId: isSelectedComboEligible ? selectedCombo.id : null,
                moduleContext: hasModuleContext ? moduleContextPayload : null,
                depositAmount: depositAmt > 0 ? depositAmt : null,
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
            setSelectedPricingStrategy(null);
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
            dispatchBookingDomainSync({ reason: 'booking-created' });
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
     * Mở xem hóa đơn cho 1 booking
     */
    const openInvoiceForBooking = useCallback(async (bookingId) => {
        setInvoiceLoading(true);
        setInvoiceModalVisible(true);
        setCurrentInvoice(null);
        try {
            const inv = await invoiceAPI.getByBookingId(bookingId);
            setCurrentInvoice(inv);
        } catch {
            message.warning('Booking này chưa có hóa đơn. Hóa đơn được tạo khi booking được xác nhận.');
            setInvoiceModalVisible(false);
        } finally {
            setInvoiceLoading(false);
        }
    }, []);

    /** Mở từ Lịch tài nguyên / thông báo: chuyển tab Đặt lịch + modal chi tiết */
    const openBookingDetailById = useCallback(async (bookingId) => {
        if (!bookingId) return;
        const idStr = String(bookingId);
        const found = bookings.find((b) => String(b.id) === idStr);
        if (found) {
            setSelectedBooking(found);
            setDetailVisible(true);
            return;
        }
        try {
            const raw = await bookingAPI.getById(bookingId);
            if (!raw) {
                message.warning('Không tìm thấy đặt lịch.');
                return;
            }
            const mapped = mapBookingsWithResource([raw], resources);
            const b = mapped[0] || raw;
            setSelectedBooking(b);
            setDetailVisible(true);
        } catch {
            message.warning('Không tải được chi tiết đặt lịch.');
        }
    }, [bookings, resources, mapBookingsWithResource]);

    useEffect(() => {
        const handler = async (e) => {
            const id = e?.detail?.bookingId;
            if (id) await openBookingDetailById(id);
        };
        window.addEventListener(BOOKING_DETAIL_NAV_EVENT, handler);
        (async () => {
            try {
                const raw = sessionStorage.getItem(BOOKING_DETAIL_STORAGE_KEY);
                if (!raw) return;
                const p = JSON.parse(raw);
                if (p?.bookingId) {
                    await openBookingDetailById(p.bookingId);
                }
            } catch {
                // ignore
            } finally {
                try {
                    sessionStorage.removeItem(BOOKING_DETAIL_STORAGE_KEY);
                } catch {
                    // ignore
                }
            }
        })();
        return () => window.removeEventListener(BOOKING_DETAIL_NAV_EVENT, handler);
    }, [openBookingDetailById]);

    /**
     * Cancel single booking
     */
    const openCancelModal = useCallback(async (bookingOrId) => {
        const booking = typeof bookingOrId === 'object'
            ? bookingOrId
            : bookings.find(b => b.id === bookingOrId);
        if (!booking) return;

        setCancelTargetBooking(booking);
        setCancelReason('');
        setDepositOption('refund');
        setRetainDeposit(null);
        setRetainMode('amount');
        setRetainPercent(null);
        setCancelDepositOverride(null);
        setCancelModalVisible(true);

        // Nếu depositAmount trên booking = 0/null, thử lấy từ invoice (sync đáng tin cậy hơn)
        if (!Number(booking.depositAmount)) {
            try {
                const inv = await invoiceAPI.getByBookingId(booking.id);
                if (inv && Number(inv.depositAmount) > 0) {
                    // Ghi nhận override để hiển thị đúng trong modal
                    setCancelDepositOverride(Number(inv.depositAmount));
                    // Cũng cập nhật booking object để hiển thị đúng
                    setCancelTargetBooking(prev => ({ ...prev, depositAmount: Number(inv.depositAmount) }));
                }
            } catch (_) {
                // Không có invoice hoặc lỗi -> bỏ qua, người dùng nhập tay
            }
        }
    }, [bookings]);

    const handleConfirmCancel = useCallback(async () => {
        if (!cancelTargetBooking?.id) return;
        const dep = Number(cancelDepositOverride ?? cancelTargetBooking.depositAmount ?? 0);
        let actualRetain = null;
        if (dep > 0) {
            if (depositOption === 'keep') {
                actualRetain = dep;
            } else if (depositOption === 'partial') {
                if (retainMode === 'percent') {
                    const pct = Math.min(Math.max(Number(retainPercent || 0), 0), 99);
                    actualRetain = Math.round(dep * pct / 100);
                } else {
                    actualRetain = Number(retainDeposit || 0);
                }
            }
            // 'refund' → actualRetain = null (hoàn toàn bộ)
        }
        try {
            await bookingAPI.cancel(cancelTargetBooking.id, {
                reason: cancelReason || null,
                retainDeposit: actualRetain,
            });
            message.success('Đã hủy đơn đặt lịch');
            setCancelModalVisible(false);
            setCancelTargetBooking(null);
            if (selectedBooking?.id === cancelTargetBooking.id) {
                setDetailVisible(false);
                setSelectedBooking(null);
            }
            fetchBookingsData(true);
            dispatchBookingDomainSync({ reason: 'booking-cancelled', bookingId: cancelTargetBooking.id });
        } catch (error) {
            message.error(error?.message || 'Lỗi khi hủy');
        }
    }, [cancelTargetBooking, cancelReason, depositOption, retainDeposit, retainMode, retainPercent, cancelDepositOverride, fetchBookingsData, selectedBooking]);

    /**
     * Confirm single booking
     */
    const handleConfirm = useCallback(async (id) => {
        try {
            await bookingAPI.confirm(id);
            message.success('Đã xác nhận đơn đặt lịch');
            fetchBookingsData(true);
            dispatchBookingDomainSync({ reason: 'booking-confirmed', bookingId: id });
        } catch (error) {
            message.error('Lỗi khi xác nhận');
        }
    }, [fetchBookingsData]);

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
            dispatchBookingDomainSync({ reason: 'payment-stream-paid', bookingId: payload.bookingId });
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
                if (idx === 2) {
                    const dep = Number(form.getFieldValue('depositAmount') || 0);
                    const total = Number(finalPrice || 0);
                    const maxDepositAmount = Number(selectedResource?.dynamicAttributes?.maxDepositAmount || 0);
                    const maxDepositPercent = Number(selectedResource?.dynamicAttributes?.maxDepositPercent || 0);
                    let cap = total > 0 ? total : Number.MAX_SAFE_INTEGER;
                    if (maxDepositAmount > 0) {
                        cap = Math.min(cap, maxDepositAmount);
                    }
                    if (maxDepositPercent > 0 && total > 0) {
                        cap = Math.min(cap, (total * maxDepositPercent) / 100);
                    }

                    if (selectedCombo && !eligibleCombos.some(c => String(c?.id) === String(selectedCombo?.id))) {
                        throw new Error('Combo đã chọn không còn phù hợp. Vui lòng chọn lại combo trước khi sang bước xác nhận.');
                    }
                    if (dep > 0 && dep > cap) {
                        form.setFields([{ name: 'depositAmount', errors: [`Tiền cọc vượt mức cho phép (${Math.floor(cap).toLocaleString('vi-VN')}đ)`] }]);
                        throw new Error('Tiền cọc vượt mức cho phép, không thể chuyển bước.');
                    }
                }
            }
            setCurrentStep(targetStep);
        } catch (error) {
            message.error(error?.message || 'Vui lòng hoàn thành thông tin bắt buộc trước khi chuyển bước');
        }
    };


    /**
     * Complete booking - Hoàn thành booking (trigger trừ vật tư)
     */
    // Mở modal xác nhận vật tư trước khi hoàn thành
    const handleComplete = useCallback((bookingOrId) => {
        const booking = typeof bookingOrId === 'object'
            ? bookingOrId
            : bookings.find(b => b.id === bookingOrId);
        if (!booking) return;
        setMatConfirmBooking(booking);
        setMatConfirmVisible(true);
    }, [bookings]);

    // Thực sự hoàn thành sau khi đã xác nhận vật tư
    const handleConfirmComplete = useCallback(async (bookingId) => {
        try {
            await bookingAPI.complete(bookingId);
            message.success('Hoàn thành booking. Đang chuyển sang tab Hóa đơn để thanh toán...');
            setMatConfirmVisible(false);
            setMatConfirmBooking(null);

            await fetchBookingsData(true);
            dispatchBookingDomainSync({ reason: 'booking-completed' });
            setDetailVisible(false);
            setSelectedBooking(null);
            navigateToBillPayment(bookingId, true);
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
        const defaultStrategy = String(resource?.pricingStrategy || 'HOURLY').toUpperCase();
        setSelectedPricingStrategy(defaultStrategy);
        setMaterialAdjustments({});
        form.setFieldsValue({ resourceId, pricingStrategy: defaultStrategy });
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
        const combo = (combos || []).find(c => String(c?.id) === String(comboId))
            || eligibleCombos.find(c => String(c?.id) === String(comboId));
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

            if (currentStep === 2) {
                const dep = Number(form.getFieldValue('depositAmount') || 0);
                const total = Number(finalPrice || 0);
                const maxDepositAmount = Number(selectedResource?.dynamicAttributes?.maxDepositAmount || 0);
                const maxDepositPercent = Number(selectedResource?.dynamicAttributes?.maxDepositPercent || 0);
                let cap = total > 0 ? total : Number.MAX_SAFE_INTEGER;
                if (maxDepositAmount > 0) {
                    cap = Math.min(cap, maxDepositAmount);
                }
                if (maxDepositPercent > 0 && total > 0) {
                    cap = Math.min(cap, (total * maxDepositPercent) / 100);
                }

                if (selectedCombo && !eligibleCombos.some(c => String(c?.id) === String(selectedCombo?.id))) {
                    throw new Error('Combo đã chọn không còn phù hợp, vui lòng chọn lại trước khi tiếp tục.');
                }

                if (dep > 0 && dep > cap) {
                    form.setFields([{ name: 'depositAmount', errors: [`Tiền cọc vượt mức cho phép (${Math.floor(cap).toLocaleString('vi-VN')}đ)`] }]);
                    throw new Error('Tiền cọc vượt mức cho phép, vui lòng chỉnh lại để qua bước xác nhận.');
                }
            }
            setCurrentStep((prev) => prev + 1);
        } catch (error) {
            message.error(error?.message || 'Vui lòng điền đầy đủ thông tin!');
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
        setSelectedResource(null);
        setSelectedPricingStrategy(null);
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

    /**
     * Close create booking modal
     */
    const closeModal = () => {
        setModalVisible(false);
        setCurrentStep(0);
        form.resetFields();
        setSelectedResource(null);
        setSelectedPricingStrategy(null);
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

    const columns = useMemo(() => {
        const cols = [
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
        ];
        cols.push({
            title: 'Người tạo',
            key: 'createdByStaff',
            width: 140,
            ellipsis: true,
            render: (_, record) => (
                record.createdByDisplayName
                    ? <Tag color="blue">{record.createdByDisplayName}</Tag>
                    : <Text type="secondary">—</Text>
            ),
        });
        cols.push({
            title: 'Người hủy',
            key: 'cancelledByStaff',
            width: 130,
            ellipsis: true,
            render: (_, record) => (
                record.status === 'CANCELLED'
                    ? (record.cancelledByDisplayName
                        ? <Tag color="red">{record.cancelledByDisplayName}</Tag>
                        : <Text type="secondary">—</Text>)
                    : <Text type="secondary">—</Text>
            ),
        });
        cols.push({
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
                    <Button
                        type="link"
                        icon={<AuditOutlined />}
                        onClick={() => openInvoiceForBooking(record.id)}
                        title="Xem hóa đơn"
                    >
                        Hóa đơn
                    </Button>
                </Space>
            ),
        });
        return cols;
    }, [showDetail, openInvoiceForBooking]);

    const shouldShowPaymentRedirect = useMemo(() => {
        if (!selectedBooking) return false;
        const status = selectedBooking.status;
        const paymentStatus = String(selectedBooking.paymentStatus || '').toUpperCase();
        const remaining = Number(selectedBooking.remainingAmount ?? 0);
        if (status === 'CANCELLED') return false;
        if (paymentStatus === 'PAID') return false;
        if (remaining <= 0) return false;
        return ['CONFIRMED', 'COMPLETED'].includes(status);
    }, [selectedBooking]);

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
                        label="Chính sách tính giá"
                        name="pricingStrategy"
                        rules={[{ required: true, message: 'Vui lòng chọn chính sách tính giá!' }]}
                    >
                        <Select
                            placeholder="Chọn chính sách tính giá cho booking này"
                            disabled={!selectedResource}
                            onChange={(value) => setSelectedPricingStrategy(String(value || '').toUpperCase())}
                            options={pricingStrategyOptions.map((item) => ({
                                value: item.value,
                                label: `${item.label}${item.disabled ? ' (chưa sẵn sàng)' : ''}`,
                                disabled: item.disabled,
                            }))}
                        />
                    </Form.Item>
                    {selectedPricingStrategy && (
                        <Alert
                            type="info"
                            showIcon
                            style={{ marginBottom: 16 }}
                            message={`Đang áp dụng: ${pricingStrategyMeta[selectedPricingStrategy]?.label || selectedPricingStrategy}`}
                            description={pricingStrategyMeta[selectedPricingStrategy]?.hint || 'Giá và điều kiện combo sẽ được tính theo lựa chọn này.'}
                        />
                    )}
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
                            disabled={selectedModuleCode === 'CINEMA_MODULE' && displaySuggestedSlots.length > 0}
                            disabledDate={(current) => {
                                // Không cho chọn ngày quá khứ (trước hôm nay)
                                if (!current) return false;
                                if (current < dayjs().startOf('day')) return true;
                                return isDayFullyLockedForStart(current);
                            }}
                            disabledTime={(current) => {
                                const selectedDate = current ? dayjs(current) : dayjs();
                                const lockMap = buildStartPickerLockMapCached(selectedDate);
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
                            disabled={selectedModuleCode === 'CINEMA_MODULE' && displaySuggestedSlots.length > 0}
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
                                const lockMap = buildEndPickerLockMapCached(selectedDate);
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
                    {(effectiveSuggestedSlots.length > 0 || displaySuggestedSlots.length > 0) && (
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
                                    {displaySuggestedSlots.map((slot) => (
                                        <Button key={slot.key} size="small" onClick={() => applySuggestedSlot(slot)}>
                                            {slot.label}
                                        </Button>
                                    ))}
                                </Space>
                                {displaySuggestedSlots.length === 0 && (
                                    <Alert
                                        type="warning"
                                        showIcon
                                        message="Không còn khung giờ gợi ý khả dụng cho ngày đã chọn"
                                        description="Hệ thống đã tự ẩn các khung giờ quá khứ hoặc bị trùng lịch. Vui lòng đổi ngày hoặc chọn thủ công."
                                    />
                                )}
                                <Text type="secondary">
                                    {suggestedTimeSlots.length > 0
                                        ? 'Khung giờ do quản trị viên cấu hình cho tài nguyên này.'
                                        : 'Khung giờ gợi ý tự động dựa trên lịch sử đặt lịch phổ biến của tài nguyên.'}
                                </Text>
                                {availableSuggestedSlots.length < effectiveSuggestedSlots.length && (
                                    <Text type="secondary" style={{ fontSize: 12 }}>
                                        Đã ẩn {effectiveSuggestedSlots.length - availableSuggestedSlots.length} khung giờ không còn phù hợp (quá khứ/trùng lịch).
                                    </Text>
                                )}
                                {availableSuggestedSlots.length === 0 && displaySuggestedSlots.length > 0 && (
                                    <Text type="secondary" style={{ fontSize: 12 }}>
                                        Đang dùng gợi ý thông minh theo ngày hiện tại vì khung cấu hình gốc không còn phù hợp.
                                    </Text>
                                )}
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
                    </Card>

                    {/* Bill chi tiết phân theo section */}
                    {finalPrice > 0 && (() => {
                        const serviceItems = priceBreakdown.filter(i => !i.type || i.type === 'base');
                        const materialItems2 = priceBreakdown.filter(i => i.type === 'material');
                        const comboItems = priceBreakdown.filter(i => i.type === 'combo' || i.type === 'combo-invalid');
                        const surchargeItems = priceBreakdown.filter(i => i.type === 'surcharge' || i.type === 'custom');
                        const materialTotal = materialItems2.reduce((s, i) => s + (i.amount || 0), 0);
                        const surchargeTotal = surchargeItems.reduce((s, i) => s + (i.amount || 0), 0);
                        const comboTotal = comboItems.reduce((s, i) => s + (i.amount || 0), 0);
                        const serviceTotal = serviceItems.reduce((s, i) => s + (i.amount || 0), 0);

                        const BillSection = ({ label, color, bg, items, sectionTotal, showTotal }) => (
                            items.length > 0 ? (
                                <div style={{ marginBottom: 12 }}>
                                    <div style={{ background: bg, borderLeft: `3px solid ${color}`, padding: '4px 10px', marginBottom: 6, borderRadius: '0 4px 4px 0' }}>
                                        <Text strong style={{ color, fontSize: 12 }}>{label}</Text>
                                        {showTotal && sectionTotal !== 0 && (
                                            <span style={{ float: 'right', color, fontWeight: 700, fontSize: 12 }}>
                                                {sectionTotal >= 0 ? '+' : ''}{Math.round(sectionTotal).toLocaleString('vi-VN')}đ
                                            </span>
                                        )}
                                    </div>
                                    {items.map((item, idx) => (
                                        <Row key={idx} style={{ padding: '2px 10px', marginBottom: 2 }}>
                                            <Col span={14}><Text style={{ fontSize: 13 }}>{item.name}</Text></Col>
                                            <Col span={10} style={{ textAlign: 'right' }}>
                                                <Text strong style={{ fontSize: 13, color: item.amount < 0 ? '#ff4d4f' : undefined }}>
                                                    {item.amount >= 0 ? '+' : ''}{Math.round(item.amount || 0).toLocaleString('vi-VN')}đ
                                                </Text>
                                            </Col>
                                            {item.formula && (
                                                <Col span={24} style={{ fontSize: 11, color: '#aaa', paddingLeft: 0 }}>{item.formula}</Col>
                                            )}
                                        </Row>
                                    ))}
                                </div>
                            ) : null
                        );

                        return (
                            <Card
                                title={<span><DollarOutlined style={{ marginRight: 6, color: '#52c41a' }} /> Hóa đơn chi tiết</span>}
                                style={{ marginBottom: 16 }}
                                bodyStyle={{ padding: '12px 16px' }}
                            >
                                <BillSection label="Phí dịch vụ đặt lịch" color="#1677ff" bg="#e6f4ff" items={serviceItems} sectionTotal={serviceTotal} showTotal />
                                {materialItems2.length > 0 && (
                                    <BillSection label="Vật tư tiêu hao" color="#722ed1" bg="#f9f0ff" items={materialItems2} sectionTotal={materialTotal} showTotal />
                                )}
                                <BillSection label="Giảm giá / Combo" color="#f5222d" bg="#fff1f0" items={comboItems} sectionTotal={comboTotal} showTotal />
                                <BillSection label="Phụ phí" color="#fa8c16" bg="#fff7e6" items={surchargeItems} sectionTotal={surchargeTotal} showTotal />
                                <Divider style={{ margin: '8px 0' }} />
                                <Row>
                                    <Col span={12}><Text strong style={{ fontSize: 15 }}>Tổng thanh toán</Text></Col>
                                    <Col span={12} style={{ textAlign: 'right' }}>
                                        <Text strong style={{ fontSize: 20, color: '#52c41a' }}>
                                            {finalPrice?.toLocaleString('vi-VN')}đ
                                        </Text>
                                    </Col>
                                </Row>
                                {materialItems2.length > 0 && (
                                    <Row style={{ marginTop: 4 }}>
                                        <Col span={24}>
                                            <Text type="secondary" style={{ fontSize: 11 }}>
                                                Trong đó: Dịch vụ {Math.round(serviceTotal + comboTotal).toLocaleString('vi-VN')}đ
                                                &nbsp;|&nbsp; Vật tư {Math.round(materialTotal).toLocaleString('vi-VN')}đ
                                                {surchargeTotal !== 0 && <>&nbsp;|&nbsp; Phụ phí {Math.round(surchargeTotal).toLocaleString('vi-VN')}đ</>}
                                            </Text>
                                        </Col>
                                    </Row>
                                )}
                            </Card>
                        );
                    })()}

                    <Form.Item label="Gói Combo">
                        {bestComboSuggestion?.combo && (
                            <Alert
                                type="success"
                                showIcon
                                style={{ marginBottom: 10 }}
                                message={`Gợi ý tốt nhất: ${bestComboSuggestion.combo.name}`}
                                description={`Ước tính giảm ${Number(bestComboSuggestion.estimatedDiscount || 0).toLocaleString('vi-VN')}đ theo điều kiện hiện tại.`}
                            />
                        )}
                        <Select
                            placeholder="Chọn combo (tùy chọn)"
                            onChange={handleComboChange}
                            allowClear
                            value={selectedCombo?.id}
                            notFoundContent="Không có combo khả dụng cho điều kiện hiện tại"
                        >
                            {comboOptionDiagnostics.map(({ combo: c, applicable, reasonText, estimatedDiscount }) => (
                                <Option key={c.id} value={c.id} disabled={!applicable}>
                                    {bestComboSuggestion?.combo?.id === c.id ? '⭐ ' : ''}
                                    {c.name} - giảm {c.discountPercent || 0}%
                                    {Number(c.minBookingAmount || 0) > 0 ? ` | từ ${Number(c.minBookingAmount).toLocaleString('vi-VN')}đ` : ''}
                                    {Number(c.maxDiscountAmount || 0) > 0 ? ` (max ${Number(c.maxDiscountAmount).toLocaleString('vi-VN')}đ)` : ''}
                                    {applicable && Number(estimatedDiscount || 0) > 0 ? ` | ước giảm ${Number(estimatedDiscount).toLocaleString('vi-VN')}đ` : ''}
                                    {!applicable ? ` — Không áp dụng: ${reasonText}` : ''}
                                </Option>
                            ))
                            }
                        </Select>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            Khả dụng: {comboOptionDiagnostics.filter((item) => item.applicable).length}/{comboOptionDiagnostics.length} combo.
                            Combo không phù hợp sẽ hiển thị lý do và bị khóa chọn.
                        </Text>
                    </Form.Item>
                    {selectedCombo && (
                        <Card size="small" title={`Chi tiết combo: ${selectedCombo.name}`} style={{ marginBottom: 16 }}>
                            <Row gutter={[12, 8]}>
                                <Col span={12}>
                                    <Text strong>Giảm giá:</Text> {Number(selectedCombo.discountPercent || 0)}%
                                </Col>
                                <Col span={12}>
                                    <Text strong>Giảm tối đa:</Text> {Number(selectedCombo.maxDiscountAmount || 0) > 0 ? `${Number(selectedCombo.maxDiscountAmount).toLocaleString('vi-VN')}đ` : 'Không giới hạn'}
                                </Col>
                                <Col span={12}>
                                    <Text strong>Mức booking tối thiểu:</Text> {Number(selectedCombo.minBookingAmount || 0) > 0 ? `${Number(selectedCombo.minBookingAmount).toLocaleString('vi-VN')}đ` : 'Không yêu cầu'}
                                </Col>
                                <Col span={12}>
                                    <Text strong>Loại dịch vụ áp dụng:</Text> {(selectedCombo.applicableResourceTypes || []).length > 0 ? (selectedCombo.applicableResourceTypes || []).join(', ') : 'Tất cả'}
                                </Col>
                                {selectedComboRule && (
                                    <Col span={24}>
                                        <Alert
                                            type="info"
                                            showIcon
                                            message="Điều kiện áp dụng combo"
                                            description={(
                                                <Space wrap>
                                                    {Number(selectedComboRule.minDurationMinutes || 0) > 0 && <Tag color="blue">Tối thiểu {Number(selectedComboRule.minDurationMinutes)} phút</Tag>}
                                                    {Number(selectedComboRule.maxDurationMinutes || 0) > 0 && <Tag color="blue">Tối đa {Number(selectedComboRule.maxDurationMinutes)} phút</Tag>}
                                                    {Number(selectedComboRule.minQuantity || 0) > 0 && <Tag color="geekblue">SL tối thiểu {Number(selectedComboRule.minQuantity)}</Tag>}
                                                    {Number(selectedComboRule.maxQuantity || 0) > 0 && <Tag color="geekblue">SL tối đa {Number(selectedComboRule.maxQuantity)}</Tag>}
                                                    {selectedComboRule.validFrom && <Tag color="purple">Từ {dayjs(selectedComboRule.validFrom).format('DD/MM/YYYY')}</Tag>}
                                                    {selectedComboRule.validTo && <Tag color="purple">Đến {dayjs(selectedComboRule.validTo).format('DD/MM/YYYY')}</Tag>}
                                                </Space>
                                            )}
                                        />
                                    </Col>
                                )}
                                <Col span={24}>
                                    <Text strong>Thành phần combo:</Text>
                                    <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                                        {selectedComboChildItems.length > 0
                                            ? selectedComboChildItems.map((item, idx) => (
                                                <Tag key={`${item.itemId || item.id || idx}-${idx}`} color={String(item.itemType || '').toUpperCase() === 'COMBO' ? 'blue' : 'green'}>
                                                    {item.name || 'Item'}{Number(item.price || 0) > 0 ? ` · ${Number(item.price).toLocaleString('vi-VN')}đ` : ''}
                                                </Tag>
                                            ))
                                            : <Text type="secondary">Combo này không có thành phần chi tiết.</Text>}
                                    </div>
                                </Col>
                            </Row>
                        </Card>
                    )}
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

                    {/* Cọc */}
                    <Form.Item
                        label={
                            <span>
                                Tiền cọc
                                <Text type="secondary" style={{ fontSize: 11, marginLeft: 6, fontWeight: 400 }}>
                                    (tùy chọn – sẽ trừ vào hóa đơn cuối)
                                </Text>
                            </span>
                        }
                        name="depositAmount"
                        rules={[
                            {
                                validator: (_, value) => {
                                    if (value === null || value === undefined || value === '') return Promise.resolve();
                                    const amount = Number(value);
                                    if (Number.isNaN(amount)) {
                                        return Promise.reject(new Error('Tiền cọc không hợp lệ'));
                                    }
                                    if (amount < 0) {
                                        return Promise.reject(new Error('Tiền cọc không được âm'));
                                    }
                                    if (Number(finalPrice || 0) > 0 && amount > Number(finalPrice || 0)) {
                                        return Promise.reject(new Error('Tiền cọc không được vượt tổng thanh toán tạm tính'));
                                    }
                                    return Promise.resolve();
                                }
                            }
                        ]}
                    >
                        <InputNumber
                            style={{ width: '100%' }}
                            min={0}
                            stringMode
                            formatter={(value) => {
                                const normalized = String(value ?? '').replace(/[^\d]/g, '');
                                if (!normalized) return '';
                                return Number(normalized).toLocaleString('vi-VN');
                            }}
                            parser={(value) => String(value ?? '').replace(/[^\d]/g, '')}
                            addonAfter="đ"
                            placeholder="Để trống nếu không thu cọc"
                        />
                    </Form.Item>
                    <Form.Item noStyle shouldUpdate>
                        {() => {
                            const dep = Number(form.getFieldValue('depositAmount') || 0);
                            const total = Number(finalPrice || 0);
                            const maxDepositAmount = Number(selectedResource?.dynamicAttributes?.maxDepositAmount || 0);
                            const maxDepositPercent = Number(selectedResource?.dynamicAttributes?.maxDepositPercent || 0);
                            let cap = total > 0 ? total : 0;
                            if (maxDepositAmount > 0) {
                                cap = cap > 0 ? Math.min(cap, maxDepositAmount) : maxDepositAmount;
                            }
                            if (maxDepositPercent > 0 && total > 0) {
                                cap = Math.min(cap, (total * maxDepositPercent) / 100);
                            }
                            if (dep === 0) {
                                return (
                                    <div style={{ background: '#fafafa', border: '1px solid #f0f0f0', borderRadius: 8, padding: '8px 12px', marginBottom: 12 }}>
                                        <Text type="secondary" style={{ fontSize: 12 }}>
                                            Đang chọn <strong>không thu cọc</strong>. Bạn có thể để trống hoặc nhập 0.
                                        </Text>
                                        {cap > 0 && (
                                            <div>
                                                <Text type="secondary" style={{ fontSize: 12 }}>
                                                    Mức cọc tối đa hiện tại: <strong>{Math.floor(cap).toLocaleString('vi-VN')}đ</strong>.
                                                </Text>
                                            </div>
                                        )}
                                    </div>
                                );
                            }
                            if (dep < 0 || total <= 0) return null;
                            return (
                                <div style={{ background: '#e6f4ff', border: '1px solid #91caff', borderRadius: 8, padding: '8px 12px', marginBottom: 12 }}>
                                    <Text style={{ fontSize: 12 }}>
                                        Cọc: <strong>{dep.toLocaleString('vi-VN')}đ</strong> — Còn lại cần thu: <strong style={{ color: '#1677ff' }}>{Math.max(total - dep, 0).toLocaleString('vi-VN')}đ</strong>
                                    </Text>
                                </div>
                            );
                        }}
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
                <Button icon={<ReloadOutlined />} onClick={() => fetchData({ preferCache: false, force: true })}>
                    Làm mới
                </Button>
                <Button icon={<DownloadOutlined />} onClick={handleExportCsv}>
                    Xuất CSV
                </Button>
                <Button icon={<PrinterOutlined />} onClick={handlePrintReport}>
                    In báo cáo
                </Button>
                {unreadPaymentNotificationCount > 0 && (
                    <Badge count={unreadPaymentNotificationCount} size="small">
                        <Button icon={<BellOutlined />} onClick={() => {
                            setPaymentNotifications(prev => prev.map(n => ({ ...n, read: true })));
                        }}>
                            Thông báo thanh toán
                        </Button>
                    </Badge>
                )}
                {isAdmin && (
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
                                        dispatchBookingDomainSync({ reason: 'bookings-deleted' });
                                    } catch (error) {
                                        message.error('Lỗi khi xóa: ' + error.message);
                                    }
                                }
                            });
                        }}
                    >
                        Xóa đã chọn ({selectedRowKeys.length})
                    </Button>
                )}
            </Space>

            {/* Table */}
            <Table
                className="booking-table-compact"
                rowSelection={isAdmin ? rowSelection : undefined}
                columns={columns}
                dataSource={filteredBookings}
                rowKey="id"
                loading={loading}
                pagination={{ pageSize: 10 }}
                scroll={{ x: 1320 }}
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
                        if (Object.prototype.hasOwnProperty.call(changedValues, 'pricingStrategy')) {
                            setSelectedPricingStrategy(String(changedValues.pricingStrategy || '').toUpperCase() || null);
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

                                        <Descriptions.Item label={<Text strong>Người tạo</Text>} span={2}>
                                            {selectedBooking.createdByDisplayName ? (
                                                <Tag color="blue">{selectedBooking.createdByDisplayName}</Tag>
                                            ) : (
                                                <Text type="secondary">Chưa ghi nhận</Text>
                                            )}
                                        </Descriptions.Item>

                                        {selectedBooking.status === 'CANCELLED' && (
                                            <>
                                                <Descriptions.Item label={<Text strong>Người hủy</Text>} span={2}>
                                                    {selectedBooking.cancelledByDisplayName ? (
                                                        <Tag color="red">{selectedBooking.cancelledByDisplayName}</Tag>
                                                    ) : (
                                                        <Text type="secondary">Chưa ghi nhận</Text>
                                                    )}
                                                </Descriptions.Item>
                                                {selectedBooking.cancelledAt && (
                                                    <Descriptions.Item label={<Text strong>Thời điểm hủy</Text>} span={2}>
                                                        <Text type="secondary">
                                                            <ClockCircleOutlined /> {dayjs(selectedBooking.cancelledAt).format('DD/MM/YYYY HH:mm')}
                                                        </Text>
                                                    </Descriptions.Item>
                                                )}
                                                {selectedBooking.cancellationReason && (
                                                    <Descriptions.Item label={<Text strong>Lý do hủy</Text>} span={2}>
                                                        <Text>{selectedBooking.cancellationReason}</Text>
                                                    </Descriptions.Item>
                                                )}
                                            </>
                                        )}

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
                                            <Tag color={selectedBooking.pricingStrategy === 'HOURLY' ? 'blue' : selectedBooking.pricingStrategy === 'DAILY' ? 'purple' : selectedBooking.pricingStrategy === 'SMART_FLEX' ? 'cyan' : 'gold'}>
                                                {selectedBooking.pricingStrategy === 'HOURLY'
                                                    ? 'Theo giờ'
                                                    : selectedBooking.pricingStrategy === 'DAILY'
                                                        ? 'Theo ngày'
                                                        : selectedBooking.pricingStrategy === 'SMART_FLEX'
                                                            ? 'Thông minh ngày/giờ'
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

                                        {/* Hóa đơn chi tiết theo section */}
                                        <Descriptions.Item label={<Text strong>Hóa đơn chi tiết</Text>} span={2}>
                                            {(() => {
                                                const decoratorNameMap = {
                                                    'VAT': 'Thuế VAT 10%', 'ServiceFee': 'Phí dịch vụ 5%',
                                                    'Service Fee': 'Phí dịch vụ 5%', 'PeakHour': 'Giờ cao điểm +20%',
                                                    'Peak Hour': 'Giờ cao điểm +20%', 'Holiday': 'Ngày lễ +30%'
                                                };
                                                const allDecorators = selectedBooking.decorators || [];
                                                const materialLines = allDecorators.filter(d => d.startsWith('Vật tư -'));
                                                const otherLines = allDecorators.filter(d => !d.startsWith('Vật tư -'));
                                                const baseBookingFee = Number(selectedBooking.baseBookingFee || selectedBooking.resourceBasePrice || 0);
                                                const materialFee = Number(selectedBooking.materialFee || 0);

                                                const DecoratorRow = ({ d, bg, border, nameColor }) => {
                                                    const parts = d.split(': ');
                                                    let name = parts[0];
                                                    const value = parts.slice(1).join(': ');
                                                    name = decoratorNameMap[name] || name;
                                                    return (
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', background: bg, borderRadius: 4, border: `1px solid ${border}`, marginBottom: 4 }}>
                                                            <Text style={{ fontSize: 13, color: nameColor }}>{name}</Text>
                                                            <Text strong style={{ fontSize: 13 }}>{value}</Text>
                                                        </div>
                                                    );
                                                };

                                                return (
                                                    <div style={{ width: '100%' }}>
                                                        {/* Phí đặt lịch cơ bản */}
                                                        {baseBookingFee > 0 && (
                                                            <div style={{ marginBottom: 8 }}>
                                                                <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4, fontWeight: 600, color: '#1677ff' }}>PHÍ DỊCH VỤ ĐẶT LỊCH</Text>
                                                                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 10px', background: '#e6f4ff', borderRadius: 4, border: '1px solid #91caff' }}>
                                                                    <Text style={{ fontSize: 13 }}>Phí dịch vụ cơ bản</Text>
                                                                    <Text strong style={{ fontSize: 13 }}>+{baseBookingFee.toLocaleString('vi-VN')}đ</Text>
                                                                </div>
                                                            </div>
                                                        )}
                                                        {/* Vật tư */}
                                                        {materialLines.length > 0 && (
                                                            <div style={{ marginBottom: 8 }}>
                                                                <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4, fontWeight: 600, color: '#722ed1' }}>VẬT TƯ TIÊU HAO</Text>
                                                                {materialLines.map((d, i) => <DecoratorRow key={i} d={d.replace('Vật tư - ', '')} bg="#f9f0ff" border="#d3adf7" nameColor="#722ed1" />)}
                                                                <div style={{ textAlign: 'right', paddingRight: 10, fontSize: 12, color: '#722ed1' }}>
                                                                    Tổng vật tư: <strong>+{materialFee.toLocaleString('vi-VN')}đ</strong>
                                                                </div>
                                                            </div>
                                                        )}
                                                        {/* Giảm giá + phụ phí */}
                                                        {otherLines.length > 0 && (
                                                            <div style={{ marginBottom: 8 }}>
                                                                <Text type="secondary" style={{ fontSize: 11, display: 'block', marginBottom: 4, fontWeight: 600, color: '#fa8c16' }}>PHỤ PHÍ / GIẢM GIÁ</Text>
                                                                {otherLines.map((d, i) => <DecoratorRow key={i} d={d} bg="#fff7e6" border="#ffd591" nameColor="#d46b08" />)}
                                                            </div>
                                                        )}
                                                        {allDecorators.length === 0 && baseBookingFee === 0 && (
                                                            <Text type="secondary" italic>Không có chi tiết hóa đơn</Text>
                                                        )}
                                                        <Divider style={{ margin: '8px 0' }} />
                                                        {/* Tổng */}
                                                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', background: '#f6ffed', borderRadius: 6, border: '2px solid #52c41a' }}>
                                                            <Text strong style={{ fontSize: 15 }}>Tổng thanh toán</Text>
                                                            <Text strong style={{ fontSize: 20, color: '#52c41a' }}>
                                                                {selectedBooking.totalPrice?.toLocaleString('vi-VN')}đ
                                                            </Text>
                                                        </div>
                                                        {materialFee > 0 && (
                                                            <Text type="secondary" style={{ fontSize: 11, marginTop: 4, display: 'block' }}>
                                                                Dịch vụ: {baseBookingFee.toLocaleString('vi-VN')}đ
                                                                &nbsp;|&nbsp; Vật tư: {materialFee.toLocaleString('vi-VN')}đ
                                                            </Text>
                                                        )}
                                                    </div>
                                                );
                                            })()}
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
                                                            selectedBooking.status === 'CANCELLED' ? <CloseCircleOutlined /> :
                                                                selectedBooking.status === 'COMPLETED' ? <FileDoneOutlined /> : null
                                                }
                                                color={BOOKING_STATUS_COLOR[selectedBooking.status] || 'default'}
                                                style={{ fontSize: '14px', padding: '4px 12px' }}
                                            >
                                                {BOOKING_STATUS_TEXT[selectedBooking.status] || selectedBooking.status}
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
                                        <Alert
                                            type="info"
                                            showIcon
                                            message="Luồng xử lý chuẩn"
                                            description={
                                                <div>
                                                    <div>1) <strong>Xác nhận</strong>: chốt lịch và giữ chỗ tài nguyên.</div>
                                                    <div>2) <strong>Hoàn thành</strong>: chốt vật tư sử dụng, xuất hóa đơn chính thức.</div>
                                                    <div>3) <strong>Thanh toán</strong>: thực hiện ở màn Hóa đơn (VNPay/QR/Tiền mặt).</div>
                                                    <div>4) <strong>Hủy</strong>: xử lý hoàn/giữ cọc theo lựa chọn trong popup hủy.</div>
                                                </div>
                                            }
                                        />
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
                                        {selectedBooking.paymentStatus !== 'PAID' && (
                                            <Alert
                                                type="info"
                                                showIcon
                                                message="Thanh toán được xử lý tại trang Hóa đơn"
                                                description="Vào mục Hóa đơn, mở hóa đơn tương ứng và chọn 'Tạo thanh toán' (VNPay, QR hoặc Tiền mặt)."
                                            />
                                        )}
                                        <Space>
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
                                                disabled={!['PENDING', 'CONFIRMED'].includes(selectedBooking.status)}
                                                onClick={() => openCancelModal(selectedBooking)}
                                            >
                                                Hủy đặt lịch
                                            </Button>
                                            {shouldShowPaymentRedirect && (
                                                <Button
                                                    type="default"
                                                    icon={<AuditOutlined />}
                                                    onClick={() => {
                                                        setDetailVisible(false);
                                                        navigateToBillPayment(selectedBooking.id, true);
                                                    }}
                                                >
                                                    Mở hóa đơn để thanh toán
                                                </Button>
                                            )}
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

            {/* Modal hủy đặt lịch */}
            <Modal
                title={<span><CloseCircleOutlined style={{ color: '#ff4d4f', marginRight: 8 }} />Hủy đặt lịch</span>}
                open={cancelModalVisible}
                onCancel={() => setCancelModalVisible(false)}
                onOk={handleConfirmCancel}
                okText="Xác nhận hủy"
                okButtonProps={{ danger: true }}
                cancelText="Không hủy"
                width="min(480px, 95vw)"
            >
                {cancelTargetBooking && (
                    <Space direction="vertical" style={{ width: '100%' }} size={14}>
                        <Alert
                            type="warning" showIcon
                            message={`Đặt lịch #${cancelTargetBooking.id?.slice(0, 8)}… – ${cancelTargetBooking.customerName}`}
                            description={`Tổng tiền: ${Number(cancelTargetBooking.totalPrice || 0).toLocaleString('vi-VN')}đ · Cọc thỏa thuận: ${Number(cancelTargetBooking.depositAmount || 0).toLocaleString('vi-VN')}đ`}
                        />

                        <div>
                            <Text strong>Lý do hủy</Text>
                            <Input.TextArea
                                style={{ marginTop: 6 }}
                                rows={2}
                                value={cancelReason}
                                onChange={e => setCancelReason(e.target.value)}
                                placeholder="Nhập lý do hủy (sẽ ghi vào hóa đơn)..."
                            />
                        </div>

                        {(() => {
                            const hasDeposit = Number(cancelTargetBooking?.depositAmount ?? 0) > 0;
                            const dep = Number(cancelDepositOverride ?? cancelTargetBooking?.depositAmount ?? 0);
                            const partialVal = depositOption === 'partial'
                                ? (retainMode === 'percent'
                                    ? Math.round(dep * Math.min(Math.max(Number(retainPercent || 0), 0), 99) / 100)
                                    : Number(retainDeposit || 0))
                                : 0;
                            const retained =
                                depositOption === 'keep' ? dep :
                                    depositOption === 'partial' ? partialVal : 0;
                            const refunded = Math.max(dep - retained, 0);

                            return (
                                <div style={{ border: '1px solid #d9d9d9', borderRadius: 8, padding: '14px 16px', background: '#fafafa' }}>
                                    <Space style={{ marginBottom: 10 }} align="center">
                                        <Text strong>Xử lý tiền cọc</Text>
                                        {dep > 0
                                            ? <Tag color="orange">{dep.toLocaleString('vi-VN')}đ</Tag>
                                            : <Tag color="default">Chưa có cọc</Tag>
                                        }
                                    </Space>

                                    {/* Nhập cọc thực tế nếu booking không có sẵn */}
                                    {!hasDeposit && (
                                        <div style={{ marginBottom: 12 }}>
                                            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                                                Booking này không ghi nhận cọc. Nhập số tiền đã thu thực tế (nếu có):
                                            </Text>
                                            <InputNumber
                                                style={{ width: '100%' }}
                                                min={0}
                                                value={cancelDepositOverride}
                                                onChange={v => { setCancelDepositOverride(v == null ? null : Number(v)); setRetainDeposit(null); setRetainPercent(null); }}
                                                formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                                parser={v => v.replace(/,/g, '')}
                                                addonAfter="đ"
                                                placeholder="0 = không thu cọc"
                                            />
                                        </div>
                                    )}

                                    <Radio.Group
                                        value={depositOption}
                                        onChange={e => {
                                            setDepositOption(e.target.value);
                                            setRetainDeposit(null);
                                        }}
                                        style={{ width: '100%' }}
                                    >
                                        <Space direction="vertical" style={{ width: '100%' }} size={8}>
                                            {/* Option 1: Hoàn toàn bộ */}
                                            <div style={{
                                                border: `2px solid ${depositOption === 'refund' ? '#1677ff' : '#d9d9d9'}`,
                                                borderRadius: 8, padding: '10px 14px',
                                                background: depositOption === 'refund' ? '#e6f4ff' : '#fff',
                                                cursor: 'pointer',
                                            }} onClick={() => { setDepositOption('refund'); setRetainDeposit(null); }}>
                                                <Radio value="refund">
                                                    <Text strong>Hoàn lại toàn bộ cho khách</Text>
                                                </Radio>
                                                <div style={{ paddingLeft: 24, marginTop: 2 }}>
                                                    <Text type="secondary" style={{ fontSize: 12 }}>
                                                        Khách nhận lại: <strong style={{ color: '#1677ff' }}>{dep.toLocaleString('vi-VN')}đ</strong> · Hệ thống giữ: <strong>0đ</strong>
                                                    </Text>
                                                </div>
                                            </div>

                                            {/* Option 2: Giữ một phần */}
                                            <div style={{
                                                border: `2px solid ${depositOption === 'partial' ? '#fa8c16' : '#d9d9d9'}`,
                                                borderRadius: 8, padding: '10px 14px',
                                                background: depositOption === 'partial' ? '#fff7e6' : '#fff',
                                                cursor: 'pointer',
                                            }} onClick={() => { setDepositOption('partial'); setRetainDeposit(null); }}>
                                                <Radio value="partial">
                                                    <Text strong>Giữ một phần (phí hủy)</Text>
                                                </Radio>
                                                {depositOption === 'partial' && (
                                                    <div style={{ paddingLeft: 24, marginTop: 10 }}>
                                                        {/* Toggle nhập theo tiền / phần trăm */}
                                                        <Segmented
                                                            size="small"
                                                            options={[
                                                                { label: 'Nhập số tiền', value: 'amount' },
                                                                { label: 'Nhập %', value: 'percent' },
                                                            ]}
                                                            value={retainMode}
                                                            onChange={v => { setRetainMode(v); setRetainDeposit(null); setRetainPercent(null); }}
                                                            style={{ marginBottom: 8 }}
                                                        />

                                                        {retainMode === 'amount' ? (
                                                            <InputNumber
                                                                style={{ width: '100%' }}
                                                                min={1}
                                                                max={dep - 1}
                                                                value={retainDeposit}
                                                                onChange={v => setRetainDeposit(Number(v || 0))}
                                                                formatter={v => `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                                                parser={v => v.replace(/,/g, '')}
                                                                addonAfter="đ"
                                                                placeholder={`0 – ${(dep - 1).toLocaleString('vi-VN')}đ`}
                                                                autoFocus
                                                            />
                                                        ) : (
                                                            <InputNumber
                                                                style={{ width: '100%' }}
                                                                min={1}
                                                                max={99}
                                                                value={retainPercent}
                                                                onChange={v => setRetainPercent(Number(v || 0))}
                                                                addonAfter="%"
                                                                placeholder="1 – 99%"
                                                                autoFocus
                                                            />
                                                        )}

                                                        {partialVal > 0 && (
                                                            <div style={{ marginTop: 6, display: 'flex', gap: 16 }}>
                                                                <Text type="secondary" style={{ fontSize: 12 }}>
                                                                    Giữ lại: <strong style={{ color: '#fa8c16' }}>{partialVal.toLocaleString('vi-VN')}đ</strong>
                                                                    {retainMode === 'percent' && retainPercent > 0 && (
                                                                        <span style={{ color: '#888' }}> ({retainPercent}%)</span>
                                                                    )}
                                                                </Text>
                                                                <Text type="secondary" style={{ fontSize: 12 }}>
                                                                    Hoàn lại: <strong style={{ color: '#1677ff' }}>{Math.max(dep - partialVal, 0).toLocaleString('vi-VN')}đ</strong>
                                                                </Text>
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Option 3: Giữ toàn bộ */}
                                            <div style={{
                                                border: `2px solid ${depositOption === 'keep' ? '#ff4d4f' : '#d9d9d9'}`,
                                                borderRadius: 8, padding: '10px 14px',
                                                background: depositOption === 'keep' ? '#fff2f0' : '#fff',
                                                cursor: 'pointer',
                                            }} onClick={() => { setDepositOption('keep'); setRetainDeposit(null); }}>
                                                <Radio value="keep">
                                                    <Text strong>Giữ toàn bộ (phí hủy)</Text>
                                                </Radio>
                                                <div style={{ paddingLeft: 24, marginTop: 2 }}>
                                                    <Text type="secondary" style={{ fontSize: 12 }}>
                                                        Hệ thống giữ: <strong style={{ color: '#ff4d4f' }}>{dep.toLocaleString('vi-VN')}đ</strong> · Khách nhận lại: <strong>0đ</strong>
                                                    </Text>
                                                </div>
                                            </div>
                                        </Space>
                                    </Radio.Group>

                                    {/* Tổng kết */}
                                    <div style={{ marginTop: 12, borderTop: '1px solid #e8e8e8', paddingTop: 10, display: 'flex', justifyContent: 'space-between' }}>
                                        <div style={{ textAlign: 'center', flex: 1 }}>
                                            <div style={{ fontSize: 18, fontWeight: 700, color: '#ff4d4f' }}>{retained.toLocaleString('vi-VN')}đ</div>
                                            <Text type="secondary" style={{ fontSize: 11 }}>Giữ lại</Text>
                                        </div>
                                        <div style={{ width: 1, background: '#e8e8e8' }} />
                                        <div style={{ textAlign: 'center', flex: 1 }}>
                                            <div style={{ fontSize: 18, fontWeight: 700, color: '#1677ff' }}>{refunded.toLocaleString('vi-VN')}đ</div>
                                            <Text type="secondary" style={{ fontSize: 11 }}>Hoàn lại khách</Text>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                    </Space>
                )}
            </Modal>

            {/* Modal xác nhận vật tư trước khi hoàn thành booking */}
            {matConfirmBooking && (
                <MaterialConfirmModal
                    open={matConfirmVisible}
                    booking={matConfirmBooking}
                    resources={resources}
                    resourceTypes={resourceTypes}
                    onConfirmComplete={handleConfirmComplete}
                    onCancel={() => { setMatConfirmVisible(false); setMatConfirmBooking(null); }}
                />
            )}

            {/* Modal xem hóa đơn nhanh từ bảng booking */}
            <Modal
                open={invoiceModalVisible}
                onCancel={() => { setInvoiceModalVisible(false); setCurrentInvoice(null); }}
                width={720}
                title={
                    currentInvoice
                        ? <Space>
                            <AuditOutlined style={{ color: '#1677ff' }} />
                            <span style={{ fontWeight: 700 }}>{currentInvoice.invoiceNumber}</span>
                            <Tag color={
                                currentInvoice.status === 'PAID' ? 'success'
                                    : currentInvoice.status === 'ISSUED' ? 'warning'
                                        : currentInvoice.status === 'CANCELLED' ? 'error'
                                            : 'default'
                            }>
                                {currentInvoice.status === 'DRAFT' ? 'Ước tính'
                                    : currentInvoice.status === 'ISSUED' ? 'Chưa thanh toán'
                                        : currentInvoice.status === 'PAID' ? 'Đã thanh toán'
                                            : currentInvoice.status === 'CANCELLED' ? 'Đã hủy'
                                                : currentInvoice.status}
                            </Tag>
                        </Space>
                        : 'Hóa đơn'
                }
                styles={{ body: { padding: '16px 24px', maxHeight: '70vh', overflowY: 'auto' } }}
                footer={[
                    <Button key="close" onClick={() => { setInvoiceModalVisible(false); setCurrentInvoice(null); }}>
                        Đóng
                    </Button>,
                    currentInvoice?.status === 'ISSUED' && (
                        <Alert
                            key="payHint"
                            type="info"
                            showIcon={false}
                            banner
                            message="Vào trang Hóa đơn để tạo thanh toán"
                            style={{ flex: 1, textAlign: 'left', fontSize: 12 }}
                        />
                    ),
                ].filter(Boolean)}
            >
                {invoiceLoading ? (
                    <div style={{ textAlign: 'center', padding: 40 }}>Đang tải hóa đơn...</div>
                ) : currentInvoice ? (
                    <InvoiceView
                        invoice={currentInvoice}
                        booking={bookings.find(b => String(b.id) === String(currentInvoice.bookingId))}
                    />
                ) : null}
            </Modal>
        </div>
    );
}

/**
 * Component hiển thị hóa đơn rút gọn (dùng trong BookingManagement)
 */
function InvoiceView({ invoice, booking }) {
    if (!invoice) return null;
    const lineItems = invoice.lineItems || [];
    const fmtMoney = (v) => Number(v || 0).toLocaleString('vi-VN') + 'đ';
    const TYPE_COLOR = {
        SERVICE: '#1677ff', MATERIAL: '#722ed1', EXTRA: '#08979c',
        SURCHARGE: '#fa8c16', DISCOUNT: '#f5222d', DEPOSIT: '#13c2c2', PENALTY: '#a8071a',
    };
    const TYPE_LABEL = {
        SERVICE: 'Phí dịch vụ', MATERIAL: 'Vật tư (tự động)', EXTRA: 'Vật tư/DV ngoài',
        SURCHARGE: 'Phụ phí', DISCOUNT: 'Giảm giá', DEPOSIT: 'Tiền cọc', PENALTY: 'Phí hủy',
    };
    return (
        <div style={{ fontFamily: 'Arial, sans-serif' }}>
            {(booking?.createdByDisplayName || booking?.cancelledByDisplayName || invoice.lastHandledByDisplayName) && (
                <div style={{ marginBottom: 10, padding: '8px 12px', background: '#fafafa', borderRadius: 6, border: '1px solid #f0f0f0' }}>
                    <Space direction="vertical" size={4} style={{ width: '100%' }}>
                        {booking?.createdByDisplayName && (
                            <div><Text type="secondary" style={{ fontSize: 12 }}>Người tạo đặt lịch: </Text><Text strong style={{ fontSize: 12 }}>{booking.createdByDisplayName}</Text></div>
                        )}
                        {booking?.status === 'CANCELLED' && booking?.cancelledByDisplayName && (
                            <div><Text type="secondary" style={{ fontSize: 12 }}>Người hủy: </Text><Text strong style={{ fontSize: 12, color: '#cf1322' }}>{booking.cancelledByDisplayName}</Text></div>
                        )}
                        {booking?.status === 'CANCELLED' && booking?.cancelledAt && (
                            <div><Text type="secondary" style={{ fontSize: 12 }}>Hủy lúc: </Text><Text style={{ fontSize: 12 }}>{dayjs(booking.cancelledAt).format('DD/MM/YYYY HH:mm')}</Text></div>
                        )}
                        {invoice.lastHandledByDisplayName && (
                            <div><Text type="secondary" style={{ fontSize: 12 }}>Xử lý hóa đơn gần nhất: </Text><Text strong style={{ fontSize: 12 }}>{invoice.lastHandledByDisplayName}</Text></div>
                        )}
                    </Space>
                </div>
            )}
            <Row gutter={12} style={{ marginBottom: 12 }}>
                <Col span={12}>
                    <div style={{ background: '#f8f9fa', borderRadius: 6, padding: '8px 12px' }}>
                        <Text type="secondary" style={{ fontSize: 11 }}>Khách hàng</Text>
                        <div><Text strong>{invoice.customerName}</Text></div>
                        <div><Text style={{ fontSize: 12 }}>{invoice.customerPhone}</Text></div>
                    </div>
                </Col>
                <Col span={12}>
                    <div style={{ background: '#f8f9fa', borderRadius: 6, padding: '8px 12px' }}>
                        <Text type="secondary" style={{ fontSize: 11 }}>Dịch vụ</Text>
                        <div><Text strong>{invoice.resourceName}</Text></div>
                        <div><Text style={{ fontSize: 12 }}>
                            {invoice.startTime ? new Date(invoice.startTime).toLocaleString('vi-VN') : '-'}
                        </Text></div>
                    </div>
                </Col>
            </Row>
            <div style={{ border: '1px solid #f0f0f0', borderRadius: 6, overflow: 'hidden' }}>
                {lineItems.map((item, i) => {
                    const color = TYPE_COLOR[item.itemType] || '#666';
                    return (
                        <div key={i} style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            padding: '7px 12px', borderBottom: '1px solid #f5f5f5',
                            background: i % 2 === 0 ? '#fafafa' : '#fff',
                        }}>
                            <div>
                                <Tag color={color} style={{ fontSize: 10, marginRight: 6 }}>
                                    {TYPE_LABEL[item.itemType] || item.itemType}
                                </Tag>
                                <Text style={{ fontSize: 13 }}>{item.name}</Text>
                                {item.detail && <Text type="secondary" style={{ fontSize: 11, marginLeft: 6 }}>{item.detail}</Text>}
                            </div>
                            <Text strong style={{ color, fontSize: 13 }}>
                                {item.amountText || fmtMoney(item.subtotal)}
                            </Text>
                        </div>
                    );
                })}
                <div style={{ padding: '10px 12px', background: '#f0f5ff', display: 'flex', justifyContent: 'space-between' }}>
                    <Text strong style={{ fontSize: 15 }}>Tổng thanh toán</Text>
                    <Text strong style={{ fontSize: 18, color: '#52c41a' }}>{fmtMoney(invoice.totalAmount)}</Text>
                </div>
                {invoice.depositAmount > 0 && (
                    <div style={{ padding: '4px 12px 8px', display: 'flex', justifyContent: 'flex-end', gap: 20, background: '#f0f5ff' }}>
                        <Text style={{ fontSize: 12, color: '#888' }}>Đã cọc: <Text style={{ color: '#13c2c2', fontWeight: 600 }}>{fmtMoney(invoice.depositAmount)}</Text></Text>
                        <Text style={{ fontSize: 12, color: '#888' }}>Còn lại: <Text style={{ color: '#fa8c16', fontWeight: 600 }}>{fmtMoney(invoice.remainingAmount)}</Text></Text>
                    </div>
                )}
            </div>
            {invoice.notes && (
                <div style={{ marginTop: 8, background: '#fffbe6', padding: '6px 10px', borderRadius: 4 }}>
                    <Text style={{ fontSize: 12, color: '#d46b08' }}>Ghi chú: {invoice.notes}</Text>
                </div>
            )}
        </div>
    );
}

// =====================================================================
// MaterialConfirmModal – xác nhận vật tư trước khi hoàn thành booking
// =====================================================================

const API_BASE = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';
const toAssetUrl = (url) => {
    if (!url) return null;
    const s = String(url).trim().replace(/\\+/g, '/');
    if (/^https?:\/\//i.test(s)) return s;
    return `${API_BASE}${s.startsWith('/') ? '' : '/'}${s}`;
};

function MaterialConfirmModal({ open, booking, resources, resourceTypes, onConfirmComplete, onCancel }) {
    const [linkedMaterials, setLinkedMaterials] = useState([]);   // gắn với resource type
    const [standaloneMaterials, setStandaloneMaterials] = useState([]); // độc lập
    const [loading, setLoading] = useState(false);
    const [completing, setCompleting] = useState(false);

    // Trạng thái check/uncheck + qty cho từng vật tư
    const [linkedChecked, setLinkedChecked] = useState({});    // { matId: { checked, qty } }
    const [standaloneChecked, setStandaloneChecked] = useState({}); // { matId: { checked, qty } }

    useEffect(() => {
        if (!open || !booking) return;
        setLoading(true);

        // Tìm resource type ID từ resource
        const resource = resources.find(r => r.id === booking.resourceId);
        const resourceType = resourceTypes.find(rt => rt.code === resource?.type);

        Promise.all([
            // Vật tư gắn với loại tài nguyên
            resourceType?.id
                ? materialAPI.getByResourceType(resourceType.id).catch(() => [])
                : Promise.resolve([]),
            // Tất cả vật tư độc lập (không gắn resource type)
            materialAPI.getAll().catch(() => []),
        ]).then(([linked, all]) => {
            const activeLinked = (Array.isArray(linked) ? linked : []).filter(m => m.status !== 'INACTIVE');
            const standalone = (Array.isArray(all) ? all : [])
                .filter(m => !m.resourceTypeId && m.status !== 'INACTIVE');

            setLinkedMaterials(activeLinked);
            setStandaloneMaterials(standalone);

            // Khởi tạo trạng thái: linked materials mặc định checked, standalone bỏ checked
            const lc = {};
            activeLinked.forEach(m => { lc[m.id] = { checked: true, qty: m.quantityPerBooking || 1 }; });
            setLinkedChecked(lc);

            const sc = {};
            standalone.forEach(m => { sc[m.id] = { checked: false, qty: 1 }; });
            setStandaloneChecked(sc);
        }).finally(() => setLoading(false));
    }, [open, booking, resources, resourceTypes]);

    const handleLinkedCheck = (id, checked) =>
        setLinkedChecked(prev => ({ ...prev, [id]: { ...prev[id], checked } }));

    const handleLinkedQty = (id, qty) =>
        setLinkedChecked(prev => ({ ...prev, [id]: { ...prev[id], qty } }));

    const handleStandaloneCheck = (id, checked) =>
        setStandaloneChecked(prev => ({ ...prev, [id]: { ...prev[id], checked } }));

    const handleStandaloneQty = (id, qty) =>
        setStandaloneChecked(prev => ({ ...prev, [id]: { ...prev[id], qty } }));

    const handleConfirm = async () => {
        setCompleting(true);
        try {
            // Thêm vật tư gắn tài nguyên được xác nhận vào hóa đơn để hiển thị chi tiết
            const linkedToAdd = linkedMaterials.filter(m => linkedChecked[m.id]?.checked);
            for (const mat of linkedToAdd) {
                const qty = linkedChecked[mat.id]?.qty || 1;
                await invoiceAPI.addExtraItem(booking.id, {
                    itemType: 'EXTRA',
                    name: `[VT tài nguyên] ${mat.name}`,
                    quantity: qty,
                    unit: mat.unit || 'cái',
                    unitPrice: Number(mat.unitPrice || 0),
                    notes: 'Vật tư xác nhận khi hoàn thành (từ loại tài nguyên)',
                });
            }

            // Thêm vật tư độc lập được chọn vào hóa đơn
            const toAdd = standaloneMaterials.filter(m => standaloneChecked[m.id]?.checked);
            for (const mat of toAdd) {
                const qty = standaloneChecked[mat.id]?.qty || 1;
                await invoiceAPI.addExtraItem(booking.id, {
                    itemType: 'EXTRA',
                    name: `[VT bổ sung] ${mat.name}`,
                    quantity: qty,
                    unit: mat.unit || 'cái',
                    unitPrice: Number(mat.unitPrice || 0),
                    notes: 'Vật tư xác nhận khi hoàn thành',
                });
            }
            // Hoàn thành booking
            await onConfirmComplete(booking.id);
        } catch (e) {
            message.error('Lỗi: ' + (e.message || ''));
        } finally {
            setCompleting(false);
        }
    };

    // Tính tổng vật tư sẽ tính vào bill
    const linkedTotal = linkedMaterials
        .filter(m => linkedChecked[m.id]?.checked)
        .reduce((s, m) => s + Number(m.unitPrice || 0) * (linkedChecked[m.id]?.qty || 1), 0);
    const standaloneTotal = standaloneMaterials
        .filter(m => standaloneChecked[m.id]?.checked)
        .reduce((s, m) => s + Number(m.unitPrice || 0) * (standaloneChecked[m.id]?.qty || 1), 0);
    const grandTotal = linkedTotal + standaloneTotal;

    const MatRow = ({ mat, state, onCheck, onQty }) => {
        const imgSrc = toAssetUrl(mat.imageUrl);
        return (
            <div style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0',
                borderBottom: '1px solid #f0f0f0', opacity: state?.checked ? 1 : 0.45,
            }}>
                {/* Ảnh */}
                <div style={{
                    width: 44, height: 44, borderRadius: 6, overflow: 'hidden',
                    background: '#f5f5f5', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                    {imgSrc
                        ? <img src={imgSrc} alt={mat.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        : <span style={{ fontSize: 18, color: '#ccc' }}>?</span>
                    }
                </div>
                {/* Checkbox + tên */}
                <Checkbox
                    checked={!!state?.checked}
                    onChange={e => onCheck(mat.id, e.target.checked)}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {mat.name}
                    </div>
                    <div style={{ fontSize: 11, color: '#888' }}>
                        {Number(mat.unitPrice || 0).toLocaleString('vi-VN')}đ / {mat.unit || 'cái'}
                        {mat.deductionMode === 'CONFIRM_REQUIRED' && (
                            <Tag color="orange" style={{ marginLeft: 6, fontSize: 10 }}>Cần xác nhận</Tag>
                        )}
                        {mat.materialCategoryName && (
                            <Tag color="blue" style={{ marginLeft: 4, fontSize: 10 }}>{mat.materialCategoryName}</Tag>
                        )}
                    </div>
                </div>
                {/* Số lượng */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                    <Button size="small" onClick={() => onQty(mat.id, Math.max(1, (state?.qty || 1) - 1))} disabled={!state?.checked}>−</Button>
                    <InputNumber
                        size="small" min={1} value={state?.qty || 1}
                        onChange={v => onQty(mat.id, v || 1)}
                        style={{ width: 52 }} disabled={!state?.checked}
                    />
                    <Button size="small" onClick={() => onQty(mat.id, (state?.qty || 1) + 1)} disabled={!state?.checked}>+</Button>
                </div>
                {/* Thành tiền */}
                <div style={{ width: 90, textAlign: 'right', fontWeight: 600, color: state?.checked ? '#1677ff' : '#ccc', flexShrink: 0 }}>
                    {state?.checked
                        ? `+${(Number(mat.unitPrice || 0) * (state?.qty || 1)).toLocaleString('vi-VN')}đ`
                        : '—'}
                </div>
            </div>
        );
    };

    return (
        <Modal
            open={open}
            onCancel={onCancel}
            title="Xác nhận vật tư trước khi hoàn thành"
            width={680}
            okText="Xác nhận & Hoàn thành booking"
            cancelText="Hủy"
            onOk={handleConfirm}
            confirmLoading={completing}
            okButtonProps={{ type: 'primary' }}
        >
            {loading ? (
                <div style={{ textAlign: 'center', padding: 40 }}><Spin tip="Đang tải vật tư..." /></div>
            ) : (
                <div>
                    <Alert
                        type="info" showIcon style={{ marginBottom: 16 }}
                        message="Kiểm tra và xác nhận các vật tư đã sử dụng. Vật tư được chọn sẽ được ghi vào hóa đơn chính thức."
                    />

                    {/* Vật tư gắn với tài nguyên */}
                    {linkedMaterials.length > 0 ? (
                        <div style={{ marginBottom: 20 }}>
                            <div style={{
                                display: 'flex', alignItems: 'center', gap: 8,
                                background: '#e6f4ff', borderRadius: 8, padding: '8px 12px', marginBottom: 10
                            }}>
                                <Tag color="blue" style={{ margin: 0 }}>Tài nguyên</Tag>
                                <Typography.Text strong style={{ fontSize: 13 }}>
                                    Vật tư đi kèm với loại tài nguyên
                                </Typography.Text>
                                <Typography.Text type="secondary" style={{ fontSize: 12, marginLeft: 'auto' }}>
                                    Bỏ chọn nếu khách không sử dụng
                                </Typography.Text>
                            </div>
                            {linkedMaterials.map(mat => (
                                <MatRow
                                    key={mat.id} mat={mat}
                                    state={linkedChecked[mat.id]}
                                    onCheck={handleLinkedCheck}
                                    onQty={handleLinkedQty}
                                />
                            ))}
                        </div>
                    ) : (
                        <div style={{ color: '#aaa', fontSize: 13, marginBottom: 16 }}>
                            Không có vật tư nào gắn với loại tài nguyên này.
                        </div>
                    )}

                    {/* Vật tư độc lập */}
                    {standaloneMaterials.length > 0 && (
                        <div style={{ marginBottom: 20 }}>
                            <div style={{
                                display: 'flex', alignItems: 'center', gap: 8,
                                background: '#f6ffed', borderRadius: 8, padding: '8px 12px', marginBottom: 10
                            }}>
                                <Tag color="green" style={{ margin: 0 }}>Độc lập</Tag>
                                <Typography.Text strong style={{ fontSize: 13 }}>
                                    Vật tư độc lập / bán thêm
                                </Typography.Text>
                                <Typography.Text type="secondary" style={{ fontSize: 12, marginLeft: 'auto' }}>
                                    Chọn những gì khách đã dùng
                                </Typography.Text>
                            </div>
                            {standaloneMaterials.map(mat => (
                                <MatRow
                                    key={mat.id} mat={mat}
                                    state={standaloneChecked[mat.id]}
                                    onCheck={handleStandaloneCheck}
                                    onQty={handleStandaloneQty}
                                />
                            ))}
                        </div>
                    )}

                    {/* Tổng kết */}
                    <Divider style={{ margin: '12px 0' }} />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                        {linkedTotal > 0 && (
                            <Typography.Text style={{ fontSize: 13 }}>
                                Vật tư tài nguyên: <strong>{linkedTotal.toLocaleString('vi-VN')}đ</strong>
                            </Typography.Text>
                        )}
                        {standaloneTotal > 0 && (
                            <Typography.Text style={{ fontSize: 13 }}>
                                Vật tư bổ sung: <strong>{standaloneTotal.toLocaleString('vi-VN')}đ</strong>
                            </Typography.Text>
                        )}
                        <Typography.Text strong style={{ fontSize: 16, color: '#1677ff' }}>
                            Tổng vật tư: {grandTotal.toLocaleString('vi-VN')}đ
                        </Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                            Sẽ được cộng vào hóa đơn khi xác nhận hoàn thành
                        </Typography.Text>
                    </div>
                </div>
            )}
        </Modal>
    );
}

export default BookingManagement;

