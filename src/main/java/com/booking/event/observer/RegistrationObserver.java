package com.booking.event.observer;

import com.booking.event.UserRegisteredEvent;

/**
 * Interface Observer Pattern — Lắng nghe sự kiện đăng ký người dùng
 *
 * Các class implement interface này sẽ được thông báo
 * khi có user đăng ký mới thành công.
 *
 * Tương tự BookingObserver nhưng dành cho Registration flow.
 */
public interface RegistrationObserver {

    /**
     * Được gọi khi user đăng ký thành công
     *
     * @param event Sự kiện đăng ký thành công
     */
    void onUserRegistered(UserRegisteredEvent event);

    /**
     * Tên observer — dùng để log/debug
     */
    String getObserverName();
}
