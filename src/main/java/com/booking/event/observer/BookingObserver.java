package com.booking.event.observer;

import com.booking.event.BookingCancelledEvent;
import com.booking.event.BookingCompletedEvent;
import com.booking.event.BookingSuccessEvent;

/**
 * Interface Observer Pattern - Lắng nghe sự kiện booking
 *
 * Các class implement interface này sẽ được thông báo
 * khi có sự kiện BookingSuccessEvent, BookingCancelledEvent,
 * hoặc BookingCompletedEvent xảy ra.
 *
 * @author Dynamic Booking Team
 * @version 2.0
 */
public interface BookingObserver {

    /**
     * Phương thức được gọi khi có sự kiện booking success
     *
     * @param event Sự kiện booking thành công
     */
    void onBookingSuccess(BookingSuccessEvent event);

    /**
     * Phương thức được gọi khi booking bị hủy
     * Default: không làm gì (để không bắt buộc observer cũ phải implement)
     *
     * @param event Sự kiện booking bị hủy
     */
    default void onBookingCancelled(BookingCancelledEvent event) {
        // Default: do nothing - override nếu cần xử lý cancel
    }

    /**
     * Phương thức được gọi khi booking hoàn thành (COMPLETED)
     * Default: không làm gì — MaterialDeductionObserver sẽ override
     *
     * @param event Sự kiện booking hoàn thành
     */
    default void onBookingCompleted(BookingCompletedEvent event) {
        // Default: do nothing - override nếu cần xử lý khi booking hoàn thành
    }

    /**
     * Lấy tên của observer (để logging)
     *
     * @return Tên observer
     */
    String getObserverName();
}
