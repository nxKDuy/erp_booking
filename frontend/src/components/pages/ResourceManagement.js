import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    Table, Button, Modal, Form, Input, InputNumber, Select, message,
    Space, Card, Tag, Popconfirm, Row, Col, Tooltip, Divider, Switch, Typography,
    Alert, AutoComplete, Upload, Image, Carousel
} from 'antd';
import {
    PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined,
    ReloadOutlined, ClockCircleOutlined, CalendarOutlined,
    SettingOutlined, MinusCircleOutlined, InfoCircleOutlined, UploadOutlined, PictureOutlined, DownloadOutlined, PrinterOutlined,
    ArrowLeftOutlined, ArrowRightOutlined, StarOutlined, SaveOutlined
} from '@ant-design/icons';
import { moduleAPI, resourceAPI, resourceTypeAPI, materialAPI, typeTemplateAPI } from '../../services/api';
import './ResourceManagement.css';

const { Option } = Select;
const { TextArea } = Input;
const { Text } = Typography;
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';
const DEFAULT_CUSTOM_UNIT_PRESETS = [
    { value: '30', label: 'Ca 30 phút', minutes: 30, unitLabel: 'ca 30 phút' },
    { value: '60', label: 'Ca 60 phút', minutes: 60, unitLabel: 'ca 60 phút' },
    { value: '90', label: 'Ca 90 phút', minutes: 90, unitLabel: 'ca 90 phút' },
    { value: '120', label: 'Ca 120 phút', minutes: 120, unitLabel: 'ca 120 phút' },
];

const toRecentTimestamp = (item) => {
    const value = item?.updatedAt || item?.modifiedAt || item?.createdAt || item?.lastUpdated;
    if (!value) return 0;
    const ts = new Date(value).getTime();
    return Number.isNaN(ts) ? 0 : ts;
};

const sortByRecentFirst = (items = []) => {
    return [...items].sort((left, right) => {
        const timeDiff = toRecentTimestamp(right) - toRecentTimestamp(left);
        if (timeDiff !== 0) return timeDiff;
        const rightId = Number(right?.id || 0);
        const leftId = Number(left?.id || 0);
        return rightId - leftId;
    });
};

