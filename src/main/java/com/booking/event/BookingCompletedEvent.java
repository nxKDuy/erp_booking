package com.booking.event;

import com.booking.entity.Booking;

/**
 * Event được phát ra khi một booking được hoàn thành (COMPLETED)
 *
 * Sử dụng trong Observer Pattern để trigger trừ vật tư tiêu hao.
 * MaterialDeductionObserver sẽ lắng nghe event này để xử lý vật tư.
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
public class BookingCompletedEvent {

    private final Booking booking;
    private final String eventType;
    private final long timestamp;

    public BookingCompletedEvent(Booking booking) {
        this.booking = booking;
        this.eventType = "BOOKING_COMPLETED";
        this.timestamp = System.currentTimeMillis();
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

    @Override
    public String toString() {
        return "BookingCompletedEvent{" +
                "bookingId=" + (booking != null ? booking.getId() : null) +
                ", eventType='" + eventType + '\'' +
                ", timestamp=" + timestamp +
                '}';
    }
}
