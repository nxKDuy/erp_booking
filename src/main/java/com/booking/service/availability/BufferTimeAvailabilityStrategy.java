package com.booking.service.availability;

import com.booking.entity.Resource;
import com.booking.repository.BookingRepository;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;

@Component("BUFFER")
public class BufferTimeAvailabilityStrategy extends AbstractAvailabilityStrategy {

    private final BookingRepository bookingRepository;

    public BufferTimeAvailabilityStrategy(BookingRepository bookingRepository) {
        this.bookingRepository = bookingRepository;
    }

    @Override
    public String getCode() {
        return "BUFFER";
    }

    @Override
    protected AvailabilityCheckResult doCheck(Resource resource, LocalDateTime startTime, LocalDateTime endTime) {
        int bufferMinutes = resolveBufferMinutes(resource);
        LocalDateTime adjustedStart = startTime.minusMinutes(bufferMinutes);
        LocalDateTime adjustedEnd = endTime.plusMinutes(bufferMinutes);

        long overlapping = bookingRepository.countOverlappingBookings(resource.getId(), adjustedStart, adjustedEnd);
        boolean available = overlapping == 0;
        String message = available
                ? "Khả dụng theo chính sách buffer"
                : String.format("Trùng lịch theo buffer %d phút", bufferMinutes);

        return new AvailabilityCheckResult(available, getCode(), message, overlapping, 1);
    }

    private int resolveBufferMinutes(Resource resource) {
        Map<String, Object> attrs = resource.getDynamicAttributes();
        if (attrs == null) return 15;
        Object obj = attrs.get("bufferMinutes");
        if (obj instanceof Number n) {
            return Math.max(0, n.intValue());
        }
        return 15;
    }
}
