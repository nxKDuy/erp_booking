export const PAYMENT_NOTIFICATION_STORAGE_KEY = 'booking.payment.notifications';
export const PAYMENT_NOTIFICATION_UPDATED_EVENT = 'payment-notification-updated';

export const readPaymentNotifications = () => {
    try {
        const raw = localStorage.getItem(PAYMENT_NOTIFICATION_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
        return [];
    }
};

export const writePaymentNotifications = (items = []) => {
    const normalized = Array.isArray(items) ? items : [];
    try {
        localStorage.setItem(PAYMENT_NOTIFICATION_STORAGE_KEY, JSON.stringify(normalized));
    } catch (_) {
        // ignore storage quota errors
    }
    window.dispatchEvent(new CustomEvent(PAYMENT_NOTIFICATION_UPDATED_EVENT));
    return normalized;
};

export const appendPaymentNotificationStore = (notification) => {
    const current = readPaymentNotifications();
    const next = [notification, ...current].slice(0, 50);
    return writePaymentNotifications(next);
};

export const markPaymentNotificationReadById = (id) => {
    const current = readPaymentNotifications();
    const next = current.map((item) => (item.id === id ? { ...item, read: true } : item));
    return writePaymentNotifications(next);
};

export const markAllPaymentNotificationsRead = () => {
    const current = readPaymentNotifications();
    const next = current.map((item) => ({ ...item, read: true }));
    return writePaymentNotifications(next);
};

export const clearReadPaymentNotifications = () => {
    const current = readPaymentNotifications();
    const next = current.filter((item) => !item.read);
    return writePaymentNotifications(next);
};
