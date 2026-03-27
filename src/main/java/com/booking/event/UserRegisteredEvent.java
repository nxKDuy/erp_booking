package com.booking.event;

import com.booking.entity.User;

/**
 * Event được phát ra khi một user đăng ký thành công
 *
 * Sử dụng trong Observer Pattern để thông báo cho các listener
 * (gửi email chào mừng, ghi log đăng ký, ...)
 */
public class UserRegisteredEvent {

    private final User user;
    private final String eventType;
    private final long timestamp;

    public UserRegisteredEvent(User user) {
        this.user = user;
        this.eventType = "USER_REGISTERED";
        this.timestamp = System.currentTimeMillis();
    }

    public User getUser() {
        return user;
    }

    public String getEventType() {
        return eventType;
    }

    public long getTimestamp() {
        return timestamp;
    }

    @Override
    public String toString() {
        return "UserRegisteredEvent{" +
                "userId=" + (user != null ? user.getId() : null) +
                ", username=" + (user != null ? user.getUsername() : null) +
                ", eventType='" + eventType + '\'' +
                ", timestamp=" + timestamp +
                '}';
    }
}
