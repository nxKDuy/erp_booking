/**
 * API Service - Quản lý tất cả các API calls
 * Sử dụng fetch với JWT Authentication
 */

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://127.0.0.1:8081';
const REQUEST_TIMEOUT_MS = Number(process.env.REACT_APP_API_TIMEOUT_MS || 20000);
export const USER_UPDATED_EVENT = 'auth-user-updated';
const GET_MAX_RETRIES = Number(process.env.REACT_APP_API_GET_RETRIES || 8);

const fetchWithTimeout = async (url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, {
            ...options,
            signal: controller.signal,
        });
    } finally {
        clearTimeout(timeoutId);
    }
};

const toFriendlyNetworkError = (error) => {
    if (error?.name === 'AbortError') {
        return new Error(`Không thể kết nối máy chủ sau ${Math.round(REQUEST_TIMEOUT_MS / 1000)} giây. Vui lòng kiểm tra backend đang chạy.`);
    }
    if (error instanceof TypeError) {
        return new Error('Không thể kết nối máy chủ. Vui lòng kiểm tra backend và mạng nội bộ.');
    }
    return error;
};

// Lấy token từ localStorage
export const getToken = () => localStorage.getItem('token');

// Lưu token vào localStorage
export const setToken = (token) => localStorage.setItem('token', token);

// Xóa token
export const removeToken = () => localStorage.removeItem('token');

// Lưu thông tin user
export const setUser = (user) => {
    localStorage.setItem('user', JSON.stringify(user));
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(USER_UPDATED_EVENT, { detail: user }));
    }
};

// Lấy thông tin user
export const getUser = () => {
    const user = localStorage.getItem('user');
    if (!user) return null;
    try {
        return JSON.parse(user);
    } catch (error) {
        console.warn('Dữ liệu user trong localStorage không hợp lệ, sẽ tự làm sạch.');
        removeUser();
        removeToken();
        return null;
    }
};

// Xóa thông tin user
export const removeUser = () => {
    localStorage.removeItem('user');
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(USER_UPDATED_EVENT, { detail: null }));
    }
};

// Đăng xuất
export const logout = () => {
    removeToken();
    removeUser();
    window.location.href = '/login';
};

/**
 * Fetch wrapper với JWT token
 */
const fetchAPI = async (url, options = {}) => {
    const token = getToken();
    const isFormData = options?.body instanceof FormData;

    const config = {
        headers: {
            ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
            ...(token && { 'Authorization': `Bearer ${token}` }),
            ...(options.headers || {}),
        },
        ...options,
    };

    let lastError = null;
    const method = String(options?.method || 'GET').toUpperCase();
    const maxAttempts = method === 'GET' ? GET_MAX_RETRIES : 2;
    const shouldRetry = (error) => error?.name === 'AbortError' || error instanceof TypeError;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
            const response = await fetchWithTimeout(`${API_BASE_URL}${url}`, config);

            // Nếu token hết hạn/không hợp lệ hoặc bị từ chối truy cập
            if (response.status === 401 || response.status === 403) {
                logout();
                throw new Error('Phiên đăng nhập hết hạn hoặc không có quyền truy cập');
            }

            if (!response.ok) {
                if (response.status >= 500 && attempt < maxAttempts - 1 && method === 'GET') {
                    const waitMs = Math.min(5000, 600 + attempt * 700);
                    await new Promise(resolve => setTimeout(resolve, waitMs));
                    continue;
                }
                const error = await response.json().catch(() => ({}));
                console.error('API Error Response:', { status: response.status, error });
                throw new Error(error.message || `Lỗi HTTP ${response.status}`);
            }

            const text = await response.text();
            return text ? JSON.parse(text) : null;
        } catch (error) {
            lastError = error;
            if (attempt < maxAttempts - 1 && shouldRetry(error)) {
                const waitMs = Math.min(5000, 600 + attempt * 700);
                await new Promise(resolve => setTimeout(resolve, waitMs));
                continue;
            }

            const friendlyError = toFriendlyNetworkError(error);
            console.error('API Error:', friendlyError);
            throw friendlyError;
        }
    }

    throw toFriendlyNetworkError(lastError);
};

