package com.booking.service.availability;

import com.booking.entity.Resource;
import com.booking.repository.BookingRepository;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.Map;

@Component("CAPACITY")
public class CapacityAvailabilityStrategy extends AbstractAvailabilityStrategy {

    private final BookingRepository bookingRepository;

    public CapacityAvailabilityStrategy(BookingRepository bookingRepository) {
        this.bookingRepository = bookingRepository;
    }

    @Override
    public String getCode() {
        return "CAPACITY";
    }

    @Override
    protected AvailabilityCheckResult doCheck(Resource resource, LocalDateTime startTime, LocalDateTime endTime) {
        int maxCapacity = resolveMaxCapacity(resource);
        long overlapping = bookingRepository.countOverlappingBookings(resource.getId(), startTime, endTime);
        boolean available = overlapping < maxCapacity;
        String message = available
                ? String.format("Khả dụng (%d/%d slot đã dùng)", overlapping, maxCapacity)
                : String.format("Đã đầy slot (%d/%d)", overlapping, maxCapacity);
        return new AvailabilityCheckResult(available, getCode(), message, overlapping, maxCapacity);
    }

    private int resolveMaxCapacity(Resource resource) {
        Map<String, Object> attrs = resource.getDynamicAttributes();
        if (attrs == null)
            return 1;
        Object obj = attrs.get("maxCapacity");
        if (obj instanceof Number n) {
            return Math.max(1, n.intValue());
        }
        return 1;
    }
}
