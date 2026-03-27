package com.booking.service.availability;

import com.booking.entity.Resource;

import java.time.LocalDateTime;

/**
 * Template Method Pattern cho availability check:
 * - validate đầu vào chung
 * - thực thi thuật toán cụ thể ở subclass
 */
public abstract class AbstractAvailabilityStrategy implements AvailabilityStrategy {

    @Override
    public final AvailabilityCheckResult check(Resource resource, LocalDateTime startTime, LocalDateTime endTime) {
        if (resource == null) {
            return new AvailabilityCheckResult(false, getCode(), "Resource không hợp lệ", 0, 1);
        }
        if (startTime == null || endTime == null || !endTime.isAfter(startTime)) {
            return new AvailabilityCheckResult(false, getCode(), "Khoảng thời gian không hợp lệ", 0, 1);
        }
        return doCheck(resource, startTime, endTime);
    }

    protected abstract AvailabilityCheckResult doCheck(Resource resource, LocalDateTime startTime, LocalDateTime endTime);
}
