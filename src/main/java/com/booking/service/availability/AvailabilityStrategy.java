package com.booking.service.availability;

import com.booking.entity.Resource;

import java.time.LocalDateTime;

public interface AvailabilityStrategy {
    String getCode();

    AvailabilityCheckResult check(Resource resource, LocalDateTime startTime, LocalDateTime endTime);
}