const toAbsoluteAssetUrl = (url) => {
    if (!url) return null;
    const normalizedUrl = String(url).trim().replace(/\\+/g, '/');
    if (!normalizedUrl) return null;
    if (/^https?:\/\//i.test(normalizedUrl)) return normalizedUrl;
    const path = normalizedUrl.startsWith('/') ? normalizedUrl : `/${normalizedUrl}`;
    return `${API_BASE_URL}${path}`;
};

const getResourceGalleryUrls = (resource) => {
    const gallery = resource?.dynamicAttributes?.imageGallery;
    if (Array.isArray(gallery) && gallery.length > 0) {
        return gallery.filter(Boolean);
    }
    return resource?.imageUrl ? [resource.imageUrl] : [];
};

/**
 * Resource Management Component - Cải tiến UI/UX
 * - Schema thuộc tính động với UI thân thiện
 * - Gợi ý thông minh
 * - Validation đầy đủ
 */
const ResourceManagement = () => {
    const galleryCarouselRef = React.useRef(null);
    const [resources, setResources] = useState([]);
    const [resourceTypes, setResourceTypes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [typeModalVisible, setTypeModalVisible] = useState(false);
    const [editingResource, setEditingResource] = useState(null);
    const [editingType, setEditingType] = useState(null);
    const [form] = Form.useForm();
    const [typeForm] = Form.useForm();
    const [selectedType, setSelectedType] = useState(null);
    const [selectedStrategy, setSelectedStrategy] = useState('HOURLY');
    const [searchKeyword, setSearchKeyword] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [selectedRowKeys, setSelectedRowKeys] = useState([]);
    const [imageFileList, setImageFileList] = useState([]);
    const [uploadedImageUrl, setUploadedImageUrl] = useState('');
    const [uploadedGalleryUrls, setUploadedGalleryUrls] = useState([]);
    const [gallerySlideIndex, setGallerySlideIndex] = useState(0);
    const [moduleCatalog, setModuleCatalog] = useState([]);
    const [selectedModuleTemplate, setSelectedModuleTemplate] = useState(null);
    const [savingTemplate, setSavingTemplate] = useState(false);
    const [typeMaterialsPreview, setTypeMaterialsPreview] = useState([]);
    const [typeMaterialsLoading, setTypeMaterialsLoading] = useState(false);
    const [materialQuickModalVisible, setMaterialQuickModalVisible] = useState(false);
    const [editingQuickMaterial, setEditingQuickMaterial] = useState(null);
    const [materialQuickSubmitting, setMaterialQuickSubmitting] = useState(false);
    const [materialQuickForm] = Form.useForm();

    const setCoverImage = useCallback((url) => {
        const nextCover = url || '';
        setUploadedImageUrl(nextCover);
        form.setFieldValue('imageUrl', nextCover || null);
    }, [form]);

    const removeGalleryImage = useCallback((index) => {
        setUploadedGalleryUrls((prev) => {
            if (index < 0 || index >= prev.length) return prev;
            const removedUrl = prev[index];
            const next = prev.filter((_, i) => i !== index);
            const nextCover = next.includes(uploadedImageUrl) ? uploadedImageUrl : (next[0] || '');
            setCoverImage(nextCover);
            setGallerySlideIndex((current) => {
                if (next.length === 0) return 0;
                if (current > index) return current - 1;
                return Math.min(current, next.length - 1);
            });
            if (removedUrl === uploadedImageUrl) {
                form.setFieldValue('imageUrl', nextCover || null);
            }
            return next;
        });
    }, [form, setCoverImage, uploadedImageUrl]);

    const moveGalleryImage = useCallback((index, direction) => {
        setUploadedGalleryUrls((prev) => {
            const targetIndex = index + direction;
            if (index < 0 || index >= prev.length || targetIndex < 0 || targetIndex >= prev.length) {
                return prev;
            }
            const next = [...prev];
            const temp = next[index];
            next[index] = next[targetIndex];
            next[targetIndex] = temp;
            setGallerySlideIndex(targetIndex);
            return next;
        });
    }, []);

    const groupedTypeChips = useMemo(() => {
        const grouped = new Map();
        (resourceTypes || []).forEach((type) => {
            const normalizedName = String(type?.name || type?.code || '').trim().toLowerCase();
            const key = normalizedName || String(type?.code || '');
            if (!grouped.has(key)) {
                grouped.set(key, {
                    name: type?.name || type?.code,
                    icon: type?.icon,
                    color: type?.color || 'blue',
                    items: [],
                });
            }
            grouped.get(key).items.push(type);
        });

        return Array.from(grouped.values())
            .map((group) => ({
                ...group,
                resourceCount: resources.filter((resource) =>
                    group.items.some((type) => type.code === resource.type)
                ).length,
            }))
            .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    }, [resourceTypes, resources]);

    const resourceTypeOptions = useMemo(() => {
        const nameCountMap = new Map();
        (resourceTypes || []).forEach((type) => {
            const normalizedName = String(type?.name || type?.code || '').trim().toLowerCase();
            if (!normalizedName) return;
            nameCountMap.set(normalizedName, (nameCountMap.get(normalizedName) || 0) + 1);
        });

        return (resourceTypes || [])
            .slice()
            .sort((a, b) => {
                const domainCompare = String(a.domainGroup || '').localeCompare(String(b.domainGroup || ''));
                if (domainCompare !== 0) return domainCompare;
                return String(a.name || a.code || '').localeCompare(String(b.name || b.code || ''));
            })
            .map((type) => {
                const normalizedName = String(type?.name || type?.code || '').trim().toLowerCase();
                const duplicateCount = nameCountMap.get(normalizedName) || 1;
                const searchText = [
                    type.name,
                    type.code,
                    type.domainGroup,
                    type.moduleCode,
                ]
                    .filter(Boolean)
                    .join(' ')
                    .toLowerCase();

                return {
                    value: type.code,
                    searchText,
                    label: (
                        <Space direction="vertical" size={0} style={{ lineHeight: 1.2 }}>
                            <Space size={6}>
                                <span>{type.icon || '●'}</span>
                                <Text strong>{type.name || type.code}</Text>
                                {duplicateCount > 1 && <Tag color="gold">{duplicateCount} mã trùng tên</Tag>}
                            </Space>
                            <Text type="secondary" style={{ fontSize: 12 }}>
                                {type.code}
                                {type.moduleCode ? ` • ${type.moduleCode}` : ''}
                                {type.domainGroup ? ` • ${type.domainGroup}` : ''}
                            </Text>
                        </Space>
                    ),
                };
            });
    }, [resourceTypes]);

    // Gợi ý các loại input phổ biến
    const INPUT_TYPE_OPTIONS = [
        { value: 'text', label: 'Văn bản' },
        { value: 'number', label: 'Số' },
        { value: 'select', label: 'Danh sách chọn' },
        { value: 'boolean', label: 'Có/Không' },
        { value: 'textarea', label: 'Văn bản dài' },
    ];

    // Gợi ý tên trường phổ biến theo loại tài nguyên
    const FIELD_SUGGESTIONS = {
        SPORTS_FIELD: [
            { key: 'area', label: 'Diện tích (m²)', inputType: 'number' },
            { key: 'surface', label: 'Loại mặt sân', inputType: 'select', options: ['Cỏ nhân tạo', 'Cỏ tự nhiên', 'Xi măng', 'Đất nện'] },
            { key: 'hasLight', label: 'Có đèn chiếu sáng', inputType: 'boolean' },
            { key: 'capacity', label: 'Sức chứa (người)', inputType: 'number' },
        ],
        MEETING_ROOM: [
            { key: 'capacity', label: 'Sức chứa (người)', inputType: 'number' },
            { key: 'hasProjector', label: 'Có máy chiếu', inputType: 'boolean' },
            { key: 'hasAC', label: 'Có điều hòa', inputType: 'boolean' },
            { key: 'hasWhiteboard', label: 'Có bảng trắng', inputType: 'boolean' },
        ],
        SPA_ROOM: [
            { key: 'services', label: 'Dịch vụ', inputType: 'select', options: ['Massage', 'Xông hơi', 'Đắp mặt nạ', 'Tẩy tế bào chết'] },
            { key: 'duration', label: 'Thời lượng (phút)', inputType: 'number' },
            { key: 'hasPrivateBath', label: 'Có phòng tắm riêng', inputType: 'boolean' },
        ],
        HOTEL_ROOM: [
            { key: 'bedType', label: 'Loại giường', inputType: 'select', options: ['Đơn', 'Đôi', 'King', 'Queen'] },
            { key: 'view', label: 'View', inputType: 'select', options: ['Thành phố', 'Biển', 'Núi', 'Hồ bơi'] },
            { key: 'hasBalcony', label: 'Có ban công', inputType: 'boolean' },
            { key: 'area', label: 'Diện tích (m²)', inputType: 'number' },
        ],
        VEHICLE: [
            { key: 'brand', label: 'Hãng xe', inputType: 'text' },
            { key: 'seats', label: 'Số chỗ ngồi', inputType: 'number' },
            { key: 'transmission', label: 'Hộp số', inputType: 'select', options: ['Số tự động', 'Số sàn'] },
            { key: 'fuel', label: 'Nhiên liệu', inputType: 'select', options: ['Xăng', 'Dầu', 'Điện', 'Hybrid'] },
        ],
    };

    // Trạng thái tài nguyên
    const STATUS_OPTIONS = [
        { value: 'AVAILABLE', label: 'Sẵn sàng', color: 'success' },
        { value: 'MAINTENANCE', label: 'Bảo trì', color: 'warning' },
        { value: 'UNAVAILABLE', label: 'Không khả dụng', color: 'error' },
    ];

    // Pricing strategies
    const PRICING_STRATEGIES = {
        HOURLY: {
            label: 'Tính theo giờ',
            icon: <ClockCircleOutlined />,
            color: 'blue',
            description: 'Giá = Giá cơ bản × Số giờ sử dụng'
        },
        DAILY: {
            label: 'Tính theo ngày',
            icon: <CalendarOutlined />,
            color: 'purple',
            description: 'Giá = Giá cơ bản × Số ngày thuê'
        },
        SMART_FLEX: {
            label: 'Thông minh ngày/giờ',
            icon: <StarOutlined />,
            color: 'cyan',
            description: 'Tự động chọn mức giá tốt hơn giữa theo giờ và theo ngày'
        },
        CUSTOM_UNIT: {
            label: 'Đơn vị tùy chỉnh',
            icon: <ClockCircleOutlined />,
            color: 'gold',
            description: 'Giá = Giá cơ bản × Số đơn vị (admin tự cấu hình số phút/đơn vị)'
        },
    };

    const selectedTypeConfig = useMemo(() => {
        if (!selectedType) return null;
        return resourceTypes.find((type) => type.code === selectedType) || null;
    }, [resourceTypes, selectedType]);

    const customUnitPresets = useMemo(() => {
        const fromType = selectedTypeConfig?.customUnitPresets;
        if (!Array.isArray(fromType) || fromType.length === 0) {
            return DEFAULT_CUSTOM_UNIT_PRESETS;
        }
        const normalized = fromType
            .map((item, index) => {
                const minutes = Number(item?.minutes || 0);
                const safeMinutes = Number.isNaN(minutes) ? 0 : Math.max(0, minutes);
                const rawLabel = String(item?.label || '').trim();
                const finalLabel = rawLabel || `ca ${safeMinutes || 60} phút`;
                return {
                    value: String(index),
                    label: finalLabel,
                    minutes: safeMinutes || 60,
                    unitLabel: finalLabel,
                };
            })
            .filter((item) => item.minutes >= 15);

        return normalized.length > 0 ? normalized : DEFAULT_CUSTOM_UNIT_PRESETS;
    }, [selectedTypeConfig]);

    const availablePricingStrategies = Object.keys(PRICING_STRATEGIES);

    const typeMaterialEstimatedCost = useMemo(() => {
        return (typeMaterialsPreview || []).reduce((sum, item) => {
            const value = Number(item?.unitPrice || 0) * Number(item?.quantityPerBooking || 0);
            return sum + (Number.isNaN(value) ? 0 : value);
        }, 0);
    }, [typeMaterialsPreview]);

    const loadTypeMaterialsPreview = useCallback(async (typeCode) => {
        const selected = (resourceTypes || []).find((type) => type.code === typeCode);
        if (!selected?.id) {
            setTypeMaterialsPreview([]);
            return;
        }

        setTypeMaterialsLoading(true);
        try {
            const data = await materialAPI.getByResourceType(selected.id);
            const normalized = Array.isArray(data)
                ? data.filter((item) => item?.status === 'ACTIVE')
                : [];
            setTypeMaterialsPreview(normalized);
        } catch (error) {
            setTypeMaterialsPreview([]);
            message.warning('Không tải được danh sách vật tư của loại tài nguyên này.');
        } finally {
            setTypeMaterialsLoading(false);
        }
    }, [resourceTypes]);

    const getSelectedTypeId = useCallback(() => {
        const selected = (resourceTypes || []).find((type) => type.code === selectedType);
        return selected?.id || null;
    }, [resourceTypes, selectedType]);

    const openQuickMaterialCreate = useCallback(() => {
        if (!selectedType) {
            message.warning('Vui lòng chọn loại tài nguyên trước khi thêm vật tư.');
            return;
        }
        setEditingQuickMaterial(null);
        materialQuickForm.resetFields();
        materialQuickForm.setFieldsValue({
            quantityPerBooking: 1,
            stockQuantity: 0,
            unitPrice: 0,
            deductionMode: 'AUTO_DEDUCT',
            status: 'ACTIVE',
        });
        setMaterialQuickModalVisible(true);
    }, [materialQuickForm, selectedType]);

    const openQuickMaterialEdit = useCallback((record) => {
        setEditingQuickMaterial(record);
        materialQuickForm.setFieldsValue({
            name: record?.name,
            unit: record?.unit,
            quantityPerBooking: Number(record?.quantityPerBooking || 1),
            stockQuantity: Number(record?.stockQuantity || 0),
            unitPrice: Number(record?.unitPrice || 0),
            deductionMode: record?.deductionMode || 'AUTO_DEDUCT',
            status: record?.status || 'ACTIVE',
        });
        setMaterialQuickModalVisible(true);
    }, [materialQuickForm]);

    const handleQuickMaterialDelete = useCallback(async (id) => {
        try {
            await materialAPI.delete(id);
            message.success('Đã xóa vật tư khỏi loại tài nguyên hiện tại');
            await loadTypeMaterialsPreview(selectedType);
        } catch (error) {
            message.error(error.message || 'Không thể xóa vật tư');
        }
    }, [loadTypeMaterialsPreview, selectedType]);

    const handleQuickMaterialSubmit = useCallback(async () => {
        try {
            const values = await materialQuickForm.validateFields();
            setMaterialQuickSubmitting(true);
            if (editingQuickMaterial?.id) {
                await materialAPI.update(editingQuickMaterial.id, values);
                message.success('Đã cập nhật vật tư');
            } else {
                const selectedTypeId = getSelectedTypeId();
                if (!selectedTypeId) {
                    throw new Error('Không xác định được loại tài nguyên để gắn vật tư');
                }
                await materialAPI.create({ ...values, resourceTypeId: selectedTypeId });
                message.success('Đã thêm vật tư mới');
            }
            setMaterialQuickModalVisible(false);
            setEditingQuickMaterial(null);
            materialQuickForm.resetFields();
            await loadTypeMaterialsPreview(selectedType);
        } catch (error) {
            if (error?.errorFields) return;
            message.error(error.message || 'Không lưu được vật tư');
        } finally {
            setMaterialQuickSubmitting(false);
        }
    }, [editingQuickMaterial?.id, getSelectedTypeId, loadTypeMaterialsPreview, materialQuickForm, selectedType]);

    const ensureCustomUnitDefaults = useCallback(() => {
        const currentMinutes = form.getFieldValue('billingUnitMinutes');
        const currentLabel = form.getFieldValue('billingUnitLabel');
        if (!currentMinutes) {
            form.setFieldValue('billingUnitMinutes', 60);
        }
        if (!currentLabel || !String(currentLabel).trim()) {
            form.setFieldValue('billingUnitLabel', 'ca 60 phút');
        }
    }, [form]);

    const getPricingUnitLabel = useCallback((resource) => {
        if (!resource) return 'đơn vị';
        if (resource.pricingStrategy === 'HOURLY') return 'giờ';
        if (resource.pricingStrategy === 'DAILY') return 'ngày';
        if (resource.pricingStrategy === 'CUSTOM_UNIT') {
            const unitLabel = String(resource.dynamicAttributes?.billingUnitLabel || '').trim();
            if (unitLabel) return unitLabel;
            const unitMinutes = Number(resource.dynamicAttributes?.billingUnitMinutes || 60);
            return `${Math.max(15, Number.isNaN(unitMinutes) ? 60 : unitMinutes)} phút`;
        }
        return 'đơn vị';
    }, []);

    // Fetch data
    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const [resourceData, typeData] = await Promise.all([
                resourceAPI.getAll(),
                resourceTypeAPI.getAll()
            ]);
            setResources(sortByRecentFirst(Array.isArray(resourceData) ? resourceData : []));
            setResourceTypes(sortByRecentFirst(Array.isArray(typeData) ? typeData : []));
        } catch (error) {
            console.error('Fetch error:', error);
            message.error('Không thể tải dữ liệu!');
        } finally {
            setLoading(false);
        }
    }, []);

    const loadModuleCatalog = useCallback(async () => {
        try {
            const data = await moduleAPI.getCatalog();
            setModuleCatalog(Array.isArray(data) ? data : []);
        } catch (error) {
            setModuleCatalog([]);
            message.warning('Không tải được danh mục module ERP.');
        }
    }, []);

    const saveCurrentAsTemplate = async () => {
        const values = typeForm.getFieldsValue();
        if (!values.name) { message.warning('Nhập tên loại trước khi lưu template'); return; }
        setSavingTemplate(true);
        try {
            await typeTemplateAPI.create({
                name: values.name,
                description: values.description || '',
                moduleCode: values.moduleCode,
                domainGroup: values.domainGroup,
                icon: values.icon,
                color: values.color,
                defaultPricingStrategy: values.defaultPricingStrategy,
                attributeSchema: values.attributeSchema || [],
            });
            message.success('Đã lưu làm template cá nhân! Mở "Loại tài nguyên" → "Thư viện template" để xem.');
        } catch (e) {
            message.error('Không thể lưu template');
        } finally {
            setSavingTemplate(false);
        }
    };


    const getTypeConfig = (typeCode) => {
        return resourceTypes.find(t => t.code === typeCode);
    };

    const handleSearch = async () => {
        if (!searchKeyword.trim()) {
            fetchData();
            return;
        }
        setLoading(true);
        try {
            const allResources = await resourceAPI.getAll();
            const filtered = allResources.filter(r =>
                r.name.toLowerCase().includes(searchKeyword.toLowerCase())
            );
            setResources(sortByRecentFirst(filtered));
        } catch (error) {
            message.error('Lỗi tìm kiếm');
        } finally {
            setLoading(false);
        }
    };

    // Mở modal thêm/sửa tài nguyên
    const showModal = (resource = null) => {
        if (resource) {
            setEditingResource(resource);
            setSelectedType(resource.type);
            setSelectedStrategy(resource.pricingStrategy || 'HOURLY');
            setImageFileList([]);
            const gallery = getResourceGalleryUrls(resource);
            setUploadedImageUrl(resource.imageUrl || gallery[0] || '');
            setUploadedGalleryUrls(gallery);
            setGallerySlideIndex(0);
            form.setFieldsValue({
                name: resource.name,
                type: resource.type,
                basePrice: resource.basePrice,
                pricingStrategy: resource.pricingStrategy || 'HOURLY',
                description: resource.description,
                status: resource.status || 'AVAILABLE',
                imageUrl: resource.imageUrl || null,
                ...resource.dynamicAttributes
            });
        } else {
            setEditingResource(null);
            const defaultStrategy = 'HOURLY';
            setSelectedType(null);
            setSelectedStrategy(defaultStrategy);
            setTypeMaterialsPreview([]);
            setImageFileList([]);
            setUploadedImageUrl('');
            setUploadedGalleryUrls([]);
            setGallerySlideIndex(0);
            form.resetFields();
            form.setFieldsValue({
                pricingStrategy: defaultStrategy,
                status: 'AVAILABLE',
                cleanupBufferMinutes: 1,
                allowedPricingStrategies: [defaultStrategy],
                enforceMaxHours: false,
                maxDepositPercent: 50,
            });
            if (defaultStrategy === 'CUSTOM_UNIT') {
                ensureCustomUnitDefaults();
            }
        }
        setModalVisible(true);
    };

    // Mở modal quản lý loại tài nguyên
    const showTypeModal = (type = null) => {
        if (type) {
            setEditingType(type);
            typeForm.setFieldsValue({
                name: type.name,
                code: type.code,
                description: type.description,
                color: type.color,
                icon: type.icon,
                moduleCode: type.moduleCode,
                domainGroup: type.domainGroup,
                defaultPricingStrategy: type.defaultPricingStrategy || 'HOURLY',
                attributeSchema: type.attributeSchema || []
            });
        } else {
            setEditingType(null);
            typeForm.resetFields();
            typeForm.setFieldsValue({
                defaultPricingStrategy: 'HOURLY',
                attributeSchema: [],
                moduleCode: undefined,
                domainGroup: undefined,
                status: 'ACTIVE'
            });
        }
        setSelectedModuleTemplate(null);
        setTypeModalVisible(true);
    };

    const handleCancel = () => {
        setModalVisible(false);
        form.resetFields();
        setSelectedType(null);
        setSelectedStrategy('HOURLY');
        setTypeMaterialsPreview([]);
        setImageFileList([]);
        setUploadedImageUrl('');
        setUploadedGalleryUrls([]);
        setGallerySlideIndex(0);
    };

    // Submit form tài nguyên
    const handleSubmit = async (values) => {
        if (submitting) return;
        setSubmitting(true);
        try {
            const dynamicAttributes = {};
            const staticFields = ['name', 'type', 'basePrice', 'pricingStrategy', 'description', 'status'];

            Object.keys(values).forEach(key => {
                if (!staticFields.includes(key) && values[key] !== undefined) {
                    dynamicAttributes[key] = values[key];
                }
            });

            const normalizedGallery = (uploadedGalleryUrls || []).filter(Boolean);
            const primaryImage = normalizedGallery.includes(uploadedImageUrl)
                ? uploadedImageUrl
                : (normalizedGallery[0] || null);

            const data = {
                name: values.name,
                type: values.type,
                basePrice: values.basePrice,
                pricingStrategy: values.pricingStrategy,
                description: values.description,
                status: values.status || 'AVAILABLE',
                imageUrl: primaryImage || values.imageUrl || null,
                dynamicAttributes: {
                    ...dynamicAttributes,
                    imageGallery: normalizedGallery
                }
            };

            let savedResource;

            if (editingResource) {
                savedResource = await resourceAPI.update(editingResource.id, data);
                message.success('Cập nhật thành công!');
            } else {
                savedResource = await resourceAPI.create(data);
                message.success('Tạo mới thành công!');
            }

            const pickedImageFiles = (imageFileList || [])
                .map((item) => item.originFileObj)
                .filter(Boolean);
            if (pickedImageFiles.length > 0 && savedResource?.id) {
                const uploadResult = await resourceAPI.uploadImages(savedResource.id, pickedImageFiles);
                const newGallery = getResourceGalleryUrls(uploadResult);
                setUploadedGalleryUrls(newGallery);
                setCoverImage(uploadResult?.imageUrl || newGallery[0] || '');
                message.success(`Tải ${pickedImageFiles.length} ảnh tài nguyên thành công!`);
            }

            setModalVisible(false);
            form.resetFields();
            setSelectedType(null);
            setSelectedStrategy('HOURLY');
            setTypeMaterialsPreview([]);
            setImageFileList([]);
            setUploadedImageUrl('');
            setUploadedGalleryUrls([]);
            setGallerySlideIndex(0);
            fetchData();
        } catch (error) {
            message.error('Lỗi: ' + error.message);
        } finally {
            setSubmitting(false);
        }
    };

    // Submit form loại tài nguyên
    const handleTypeSubmit = async (values) => {
        if (submitting) return;
        setSubmitting(true);
        try {
            const data = {
                ...values,
                status: 'ACTIVE'
            };

            if (editingType) {
                await resourceTypeAPI.update(editingType.id, data);
                message.success('Cập nhật loại tài nguyên thành công!');
            } else {
                await resourceTypeAPI.create(data);
                message.success('Tạo loại tài nguyên thành công!');
            }

            setTypeModalVisible(false);
            typeForm.resetFields();
            fetchData();
        } catch (error) {
            message.error('Lỗi: ' + error.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id) => {
        try {
            await resourceAPI.delete(id);
            message.success('Xóa thành công!');
            fetchData();
        } catch (error) {
            message.error('Lỗi xóa!');
        }
    };

    const handleDeleteSelected = async () => {
        if (selectedRowKeys.length === 0) {
            message.warning('Vui lòng chọn ít nhất một tài nguyên!');
            return;
        }
        setLoading(true);
        try {
            await Promise.all(selectedRowKeys.map(id => resourceAPI.delete(id)));
            message.success(`Đã xóa ${selectedRowKeys.length} tài nguyên!`);
            setSelectedRowKeys([]);
            fetchData();
        } catch (error) {
            message.error('Lỗi khi xóa!');
        } finally {
            setLoading(false);
        }
    };

    const rowSelection = {
        selectedRowKeys,
        onChange: (keys) => setSelectedRowKeys(keys),
        selections: [
            Table.SELECTION_ALL,
            Table.SELECTION_INVERT,
            Table.SELECTION_NONE,
        ],
    };

    const handleExportCsv = () => {
        if (!resources.length) {
            message.warning('Không có dữ liệu để xuất CSV');
            return;
        }

        const rows = resources.map((r) => ({
            id: r.id,
            name: r.name,
            type: r.type,
            pricingStrategy: r.pricingStrategy,
            basePrice: Number(r.basePrice || 0),
            status: r.status || '',
        }));

        const headers = Object.keys(rows[0]);
        const csv = [
            headers.join(','),
            ...rows.map((row) => headers.map((key) => `"${String(row[key] ?? '').replace(/"/g, '""')}"`).join(','))
        ].join('\n');

        const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `resources-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        message.success('Đã xuất CSV tài nguyên');
    };

    const handlePrint = () => {
        const w = window.open('', '_blank', 'width=1000,height=700');
        if (!w) {
            message.error('Trình duyệt chặn popup in báo cáo');
            return;
        }

        const rows = resources.map((r, i) => `
            <tr>
                <td>${i + 1}</td>
                <td>${r.name || ''}</td>
                <td>${r.type || ''}</td>
                <td>${r.pricingStrategy || ''}</td>
                <td>${Number(r.basePrice || 0).toLocaleString('vi-VN')}đ</td>
                <td>${r.status || ''}</td>
            </tr>
        `).join('');

        w.document.write(`
            <html><head><title>Báo cáo tài nguyên</title>
            <style>body{font-family:Arial;padding:24px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px;font-size:12px}th{background:#fafafa}</style>
            </head><body>
            <h2>Báo cáo tài nguyên</h2>
            <table><thead><tr><th>#</th><th>Tên</th><th>Loại</th><th>Chiến lược giá</th><th>Giá cơ bản</th><th>Trạng thái</th></tr></thead><tbody>${rows}</tbody></table>
            </body></html>
        `);
        w.document.close();
        w.focus();
        w.print();
    };

    // Render Dynamic Fields
    const renderDynamicFields = () => {
        const typeConfig = getTypeConfig(selectedType);
        if (!typeConfig || !typeConfig.attributeSchema || typeConfig.attributeSchema.length === 0) {
            return (
                <Alert
                    message="Chưa có thuộc tính động"
                    description="Loại tài nguyên này chưa định nghĩa thuộc tính riêng. Bạn có thể thêm trong phần 'Quản lý loại'."
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                />
            );
        }

        return (
            <>
                <Divider orientation="left">
                    <Space>
                        <SettingOutlined />
                        <span>Thuộc tính riêng ({typeConfig.name})</span>
                    </Space>
                </Divider>
                <Row gutter={16}>
                    {typeConfig.attributeSchema.map(field => (
                        <Col span={12} key={field.key}>
                            <Form.Item
                                name={field.key}
                                label={
                                    <Space>
                                        {field.label}
                                        {field.required && <Text type="danger">*</Text>}
                                    </Space>
                                }
                                rules={field.required ? [{ required: true, message: `Vui lòng nhập ${field.label}` }] : []}
                                tooltip={field.description}
                            >
                                {(() => {
                                    const t = (field.inputType || '').toLowerCase();
                                    if (t === 'select' || t === 'multi_select') return (
                                        <Select
                                            placeholder={`Chọn ${field.label.toLowerCase()}`}
                                            showSearch
                                            allowClear
                                            mode={t === 'multi_select' ? 'multiple' : undefined}
                                        >
                                            {field.options?.map(opt => (
                                                <Option key={opt} value={opt}>{opt}</Option>
                                            ))}
                                        </Select>
                                    );
                                    if (t === 'number') return (
                                        <InputNumber
                                            min={0}
                                            style={{ width: '100%' }}
                                            placeholder={`Nhập ${field.label.toLowerCase()}`}
                                            formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                            parser={value => value.replace(/\$\s?|(,*)/g, '')}
                                        />
                                    );
                                    if (t === 'boolean') return (
                                        <Switch checkedChildren="Có" unCheckedChildren="Không" />
                                    );
                                    if (t === 'textarea') return (
                                        <TextArea rows={2} placeholder={`Nhập ${field.label.toLowerCase()}`} />
                                    );
                                    return <Input placeholder={`Nhập ${field.label.toLowerCase()}`} />;
                                })()}
                            </Form.Item>
                        </Col>
                    ))}
                </Row>
            </>
        );
    };

    // Render tags
    const renderDynamicTags = (record) => {
        const attrs = record.dynamicAttributes || {};
        const typeConfig = getTypeConfig(record.type);
        if (!typeConfig || !typeConfig.attributeSchema) return null;

        const formatAttrValue = (value) => {
            if (value === undefined || value === null) return '';
            if (Array.isArray(value)) {
                return value
                    .map((item) => {
                        if (item === null || item === undefined) return '';
                        if (typeof item === 'object') {
                            if (item.label) return String(item.label);
                            if (item.key) return String(item.key);
                            return JSON.stringify(item);
                        }
                        return String(item);
                    })
                    .filter(Boolean)
                    .join(', ');
            }
            if (typeof value === 'object') {
                if (value.label) return String(value.label);
                if (value.key) return String(value.key);
                return JSON.stringify(value);
            }
            return String(value);
        };

        return (
            <Space wrap size={[4, 4]}>
                {typeConfig.attributeSchema.slice(0, 3).map(field => {
                    const value = attrs[field.key];
                    if (value === undefined || value === null || value === '') return null;

                    if (field.inputType === 'boolean') {
                        return value ? (
                            <Tag key={field.key} color="cyan">{field.label}</Tag>
                        ) : null;
                    }
                    return (
                        <Tag key={field.key} color="default">
                            {field.inputType === 'number'
                                ? `${field.label}: ${value?.toLocaleString('vi-VN')}`
                                : formatAttrValue(value)}
                        </Tag>
                    );
                })}
            </Space>
        );
    };

    // Thêm gợi ý thuộc tính
    const addSuggestedFields = (typeCode) => {
        const suggestions = FIELD_SUGGESTIONS[typeCode] || [];
        const currentSchema = typeForm.getFieldValue('attributeSchema') || [];

        const newFields = suggestions.filter(
            s => !currentSchema.some(c => c.key === s.key)
        );

        if (newFields.length > 0) {
            typeForm.setFieldValue('attributeSchema', [...currentSchema, ...newFields]);
            message.success(`Đã thêm ${newFields.length} thuộc tính gợi ý`);
        } else {
            message.info('Tất cả thuộc tính gợi ý đã được thêm');
        }
    };

    // Columns
    const columns = [
        {
            title: 'Ảnh',
            dataIndex: 'imageUrl',
            key: 'imageUrl',
            width: 88,
            render: (imageUrl, record) => {
                const gallery = getResourceGalleryUrls(record).map(toAbsoluteAssetUrl).filter(Boolean);
                const src = toAbsoluteAssetUrl(imageUrl) || gallery[0];
                if (!src) {
                    return (
                        <div className="resource-image-placeholder">
                            <PictureOutlined />
                        </div>
                    );
                }
                return (
                    <Image.PreviewGroup items={gallery.length > 0 ? gallery : [src]}>
                        <Image
                            src={src}
                            alt={record.name}
                            width={56}
                            height={56}
                            style={{ objectFit: 'cover', borderRadius: 8 }}
                            fallback="data:image/svg+xml;base64,PHN2ZyB3aWR0aD0nNTYnIGhlaWdodD0nNTYnIHhtbG5zPSdodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2Zyc+PHJlY3Qgd2lkdGg9JzU2JyBoZWlnaHQ9JzU2JyBmaWxsPScjZjVmNWY1Jy8+PHRleHQgeD0nMTAnIHk9JzMwJyBmaWxsPScjYWFhJyBmb250LXNpemU9JzEwJz5ubyBpbWFnZTwvdGV4dD48L3N2Zz4="
                            preview={{ mask: <span>Xem ({gallery.length || 1})</span> }}
                        />
                    </Image.PreviewGroup>
                );
            },
        },
        {
            title: 'Tên tài nguyên',
            dataIndex: 'name',
            key: 'name',
            width: 200,
            render: (text, record) => {
                const typeConfig = getTypeConfig(record.type);
                return (
                    <Space direction="vertical" size={0}>
                        <Text strong>{text}</Text>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {typeConfig?.name || record.type}
                        </Text>
                    </Space>
                );
            },
        },
        {
            title: 'Chiến lược giá',
            dataIndex: 'pricingStrategy',
            key: 'pricingStrategy',
            width: 150,
            render: (strategy) => {
                const config = PRICING_STRATEGIES[strategy] || PRICING_STRATEGIES.HOURLY;
                return (
                    <Tooltip title={config.description}>
                        <Tag color={config.color} icon={config.icon} style={{ cursor: 'help' }}>
                            {config.label}
                        </Tag>
                    </Tooltip>
                );
            },
        },
        {
            title: 'Giá cơ bản',
            dataIndex: 'basePrice',
            key: 'basePrice',
            width: 130,
            render: (price, record) => (
                <Space direction="vertical" size={0}>
                    <Text strong style={{ color: '#52c41a' }}>
                        {price?.toLocaleString('vi-VN')}đ
                    </Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>
                        /{getPricingUnitLabel(record)}
                    </Text>
                </Space>
            ),
        },
        {
            title: 'Thuộc tính',
            key: 'dynamicAttributes',
            width: 250,
            render: (_, record) => renderDynamicTags(record),
        },
        {
            title: 'Trạng thái',
            dataIndex: 'status',
            key: 'status',
            width: 120,
            render: (status) => {
                const statusConfig = STATUS_OPTIONS.find(s => s.value === status) || STATUS_OPTIONS[0];
                return <Tag color={statusConfig.color}>{statusConfig.label}</Tag>;
            },
        },
        {
            title: 'Thao tác',
            key: 'action',
            width: 100,
            fixed: 'right',
            render: (_, record) => (
                <Space>
                    <Tooltip title="Chỉnh sửa">
                        <Button type="primary" icon={<EditOutlined />} size="small" onClick={() => showModal(record)} />
                    </Tooltip>
                    <Popconfirm
                        title="Xóa tài nguyên?"
                        description="Hành động này không thể hoàn tác"
                        onConfirm={() => handleDelete(record.id)}
                        okText="Xóa"
                        cancelText="Hủy"
                    >
                        <Tooltip title="Xóa">
                            <Button danger icon={<DeleteOutlined />} size="small" />
                        </Tooltip>
                    </Popconfirm>
                </Space>
            ),
        },
    ];

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    useEffect(() => {
        loadModuleCatalog();
    }, [loadModuleCatalog]);

    useEffect(() => {
        if (!selectedType) {
            setTypeMaterialsPreview([]);
            return;
        }
        loadTypeMaterialsPreview(selectedType);
    }, [loadTypeMaterialsPreview, selectedType]);

    return (
        <div className="resource-management">
            <div className="management-hero hero-admin">
                <div className="hero-content">
                    <div className="hero-badge">Trung tâm tài nguyên</div>
                    <h2>Quản lý tài nguyên theo chuẩn dữ liệu động</h2>
                    <p>Tạo thuộc tính động, điều chỉnh chiến lược giá và vận hành tài nguyên đồng nhất với giao diện hiện đại.</p>
                </div>
                <div className="hero-orb hero-orb-1" />
                <div className="hero-orb hero-orb-2" />
            </div>

            {/* Header Actions */}
            <Card className="action-card dashboard-motion" style={{ animationDelay: '0.04s' }}>
                <Row justify="space-between" align="middle" gutter={[16, 16]}>
                    <Col xs={24} md={14}>
                        <Space wrap>
                            <Input.Search
                                placeholder="Tìm kiếm tài nguyên..."
                                enterButton={<SearchOutlined />}
                                onSearch={handleSearch}
                                onChange={(e) => setSearchKeyword(e.target.value)}
                                style={{ width: 250 }}
                                allowClear
                            />
                            <Select
                                placeholder="Lọc theo loại"
                                style={{ width: 160 }}
                                allowClear
                                onChange={(value) => {
                                    if (value) {
                                        setResources(prev => prev.filter(r => r.type === value));
                                    } else {
                                        fetchData();
                                    }
                                }}
                            >
                                {resourceTypes.map(type => (
                                    <Option key={type.code} value={type.code}>{type.name}</Option>
                                ))}
                            </Select>
                            <Select
                                placeholder="Lọc trạng thái"
                                style={{ width: 140 }}
                                allowClear
                                onChange={(value) => {
                                    if (value) {
                                        setResources(prev => prev.filter(r => r.status === value));
                                    } else {
                                        fetchData();
                                    }
                                }}
                            >
                                {STATUS_OPTIONS.map(s => (
                                    <Option key={s.value} value={s.value}>{s.label}</Option>
                                ))}
                            </Select>
                        </Space>
                    </Col>
                    <Col xs={24} md={10} style={{ textAlign: 'right' }}>
                        <Space wrap>
                            {selectedRowKeys.length > 0 && (
                                <Popconfirm
                                    title={`Xóa ${selectedRowKeys.length} tài nguyên?`}
                                    onConfirm={handleDeleteSelected}
                                    okText="Xóa"
                                    cancelText="Hủy"
                                >
                                    <Button danger icon={<DeleteOutlined />}>
                                        Xóa đã chọn ({selectedRowKeys.length})
                                    </Button>
                                </Popconfirm>
                            )}
                            <Button icon={<ReloadOutlined />} onClick={fetchData} loading={loading}>
                                Làm mới
                            </Button>
                            <Button icon={<DownloadOutlined />} onClick={handleExportCsv}>
                                Xuất CSV
                            </Button>
                            <Button icon={<PrinterOutlined />} onClick={handlePrint}>
                                In báo cáo
                            </Button>
                            <Button icon={<SettingOutlined />} onClick={() => showTypeModal()}>
                                Quản lý loại
                            </Button>
                            <Button type="primary" icon={<PlusOutlined />} onClick={() => showModal()}>
                                Thêm tài nguyên
                            </Button>
                        </Space>
                    </Col>
                </Row>
            </Card>

            {/* Danh sách loại */}
            <Card size="small" className="premium-card dashboard-motion" style={{ marginBottom: 16, animationDelay: '0.10s' }}>
                <Space wrap>
                    <Text strong>Loại tài nguyên:</Text>
                    {groupedTypeChips.map((group) => (
                        <Tag
                            key={`${group.name}-${group.items.length}`}
                            color={group.color || 'blue'}
                            style={{ cursor: 'pointer' }}
                            onClick={() => {
                                if (group.items.length === 1) {
                                    showTypeModal(group.items[0]);
                                } else {
                                    showTypeModal();
                                }
                            }}
                        >
                            {group.icon} {group.name} ({group.resourceCount})
                            {group.items.length > 1 ? ` • ${group.items.length} mã` : ''}
                        </Tag>
                    ))}
                    <Button type="dashed" size="small" icon={<PlusOutlined />} onClick={() => showTypeModal()}>
                        Thêm loại
                    </Button>
                </Space>
            </Card>

            {/* Table */}
            <Card className="table-card dashboard-motion" style={{ animationDelay: '0.16s' }}>
                <Table
                    className="premium-table"
                    columns={columns}
                    dataSource={resources}
                    rowKey="id"
                    loading={loading}
                    scroll={{ x: 'max-content' }}
                    rowSelection={rowSelection}
                    pagination={{
                        pageSize: 10,
                        showSizeChanger: true,
                        showTotal: (total) => `Tổng ${total} tài nguyên`,
                    }}
                />
            </Card>

            {/* Modal Form Tài nguyên */}
            <Modal
                title={
                    <Space>
                        {editingResource ? <EditOutlined /> : <PlusOutlined />}
                        {editingResource ? 'Chỉnh sửa tài nguyên' : 'Thêm tài nguyên mới'}
                    </Space>
                }
                open={modalVisible}
                onOk={() => form.submit()}
                onCancel={handleCancel}
                width={700}
                okText="Lưu"
                cancelText="Hủy"
                okButtonProps={{ loading: submitting, disabled: submitting }}
            >
                <Form form={form} layout="vertical" onFinish={handleSubmit}>
                    <Row gutter={16}>
                        <Col span={12}>
                            <Form.Item
                                name="name"
                                label="Tên tài nguyên"
                                rules={[{ required: true, message: 'Vui lòng nhập tên' }]}
                                tooltip="Tên hiển thị của tài nguyên"
                            >
                                <Input placeholder="Ví dụ: Sân bóng số 1, Phòng họp A..." />
                            </Form.Item>
                        </Col>
                        <Col span={12}>
                            <Form.Item
                                name="type"
                                label="Loại tài nguyên"
                                rules={[{ required: true, message: 'Vui lòng chọn loại' }]}
                            >
                                <Select
                                    showSearch
                                    allowClear
                                    optionFilterProp="searchText"
                                    listHeight={360}
                                    options={resourceTypeOptions}
                                    filterOption={(input, option) => {
                                        const keyword = String(input || '').trim().toLowerCase();
                                        if (!keyword) return true;
                                        return String(option?.searchText || '').includes(keyword);
                                    }}
                                    onChange={(value) => {
                                        setSelectedType(value);
                                        const typeConfig = getTypeConfig(value);
                                        if (typeConfig?.defaultPricingStrategy) {
                                            form.setFieldValue('pricingStrategy', typeConfig.defaultPricingStrategy);
                                            const existingAllowed = form.getFieldValue('allowedPricingStrategies');
                                            if (!Array.isArray(existingAllowed) || existingAllowed.length === 0) {
                                                form.setFieldValue('allowedPricingStrategies', [typeConfig.defaultPricingStrategy]);
                                            }
                                            setSelectedStrategy(typeConfig.defaultPricingStrategy);
                                            if (typeConfig.defaultPricingStrategy === 'CUSTOM_UNIT') {
                                                ensureCustomUnitDefaults();
                                            }
                                        }
                                    }}
                                    placeholder="Tìm theo tên, mã loại, module, lĩnh vực..."
                                    notFoundContent="Chưa có loại tài nguyên. Vào 'Quản lý loại' để tạo trước."
                                />
                            </Form.Item>
                        </Col>
                    </Row>

                    <Row gutter={16}>
                        <Col span={12}>
                            <Form.Item
                                name="basePrice"
                                label="Giá cơ bản (VNĐ)"
                                rules={[{ required: true, message: 'Vui lòng nhập giá' }]}
                                tooltip="Giá được tính theo chiến lược đã chọn"
                            >
                                <InputNumber
                                    min={0}
                                    step={10000}
                                    style={{ width: '100%' }}
                                    formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                    parser={value => value.replace(/\$\s?|(,*)/g, '')}
                                    placeholder="500,000"
                                />
                            </Form.Item>
                        </Col>
                        <Col span={12}>
                            <Form.Item
                                name="pricingStrategy"
                                label="Chiến lược giá"
                                rules={[{ required: true, message: 'Vui lòng chọn' }]}
                            >
                                <Select
                                    onChange={(value) => {
                                        setSelectedStrategy(value);
                                        const existingAllowed = form.getFieldValue('allowedPricingStrategies');
                                        if (!Array.isArray(existingAllowed) || existingAllowed.length === 0) {
                                            form.setFieldValue('allowedPricingStrategies', [value]);
                                        }
                                        if (value === 'CUSTOM_UNIT') {
                                            ensureCustomUnitDefaults();
                                        }
                                    }}
                                    placeholder="Chọn chiến lược"
                                >
                                    {Object.entries(PRICING_STRATEGIES).map(([key, value]) => (
                                        <Option key={key} value={key}>
                                            <Space>{value.icon} {value.label}</Space>
                                        </Option>
                                    ))}
                                </Select>
                            </Form.Item>
                        </Col>
                    </Row>

                    {selectedStrategy === 'CUSTOM_UNIT' && (
                        <Row gutter={16}>
                            <Col span={24}>
                                <Form.Item label="Mẫu nhanh">
                                    <Select
                                        allowClear
                                        placeholder="Chọn cấu hình nhanh theo ca"
                                        options={customUnitPresets.map((preset) => ({
                                            value: preset.value,
                                            label: preset.label,
                                        }))}
                                        onChange={(value) => {
                                            const selectedPreset = customUnitPresets.find((preset) => preset.value === value);
                                            if (!selectedPreset) return;
                                            form.setFieldsValue({
                                                billingUnitMinutes: selectedPreset.minutes,
                                                billingUnitLabel: selectedPreset.unitLabel,
                                            });
                                        }}
                                    />
                                </Form.Item>
                            </Col>
                            <Col span={12}>
                                <Form.Item
                                    name="billingUnitMinutes"
                                    label="Số phút / đơn vị"
                                    rules={[{ required: true, message: 'Vui lòng nhập số phút/đơn vị' }]}
                                >
                                    <InputNumber min={15} max={1440} precision={0} style={{ width: '100%' }} placeholder="VD: 90" />
                                </Form.Item>
                            </Col>
                            <Col span={12}>
                                <Form.Item
                                    name="billingUnitLabel"
                                    label="Tên đơn vị tính"
                                >
                                    <Input placeholder="VD: ca, block, slot 90 phút" />
                                </Form.Item>
                            </Col>
                        </Row>
                    )}

                    {selectedStrategy && (
                        <Alert
                            message={PRICING_STRATEGIES[selectedStrategy].label}
                            description={PRICING_STRATEGIES[selectedStrategy].description}
                            type="info"
                            showIcon
                            icon={PRICING_STRATEGIES[selectedStrategy].icon}
                            style={{ marginBottom: 16 }}
                        />
                    )}

                    <Divider orientation="left">Chính sách giá & cọc</Divider>
                    <Row gutter={16}>
                        <Col span={24}>
                            <Form.Item
                                name="allowedPricingStrategies"
                                label="Cho phép người dùng chọn chính sách giá"
                                tooltip="Danh sách chiến lược hiển thị tại màn hình đặt lịch. Để trống sẽ tự dùng chiến lược mặc định của tài nguyên."
                            >
                                <Select
                                    mode="multiple"
                                    allowClear
                                    options={availablePricingStrategies.map((code) => ({
                                        value: code,
                                        label: PRICING_STRATEGIES[code]?.label || code,
                                    }))}
                                    placeholder="VD: Theo giờ + Theo ngày + Thông minh ngày/giờ"
                                />
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item
                                name="maxHours"
                                label="Giờ tối đa khuyến nghị"
                                tooltip="Ngưỡng tham chiếu cho booking theo giờ."
                            >
                                <InputNumber min={1} max={720} precision={0} style={{ width: '100%' }} placeholder="VD: 10" />
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item
                                name="enforceMaxHours"
                                label="Khóa cứng maxHours"
                                valuePropName="checked"
                                tooltip="Bật nếu muốn chặn booking vượt maxHours; tắt để chỉ cảnh báo mềm."
                            >
                                <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item
                                name="maxDepositPercent"
                                label="Cọc tối đa (%)"
                                tooltip="Chặn nhập cọc vượt % này ở màn đặt lịch."
                            >
                                <InputNumber min={0} max={100} precision={0} style={{ width: '100%' }} placeholder="VD: 50" />
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item
                                name="maxDepositAmount"
                                label="Cọc tối đa tuyệt đối (đ)"
                                tooltip="Giới hạn số tiền cọc tuyệt đối. Hệ thống lấy min giữa mức này và % cọc."
                            >
                                <InputNumber
                                    min={0}
                                    step={10000}
                                    style={{ width: '100%' }}
                                    formatter={value => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
                                    parser={value => value.replace(/\$\s?|(,*)/g, '')}
                                    placeholder="VD: 2,000,000"
                                />
                            </Form.Item>
                        </Col>
                    </Row>
                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 16 }}
                        message="Policy sẽ áp dụng ngay ở màn Booking"
                        description="Allowed Pricing Strategies điều khiển lựa chọn chính sách giá; maxDepositPercent/maxDepositAmount chặn cọc sai ngay từ bước 3; enforceMaxHours điều khiển chặn cứng hay cảnh báo mềm."
                    />

                    {renderDynamicFields()}

                    <Divider orientation="left">Vật tư dự kiến theo loại tài nguyên</Divider>
                    <Space style={{ marginBottom: 12 }} wrap>
                        <Button
                            size="small"
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={openQuickMaterialCreate}
                            disabled={!selectedType}
                        >
                            Thêm vật tư
                        </Button>
                        <Button
                            size="small"
                            icon={<ReloadOutlined />}
                            onClick={() => loadTypeMaterialsPreview(selectedType)}
                            disabled={!selectedType}
                        >
                            Tải lại vật tư
                        </Button>
                        <Text type="secondary">Có thể thêm/sửa/xóa vật tư ngay tại màn hình tài nguyên, không cần thoát ra trang khác.</Text>
                    </Space>
                    <Table
                        size="small"
                        rowKey={(record) => record.id || `${record.name}-${record.unit}`}
                        loading={typeMaterialsLoading}
                        pagination={false}
                        dataSource={typeMaterialsPreview}
                        locale={{ emptyText: 'Loại tài nguyên này chưa có vật tư ACTIVE' }}
                        columns={[
                            {
                                title: 'Vật tư',
                                dataIndex: 'name',
                                key: 'name',
                                render: (value) => <Text strong>{value}</Text>
                            },
                            {
                                title: 'Định mức',
                                key: 'quota',
                                render: (_, record) => `${record.quantityPerBooking || 0} ${record.unit || ''}`
                            },
                            {
                                title: 'Tồn kho',
                                key: 'stock',
                                render: (_, record) => (
                                    <Tag color={(record.stockQuantity || 0) >= (record.quantityPerBooking || 0) ? 'green' : 'red'}>
                                        {record.stockQuantity || 0} {record.unit || ''}
                                    </Tag>
                                )
                            },
                            {
                                title: 'Mode',
                                dataIndex: 'deductionMode',
                                key: 'deductionMode',
                                render: (mode) => (
                                    <Tag color={mode === 'AUTO_DEDUCT' ? 'blue' : 'orange'}>
                                        {mode === 'AUTO_DEDUCT' ? 'AUTO_DEDUCT' : 'CONFIRM_REQUIRED'}
                                    </Tag>
                                )
                            },
                            {
                                title: 'Thao tác',
                                key: 'actions',
                                width: 120,
                                render: (_, record) => (
                                    <Space>
                                        <Button
                                            type="link"
                                            size="small"
                                            icon={<EditOutlined />}
                                            onClick={() => openQuickMaterialEdit(record)}
                                        />
                                        <Popconfirm
                                            title="Xóa vật tư này?"
                                            onConfirm={() => handleQuickMaterialDelete(record.id)}
                                        >
                                            <Button
                                                type="link"
                                                danger
                                                size="small"
                                                icon={<DeleteOutlined />}
                                            />
                                        </Popconfirm>
                                    </Space>
                                )
                            }
                        ]}
                    />
                    {typeMaterialsPreview.length > 0 && (
                        <Alert
                            style={{ marginTop: 12 }}
                            type="info"
                            showIcon
                            message={`Ước tính chi phí vật tư mỗi booking: ${typeMaterialEstimatedCost.toLocaleString('vi-VN')}đ`}
                            description="Thông tin tham chiếu để kiểm soát tiêu hao khi cấu hình tài nguyên."
                        />
                    )}

                    <Divider orientation="left">Thông tin khác</Divider>
                    <Row gutter={16}>
                        <Col span={8}>
                            <Form.Item name="status" label="Trạng thái" initialValue="AVAILABLE">
                                <Select>
                                    {STATUS_OPTIONS.map(s => (
                                        <Option key={s.value} value={s.value}>
                                            <Tag color={s.color}>{s.label}</Tag>
                                        </Option>
                                    ))}
                                </Select>
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item
                                name="cleanupBufferMinutes"
                                label="Đệm chuẩn bị (phút)"
                                tooltip="Khoảng nghỉ bắt buộc trước và sau mỗi booking để dọn dẹp/chuẩn bị"
                                rules={[{ type: 'number', min: 0, message: 'Không được nhỏ hơn 0 phút' }]}
                            >
                                <InputNumber
                                    min={0}
                                    max={240}
                                    precision={0}
                                    style={{ width: '100%' }}
                                    placeholder="Mặc định 1 phút"
                                />
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item name="description" label="Mô tả">
                                <TextArea rows={2} placeholder="Mô tả thêm về tài nguyên..." />
                            </Form.Item>
                        </Col>
                    </Row>
                    <Alert
                        type="info"
                        showIcon
                        style={{ marginBottom: 12 }}
                        message="Quy tắc chồng lịch với đệm chuẩn bị"
                        description="Ví dụ booking cũ kết thúc 10:30, nếu đệm = 1 phút thì slot mới 10:30 sẽ bị chặn, 10:31 sẽ được phép."
                    />

                    <Divider orientation="left">Ảnh tài nguyên</Divider>
                    <Form.Item name="imageUrl" hidden>
                        <Input />
                    </Form.Item>
                    <Space direction="vertical" style={{ width: '100%' }} size={12}>
                        {uploadedGalleryUrls.length > 0 && (
                            <Image.PreviewGroup items={uploadedGalleryUrls.map(toAbsoluteAssetUrl).filter(Boolean)}>
                                <div>
                                    <Carousel
                                        ref={galleryCarouselRef}
                                        dots={uploadedGalleryUrls.length > 1}
                                        afterChange={(index) => setGallerySlideIndex(index)}
                                    >
                                        {uploadedGalleryUrls.map((url) => (
                                            <div key={`slide-${url}`}>
                                                <div style={{ display: 'flex', justifyContent: 'center' }}>
                                                    <Image
                                                        src={toAbsoluteAssetUrl(url)}
                                                        alt="resource-preview"
                                                        width={260}
                                                        height={160}
                                                        style={{ objectFit: 'cover', borderRadius: 10, border: '1px solid #f0f0f0' }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </Carousel>
                                    <Space wrap style={{ marginTop: 8 }}>
                                        {uploadedGalleryUrls.map((url, index) => (
                                            <Space key={`thumb-${url}-${index}`} direction="vertical" size={4} align="center">
                                                <Image
                                                    src={toAbsoluteAssetUrl(url)}
                                                    alt="resource-thumb"
                                                    width={64}
                                                    height={64}
                                                    style={{
                                                        objectFit: 'cover',
                                                        borderRadius: 8,
                                                        border: index === gallerySlideIndex ? '2px solid #1677ff' : '1px solid #f0f0f0',
                                                        cursor: 'pointer'
                                                    }}
                                                    preview={false}
                                                    onClick={() => {
                                                        setGallerySlideIndex(index);
                                                        galleryCarouselRef.current?.goTo(index);
                                                    }}
                                                />
                                                <Space size={2}>
                                                    <Button
                                                        size="small"
                                                        icon={<ArrowLeftOutlined />}
                                                        disabled={index === 0}
                                                        onClick={() => moveGalleryImage(index, -1)}
                                                    />
                                                    <Button
                                                        size="small"
                                                        icon={<ArrowRightOutlined />}
                                                        disabled={index === uploadedGalleryUrls.length - 1}
                                                        onClick={() => moveGalleryImage(index, 1)}
                                                    />
                                                    <Button
                                                        size="small"
                                                        icon={<StarOutlined />}
                                                        type={uploadedImageUrl === url ? 'primary' : 'default'}
                                                        onClick={() => setCoverImage(url)}
                                                    />
                                                    <Button
                                                        size="small"
                                                        danger
                                                        icon={<DeleteOutlined />}
                                                        onClick={() => removeGalleryImage(index)}
                                                    />
                                                </Space>
                                            </Space>
                                        ))}
                                    </Space>
                                </div>
                            </Image.PreviewGroup>
                        )}
                        <Upload
                            beforeUpload={() => false}
                            accept="image/*"
                            multiple
                            maxCount={8}
                            fileList={imageFileList}
                            onChange={({ fileList }) => setImageFileList(fileList)}
                            onRemove={(file) => {
                                setImageFileList((prev) => prev.filter((item) => item.uid !== file.uid));
                            }}
                        >
                            <Button icon={<UploadOutlined />}>Chọn nhiều ảnh từ máy</Button>
                        </Upload>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                            {editingResource
                                ? 'Ảnh mới sẽ được cập nhật khi bấm Lưu. Ảnh đầu tiên là ảnh đại diện.'
                                : 'Bạn có thể tải nhiều ảnh ngay khi tạo tài nguyên.'}
                        </Text>
                    </Space>
                </Form>
            </Modal>

            <Modal
                title={editingQuickMaterial ? 'Sửa vật tư của loại tài nguyên' : 'Thêm vật tư cho loại tài nguyên'}
                open={materialQuickModalVisible}
                onOk={handleQuickMaterialSubmit}
                onCancel={() => {
                    setMaterialQuickModalVisible(false);
                    setEditingQuickMaterial(null);
                    materialQuickForm.resetFields();
                }}
                okText={editingQuickMaterial ? 'Cập nhật' : 'Thêm mới'}
                cancelText="Hủy"
                okButtonProps={{ loading: materialQuickSubmitting, disabled: materialQuickSubmitting }}
                width={560}
            >
                <Form form={materialQuickForm} layout="vertical">
                    <Row gutter={12}>
                        <Col span={12}>
                            <Form.Item
                                name="name"
                                label="Tên vật tư"
                                rules={[{ required: true, message: 'Vui lòng nhập tên vật tư' }]}
                            >
                                <Input placeholder="VD: Bắp rang cỡ vừa" />
                            </Form.Item>
                        </Col>
                        <Col span={12}>
                            <Form.Item
                                name="unit"
                                label="Đơn vị"
                                rules={[{ required: true, message: 'Vui lòng nhập đơn vị' }]}
                            >
                                <Input placeholder="VD: phần, chai, vé" />
                            </Form.Item>
                        </Col>
                    </Row>
                    <Row gutter={12}>
                        <Col span={12}>
                            <Form.Item
                                name="quantityPerBooking"
                                label="Định mức / booking"
                                rules={[{ required: true, message: 'Vui lòng nhập định mức' }]}
                            >
                                <InputNumber min={0} max={9999} style={{ width: '100%' }} />
                            </Form.Item>
                        </Col>
                        <Col span={12}>
                            <Form.Item
                                name="stockQuantity"
                                label="Tồn kho"
                                rules={[{ required: true, message: 'Vui lòng nhập tồn kho' }]}
                            >
                                <InputNumber min={0} max={999999} style={{ width: '100%' }} />
                            </Form.Item>
                        </Col>
                    </Row>
                    <Row gutter={12}>
                        <Col span={12}>
                            <Form.Item
                                name="unitPrice"
                                label="Đơn giá"
                                rules={[{ required: true, message: 'Vui lòng nhập đơn giá' }]}
                            >
                                <InputNumber min={0} max={999999999} style={{ width: '100%' }} />
                            </Form.Item>
                        </Col>
                        <Col span={12}>
                            <Form.Item name="deductionMode" label="Chế độ trừ kho" rules={[{ required: true }]}>
                                <Select>
                                    <Option value="AUTO_DEDUCT">AUTO_DEDUCT</Option>
                                    <Option value="CONFIRM_REQUIRED">CONFIRM_REQUIRED</Option>
                                </Select>
                            </Form.Item>
                        </Col>
                    </Row>
                    <Form.Item name="status" label="Trạng thái" initialValue="ACTIVE">
                        <Select>
                            <Option value="ACTIVE">ACTIVE</Option>
                            <Option value="INACTIVE">INACTIVE</Option>
                        </Select>
                    </Form.Item>
                </Form>
            </Modal>

            {/* Modal Quản lý Loại tài nguyên */}
            <Modal
                title={
                    <Space>
                        <SettingOutlined />
                        {editingType ? 'Chỉnh sửa loại tài nguyên' : 'Thêm loại tài nguyên mới'}
                    </Space>
                }
                open={typeModalVisible}
                onOk={() => typeForm.submit()}
                onCancel={() => { setTypeModalVisible(false); typeForm.resetFields(); setSelectedModuleTemplate(null); }}
                width={900}
                okText="Lưu"
                cancelText="Hủy"
                okButtonProps={{ loading: submitting, disabled: submitting }}
            >
                <Form form={typeForm} layout="vertical" onFinish={handleTypeSubmit}>
                    <Row gutter={16}>
                        <Col span={8}>
                            <Form.Item
                                name="name"
                                label="Tên loại tài nguyên"
                                rules={[{ required: true, message: 'Vui lòng nhập tên' }]}
                            >
                                <Input placeholder="Ví dụ: Sân thể thao" />
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item
                                name="code"
                                label="Mã loại"
                                rules={[
                                    { required: true, message: 'Vui lòng nhập mã' },
                                    { pattern: /^[A-Z_]+$/, message: 'Chỉ dùng chữ IN HOA và dấu _' }
                                ]}
                                tooltip="Mã định danh duy nhất"
                            >
                                <AutoComplete
                                    options={Object.keys(FIELD_SUGGESTIONS).map(k => ({ value: k }))}
                                    placeholder="VD: SPORTS_FIELD"
                                    onChange={(value) => {
                                        typeForm.setFieldValue('code', value.toUpperCase().replace(/\s+/g, '_'));
                                    }}
                                />
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item name="defaultPricingStrategy" label="Chiến lược giá mặc định">
                                <Select>
                                    {Object.entries(PRICING_STRATEGIES).map(([key, value]) => (
                                        <Option key={key} value={key}>
                                            <Space>{value.icon} {value.label}</Space>
                                        </Option>
                                    ))}
                                </Select>
                            </Form.Item>
                        </Col>
                    </Row>

                    <Row gutter={16}>
                        <Col span={8}>
                            <Form.Item name="color" label="Màu hiển thị">
                                <Select placeholder="Chọn màu">
                                    <Option value="blue">🔵 Xanh dương</Option>
                                    <Option value="green">🟢 Xanh lá</Option>
                                    <Option value="orange">🟠 Cam</Option>
                                    <Option value="purple">🟣 Tím</Option>
                                    <Option value="red">🔴 Đỏ</Option>
                                    <Option value="cyan">🔷 Xanh ngọc</Option>
                                </Select>
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item name="icon" label="Icon">
                                <Input placeholder="Ví dụ: tennis, hotel, spa..." />
                            </Form.Item>
                        </Col>
                        <Col span={8}>
                            <Form.Item name="description" label="Mô tả">
                                <Input placeholder="Mô tả ngắn..." />
                            </Form.Item>
                        </Col>
                    </Row>

                    <Row gutter={16}>
                        <Col span={12}>
                            <Form.Item
                                name="moduleCode"
                                label="Mô-đun ERP (tùy chọn)"
                            >
                                <Select
                                    showSearch
                                    optionFilterProp="label"
                                    placeholder="Chọn mô-đun"
                                    options={moduleCatalog.map((item) => ({
                                        value: item.moduleCode,
                                        label: `${item.moduleCode} - ${item.name}`
                                    }))}
                                    onChange={(value) => {
                                        const selected = moduleCatalog.find((item) => item.moduleCode === value);
                                        if (selected?.domainGroup) {
                                            typeForm.setFieldValue('domainGroup', selected.domainGroup);
                                        }
                                        if (selected?.templateFields?.length > 0) {
                                            const currentSchema = typeForm.getFieldValue('attributeSchema') || [];
                                            if (currentSchema.length === 0) {
                                                typeForm.setFieldValue('attributeSchema', selected.templateFields);
                                                message.success(`Đã tự động điền ${selected.templateFields.length} trường từ template module "${selected.name}"`);
                                                setSelectedModuleTemplate(null);
                                            } else {
                                                setSelectedModuleTemplate(selected);
                                            }
                                        } else {
                                            setSelectedModuleTemplate(null);
                                        }
                                    }}
                                />
                            </Form.Item>
                        </Col>
                        <Col span={12}>
                            <Form.Item
                                name="domainGroup"
                                label="Nhóm lĩnh vực"
                                rules={[{ required: true, message: 'Vui lòng chọn lĩnh vực' }]}
                            >
                                <Select
                                    showSearch
                                    optionFilterProp="label"
                                    placeholder="Chọn lĩnh vực"
                                    options={Array.from(new Set(moduleCatalog.map((item) => item.domainGroup)))
                                        .filter(Boolean)
                                        .map((domain) => ({ value: domain, label: domain }))}
                                />
                            </Form.Item>
                        </Col>
                    </Row>

                    <Divider orientation="left">
                        <Space>
                            <SettingOutlined />
                            Sơ đồ thuộc tính động
                            <Tooltip title="Định nghĩa các trường thông tin riêng cho loại này">
                                <InfoCircleOutlined />
                            </Tooltip>
                        </Space>
                    </Divider>

                    {selectedModuleTemplate && (
                        <Alert
                            message={`Template từ module "${selectedModuleTemplate.name}"`}
                            description={
                                <Space>
                                    <Text>Module này có {selectedModuleTemplate.templateFields?.length} trường gợi ý. Áp dụng sẽ thêm các trường chưa có vào schema hiện tại.</Text>
                                    <Button
                                        size="small"
                                        type="primary"
                                        onClick={() => {
                                            const currentSchema = typeForm.getFieldValue('attributeSchema') || [];
                                            const newFields = (selectedModuleTemplate.templateFields || []).filter(
                                                f => !currentSchema.some(c => c.key === f.key)
                                            );
                                            if (newFields.length > 0) {
                                                typeForm.setFieldValue('attributeSchema', [...currentSchema, ...newFields]);
                                                message.success(`Đã thêm ${newFields.length} trường từ template module`);
                                            } else {
                                                message.info('Tất cả trường template đã có trong schema');
                                            }
                                            setSelectedModuleTemplate(null);
                                        }}
                                    >
                                        Áp dụng template
                                    </Button>
                                    <Button size="small" onClick={() => setSelectedModuleTemplate(null)}>Bỏ qua</Button>
                                </Space>
                            }
                            type="warning"
                            showIcon
                            style={{ marginBottom: 16 }}
                        />
                    )}

                    <Form.Item noStyle shouldUpdate>
                        {({ getFieldValue }) => {
                            const code = getFieldValue('code');
                            if (code && FIELD_SUGGESTIONS[code]) {
                                return (
                                    <Alert
                                        message="Gợi ý thuộc tính có sẵn"
                                        description={
                                            <Space>
                                                <Text>Có {FIELD_SUGGESTIONS[code]?.length} thuộc tính gợi ý cho loại này.</Text>
                                                <Button
                                                    size="small"
                                                    type="primary"
                                                    onClick={() => addSuggestedFields(code)}
                                                >
                                                    Thêm tất cả gợi ý
                                                </Button>
                                            </Space>
                                        }
                                        type="info"
                                        showIcon
                                        style={{ marginBottom: 16 }}
                                    />
                                );
                            }
                            return null;
                        }}
                    </Form.Item>

                    <Form.List name="attributeSchema">
                        {(fields, { add, remove }) => (
                            <>
                                {fields.map(({ key, name, ...restField }) => (
                                    <Card
                                        key={key}
                                        size="small"
                                        style={{ marginBottom: 8 }}
                                        extra={
                                            <Button
                                                type="text"
                                                danger
                                                icon={<MinusCircleOutlined />}
                                                onClick={() => remove(name)}
                                            />
                                        }
                                    >
                                        <Row gutter={12}>
                                            <Col span={5}>
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'key']}
                                                    label="Mã trường"
                                                    rules={[{ required: true, message: 'Nhập mã trường' }]}
                                                >
                                                    <Input placeholder="vd: capacity" />
                                                </Form.Item>
                                            </Col>
                                            <Col span={6}>
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'label']}
                                                    label="Nhãn hiển thị"
                                                    rules={[{ required: true, message: 'Nhập nhãn' }]}
                                                >
                                                    <Input placeholder="vd: Sức chứa" />
                                                </Form.Item>
                                            </Col>
                                            <Col span={5}>
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'inputType']}
                                                    label="Loại dữ liệu"
                                                    rules={[{ required: true }]}
                                                >
                                                    <Select placeholder="Chọn">
                                                        {INPUT_TYPE_OPTIONS.map(opt => (
                                                            <Option key={opt.value} value={opt.value}>{opt.label}</Option>
                                                        ))}
                                                    </Select>
                                                </Form.Item>
                                            </Col>
                                            <Col span={4}>
                                                <Form.Item
                                                    {...restField}
                                                    name={[name, 'required']}
                                                    label="Bắt buộc"
                                                    valuePropName="checked"
                                                >
                                                    <Switch checkedChildren="Có" unCheckedChildren="Không" />
                                                </Form.Item>
                                            </Col>
                                            <Col span={4}>
                                                <Form.Item
                                                    noStyle
                                                    shouldUpdate={(prev, cur) =>
                                                        prev.attributeSchema?.[name]?.inputType !== cur.attributeSchema?.[name]?.inputType
                                                    }
                                                >
                                                    {({ getFieldValue }) => {
                                                        const inputType = (getFieldValue(['attributeSchema', name, 'inputType']) || '').toLowerCase();
                                                        if (inputType === 'select' || inputType === 'multi_select') {
                                                            return (
                                                                <Form.Item
                                                                    {...restField}
                                                                    name={[name, 'options']}
                                                                    label="Tùy chọn"
                                                                >
                                                                    <Select
                                                                        mode="tags"
                                                                        placeholder="Nhập, Enter"
                                                                        tokenSeparators={[',']}
                                                                        style={{ width: '100%' }}
                                                                    />
                                                                </Form.Item>
                                                            );
                                                        }
                                                        return null;
                                                    }}
                                                </Form.Item>
                                            </Col>
                                        </Row>
                                    </Card>
                                ))}
                                <Button
                                    type="dashed"
                                    onClick={() => add({ key: '', label: '', inputType: 'text', required: false })}
                                    block
                                    icon={<PlusOutlined />}
                                >
                                    Thêm thuộc tính mới
                                </Button>
                            </>
                        )}
                    </Form.List>

                    <Divider dashed />
                    <Button
                        icon={<SaveOutlined />}
                        loading={savingTemplate}
                        onClick={saveCurrentAsTemplate}
                        style={{ width: '100%' }}
                    >
                        Lưu cấu hình này làm template cá nhân
                    </Button>
                </Form>
            </Modal>

        </div>
    );
};

export default ResourceManagement;
