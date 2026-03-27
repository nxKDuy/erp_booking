package com.booking.service.availability;

import com.booking.entity.Resource;
import com.booking.repository.BookingRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;

@Component("STRICT")
public class StrictNoOverlapAvailabilityStrategy extends AbstractAvailabilityStrategy {

    private final BookingRepository bookingRepository;

    @Value("${app.booking.cleanup-buffer-minutes:1}")
    private int defaultCleanupBufferMinutes;

    public StrictNoOverlapAvailabilityStrategy(BookingRepository bookingRepository) {
        this.bookingRepository = bookingRepository;
    }

    @Override
    public String getCode() {
        return "STRICT";
    }

    @Override
    protected AvailabilityCheckResult doCheck(Resource resource, LocalDateTime startTime, LocalDateTime endTime) {
        int cleanupBufferMinutes = resolveCleanupBufferMinutes(resource);
        LocalDateTime adjustedStart = startTime.minusMinutes(cleanupBufferMinutes);
        LocalDateTime adjustedEnd = endTime.plusMinutes(cleanupBufferMinutes);

        long overlapping = bookingRepository.countOverlappingBookings(resource.getId(), adjustedStart, adjustedEnd);
        boolean available = overlapping == 0;
        String message = available
                ? String.format("Khung giờ khả dụng (đệm chuẩn bị %d phút)", cleanupBufferMinutes)
                : String.format("Tài nguyên đã có lịch trùng hoặc chưa đủ thời gian chuẩn bị (%d phút)",
                        cleanupBufferMinutes);
        return new AvailabilityCheckResult(available, getCode(), message, overlapping, 1);
    }

    private int resolveCleanupBufferMinutes(Resource resource) {
        Map<String, Object> attrs = resource != null ? resource.getDynamicAttributes() : null;
        if (attrs != null) {
            Object cleanup = attrs.get("cleanupBufferMinutes");
            if (cleanup instanceof Number n) {
                return Math.max(0, n.intValue());
            }

            Object legacy = attrs.get("bufferMinutes");
            if (legacy instanceof Number n) {
                return Math.max(0, n.intValue());
            }
        }

        return Math.max(0, defaultCleanupBufferMinutes);
    }
}
