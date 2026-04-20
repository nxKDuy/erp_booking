/**
 * Đồng bộ giữa Đặt lịch · Hóa đơn · Lịch tài nguyên (custom events + điều hướng tab Hóa đơn).
 */

export const BILL_NAV_EVENT = 'navigate-to-bill-payment';
export const BILL_NAV_STORAGE_KEY = 'booking.bill.nav';
export const BOOKING_DETAIL_NAV_EVENT = 'navigate-to-booking-detail';
export const BOOKING_DETAIL_STORAGE_KEY = 'booking.admin.openBookingDetail';
export const BOOKING_DOMAIN_SYNC_EVENT = 'booking-domain-sync';

/**
 * Chuyển sang tab Hóa đơn (AdminLayout) và mở chi tiết / form thanh toán (BillManagement đọc sessionStorage + event).
 */
export function navigateToBillPayment(bookingId, autoOpenPayment = true) {
    if (!bookingId) return;
    const payload = {
        bookingId,
        autoOpenPayment: Boolean(autoOpenPayment),
        ts: Date.now(),
    };
    try {
        sessionStorage.setItem(BILL_NAV_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // ignore
    }
    window.dispatchEvent(new CustomEvent(BILL_NAV_EVENT, { detail: payload }));
}

/**
 * Chuyển sang tab Đặt lịch và mở modal chi tiết booking (BookingManagement đọc sessionStorage + event).
 */
export function navigateToBookingDetail(bookingId) {
    if (!bookingId) return;
    const payload = {
        bookingId: String(bookingId),
        ts: Date.now(),
    };
    try {
        sessionStorage.setItem(BOOKING_DETAIL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // ignore
    }
    window.dispatchEvent(new CustomEvent(BOOKING_DETAIL_NAV_EVENT, { detail: payload }));
}

/**
 * Báo các màn hình khác cần làm mới dữ liệu booking/hóa đơn (giá, trạng thái thanh toán, v.v.).
 */
export function dispatchBookingDomainSync(detail = {}) {
    window.dispatchEvent(new CustomEvent(BOOKING_DOMAIN_SYNC_EVENT, {
        detail: { ...detail, ts: Date.now() },
    }));
}
