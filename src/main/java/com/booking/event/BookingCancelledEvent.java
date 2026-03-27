package com.booking.event;

import com.booking.entity.Booking;

/**
 * Event được phát ra khi một booking bị hủy
 *
 * Sử dụng trong Observer Pattern để thông báo cho các listener
 * (đặc biệt InventoryObserver) phục hồi kho khi booking bị cancel
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
public class BookingCancelledEvent {

    private final Booking booking;
    private final String eventType;
    private final long timestamp;
    private final String reason;

    public BookingCancelledEvent(Booking booking, String reason) {
        this.booking = booking;
        this.eventType = "BOOKING_CANCELLED";
        this.timestamp = System.currentTimeMillis();
        this.reason = reason != null ? reason : "Không có lý do";
    }

    public BookingCancelledEvent(Booking booking) {
        this(booking, null);
    }

    public Booking getBooking() {
        return booking;
    }

    public String getEventType() {
        return eventType;
    }

    public long getTimestamp() {
        return timestamp;
    }

    public String getReason() {
        return reason;
    }

    @Override
    public String toString() {
        return "BookingCancelledEvent{" +
                "bookingId=" + (booking != null ? booking.getId() : null) +
                ", eventType='" + eventType + '\'' +
                ", reason='" + reason + '\'' +
                ", timestamp=" + timestamp +
                '}';
    }
}