/**
 * Auth API - Xác thực
 */
export const authAPI = {
    login: async (username, password) => {
        let response;
        try {
            response = await fetchWithTimeout(`${API_BASE_URL}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password }),
            });
        } catch (error) {
            throw toFriendlyNetworkError(error);
        }

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Đăng nhập thất bại');
        }

        const data = await response.json();
        setToken(data.token);
        setUser({
            id: data.id,
            username: data.username,
            fullName: data.fullName,
            email: data.email,
            roles: data.roles,
            tutorialCompleted: data.tutorialCompleted,
            phone: data.phone,
            avatar: data.avatar,
        });
        return data;
    },
    register: async (registerData) => {
        let response;
        try {
            response = await fetchWithTimeout(`${API_BASE_URL}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(registerData),
            });
        } catch (error) {
            throw toFriendlyNetworkError(error);
        }

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Đăng ký thất bại');
        }

        return await response.json();
    },
    getRegistrationMode: async () => {
        let response;
        try {
            response = await fetchWithTimeout(`${API_BASE_URL}/api/auth/registration-mode`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
            });
        } catch (error) {
            throw toFriendlyNetworkError(error);
        }

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.message || 'Không lấy được trạng thái đăng ký');
        }

        return await response.json();
    },
    check: () => fetchAPI('/api/auth/check'),
    getRegistrationSettings: () => fetchAPI('/api/auth/registration-settings'),
    updateRegistrationSettings: (data) => fetchAPI('/api/auth/registration-settings', {
        method: 'PUT',
        body: JSON.stringify(data),
    }),
    logout: logout,
};

/**
 * Resource Type API - Loại tài nguyên (Metadata-driven)
 */
