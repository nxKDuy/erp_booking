package com.booking.event;

import com.booking.entity.Booking;

/**
 * Event được phát ra khi một booking được tạo thành công
 * 
 * Sử dụng trong Observer Pattern để thông báo cho các listener
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
public class BookingSuccessEvent {

    private final Booking booking;
    private final String eventType;
    private final long timestamp;

    public BookingSuccessEvent(Booking booking) {
        this.booking = booking;
        this.eventType = "BOOKING_SUCCESS";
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
        return "BookingSuccessEvent{" +
                "bookingId=" + (booking != null ? booking.getId() : null) +
                ", eventType='" + eventType + '\'' +
                ", timestamp=" + timestamp +
                '}';
    }
}