export const resourceTypeAPI = {
    getAll: () => fetchAPI('/api/resource-types'),
    getById: (id) => fetchAPI(`/api/resource-types/${id}`),
    getByCode: (code) => fetchAPI(`/api/resource-types/code/${code}`),
    create: (data) => fetchAPI('/api/resource-types', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    update: (id, data) => fetchAPI(`/api/resource-types/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }),
    delete: (id) => fetchAPI(`/api/resource-types/${id}`, {
        method: 'DELETE',
    }),
};

/**
 * Module Catalog API - Danh mục module ERP đa lĩnh vực
 */
export const moduleAPI = {
    getCatalog: () => fetchAPI('/api/modules/catalog'),
};

/**
 * Resource Type Template API - Thư viện template loại tài nguyên
 */
export const typeTemplateAPI = {
    getAll: () => fetchAPI('/api/type-templates'),
    create: (data) => fetchAPI('/api/type-templates', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => fetchAPI(`/api/type-templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id) => fetchAPI(`/api/type-templates/${id}`, { method: 'DELETE' }),
};

/**
 * Resource API - Tài nguyên
 */
export const resourceAPI = {
    getAll: () => fetchAPI('/api/resources'),
    getById: (id) => fetchAPI(`/api/resources/${id}`),
    create: (data) => fetchAPI('/api/resources', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    update: (id, data) => fetchAPI(`/api/resources/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }),
    delete: (id) => fetchAPI(`/api/resources/${id}`, {
        method: 'DELETE',
    }),
    uploadImage: (id, file) => {
        const formData = new FormData();
        formData.append('file', file);
        return fetchAPI(`/api/resources/${id}/image`, {
            method: 'POST',
            body: formData,
        });
    },
    uploadImages: (id, files = []) => {
        const formData = new FormData();
        files.forEach((file) => formData.append('files', file));
        return fetchAPI(`/api/resources/${id}/images`, {
            method: 'POST',
            body: formData,
        });
    },
};

/**
 * Booking API - Đặt lịch
 */
export const bookingAPI = {
    getAll: () => fetchAPI('/api/bookings'),
    getById: (id) => fetchAPI(`/api/bookings/${id}`),
    getByResource: (resourceId) => fetchAPI(`/api/bookings/resource/${resourceId}`),
    create: (data) => fetchAPI('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    update: (id, data) => fetchAPI(`/api/bookings/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }),
    delete: (id) => fetchAPI(`/api/bookings/${id}`, {
        method: 'DELETE',
    }),
    confirm: (id) => fetchAPI(`/api/bookings/${id}/confirm`, {
        method: 'PUT',
    }),
    cancel: (id, data) => fetchAPI(`/api/bookings/${id}/cancel`, {
        method: 'PUT',
        body: JSON.stringify(data || {}),
    }),
    complete: (id) => fetchAPI(`/api/bookings/${id}/complete`, {
        method: 'PUT',
    }),
    checkAvailability: (data) => fetchAPI('/api/bookings/check-availability', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    calculatePrice: (data) => fetchAPI('/api/bookings/calculate-price', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
};

/**
 * Payment API - Thanh toán VNPay/QR
 */
export const paymentAPI = {
    getMethods: () => fetchAPI('/api/payments/methods'),
    createVnpay: (
        bookingId,
        bankCode,
        returnUrl,
        paymentMode = 'FULL',
        depositPercent = null,
        depositAmount = null,
        sendPaymentLinkEmail = false,
        receiverEmail = null
    ) => fetchAPI('/api/payments/vnpay/create', {
        method: 'POST',
        body: JSON.stringify({
            bookingId,
            bankCode,
            returnUrl,
            paymentMode,
            depositPercent,
            depositAmount,
            sendPaymentLinkEmail,
            receiverEmail,
        }),
    }),
    createQr: (bookingId, paymentMode = 'FULL', depositPercent = null, depositAmount = null) => fetchAPI('/api/payments/qr/create', {
        method: 'POST',
        body: JSON.stringify({ bookingId, paymentMode, depositPercent, depositAmount }),
    }),
    confirmQr: (bookingId, gatewayTxnRef) => fetchAPI(`/api/payments/qr/${bookingId}/confirm`, {
        method: 'PUT',
        body: JSON.stringify({ gatewayTxnRef }),
    }),
    getPaymentStreamUrl: (bookingId) => {
        const token = getToken();
        if (!token) return null;
        return `${API_BASE_URL}/api/payments/${bookingId}/stream?token=${encodeURIComponent(token)}`;
    },
};

/**
 * Combo API - Gói dịch vụ
 */
export const comboAPI = {
    getAll: () => fetchAPI('/api/combos'),
    getApplicable: (resourceType, bookingAmount, durationMinutes = null, quantity = null) => {
        const params = new URLSearchParams({
            resourceType: String(resourceType || ''),
            bookingAmount: String(bookingAmount ?? 0),
        });
        if (durationMinutes != null) {
            params.set('durationMinutes', String(durationMinutes));
        }
        if (quantity != null) {
            params.set('quantity', String(quantity));
        }
        return fetchAPI(`/api/combos/applicable?${params.toString()}`);
    },
    getById: (id) => fetchAPI(`/api/combos/${id}`),
    create: (data) => fetchAPI('/api/combos', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    update: (id, data) => fetchAPI(`/api/combos/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }),
    delete: (id) => fetchAPI(`/api/combos/${id}`, {
        method: 'DELETE',
    }),
};

/**
 * Log API - Nhật ký hệ thống
 */
export const logAPI = {
    getAll: (type) => fetchAPI(`/api/logs${type ? `?type=${type}` : ''}`),
    create: (data) => fetchAPI('/api/logs', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
};

/**
 * User API - Người dùng
 */
export const userAPI = {
    getAllUsers: () => fetchAPI('/api/users'),
    createStaff: (data) => fetchAPI('/api/users/staff', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    getProfile: () => fetchAPI('/api/users/profile'),
    updateProfile: (data) => fetchAPI('/api/users/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
    }),
    uploadAvatar: (file) => {
        const formData = new FormData();
        formData.append('file', file);
        return fetchAPI('/api/users/profile/avatar', {
            method: 'POST',
            body: formData,
        });
    },
    changePassword: (currentPassword, newPassword) => fetchAPI('/api/users/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
    }),
    completeTutorial: () => fetchAPI('/api/users/complete-tutorial', {
        method: 'POST',
    }),
};

/**
 * Material API - Vật tư tiêu hao
 */
export const materialAPI = {
    getAll: () => fetchAPI('/api/materials'),
    getById: (id) => fetchAPI(`/api/materials/${id}`),
    getByResourceType: (typeId) => fetchAPI(`/api/materials/resource-type/${typeId}`),
    getPreviewByResource: (resourceId) => fetchAPI(`/api/materials/preview/resource/${resourceId}`),
    create: (data) => fetchAPI('/api/materials', {
        method: 'POST',
        body: JSON.stringify(data),
    }),
    update: (id, data) => fetchAPI(`/api/materials/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
    }),
    delete: (id) => fetchAPI(`/api/materials/${id}`, {
        method: 'DELETE',
    }),
    uploadImage: (id, file) => {
        const formData = new FormData();
        formData.append('file', file);
        return fetchAPI(`/api/materials/${id}/image`, {
            method: 'POST',
            body: formData,
        });
    },
    getUsageLogs: (bookingId) => fetchAPI(`/api/materials/usage/${bookingId}`),
    getPending: () => fetchAPI('/api/materials/pending'),
    getHistory: (limit = 200) => fetchAPI(`/api/materials/history?limit=${limit}`),
    confirmUsage: (logId) => fetchAPI(`/api/materials/usage/${logId}/confirm`, {
        method: 'PUT',
    }),
    skipUsage: (logId) => fetchAPI(`/api/materials/usage/${logId}/skip`, {
        method: 'PUT',
    }),
};

export const materialCategoryAPI = {
    getAll: () => fetchAPI('/api/material-categories'),
    create: (data) => fetchAPI('/api/material-categories', { method: 'POST', body: JSON.stringify(data) }),
    update: (id, data) => fetchAPI(`/api/material-categories/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id) => fetchAPI(`/api/material-categories/${id}`, { method: 'DELETE' }),
};

export const invoiceAPI = {
    getAll: () => fetchAPI('/api/invoices'),
    getById: (id) => fetchAPI(`/api/invoices/${id}`),
    getByBookingId: (bookingId) => fetchAPI(`/api/invoices/by-booking/${bookingId}`),
    addExtraItem: (bookingId, data) => fetchAPI(`/api/invoices/by-booking/${bookingId}/extra-items`, {
        method: 'POST', body: JSON.stringify(data),
    }),
    removeExtraItem: (bookingId, lineIndex) => fetchAPI(`/api/invoices/by-booking/${bookingId}/extra-items/${lineIndex}`, {
        method: 'DELETE',
    }),
    markPaid: (bookingId) => fetchAPI(`/api/invoices/by-booking/${bookingId}/mark-paid`, { method: 'PUT' }),
    /** Thanh toán tiền mặt trực tiếp */
    markPaidCash: (bookingId, data) => fetchAPI(`/api/invoices/by-booking/${bookingId}/mark-paid-cash`, {
        method: 'PUT', body: JSON.stringify(data || {}),
    }),
    cancelInvoice: (bookingId, data) => fetchAPI(`/api/invoices/by-booking/${bookingId}/cancel`, {
        method: 'PUT', body: JSON.stringify(data || {}),
    }),
    /** URL SSE stream – dùng để theo dõi kết quả VNPay/QR real-time (cùng quy tắc token với paymentAPI) */
    getPaymentStreamUrl: (bookingId) => {
        const token = getToken();
        if (!token) return null;
        return `${API_BASE_URL}/api/payments/${bookingId}/stream?token=${encodeURIComponent(token)}`;
    },
};

const api = {
    authAPI,
    resourceTypeAPI,
    resourceAPI,
    bookingAPI,
    paymentAPI,
    comboAPI,
    logAPI,
    userAPI,
    materialAPI,
    materialCategoryAPI,
    invoiceAPI,
};

export default api;
