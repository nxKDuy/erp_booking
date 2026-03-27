package com.booking.service.factory;

import com.booking.dto.BookingRequest;
import com.booking.entity.Booking;
import com.booking.entity.Resource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Component("CUSTOM_UNIT_FACTORY")
public class CustomUnitBookingFactory implements BookingFactory {

    private static final Logger logger = LoggerFactory.getLogger(CustomUnitBookingFactory.class);
    private static final int DEFAULT_UNIT_MINUTES = 60;

    @Override
    public Booking createBooking(BookingRequest request, Resource resource,
                                 BigDecimal calculatedPrice, List<String> appliedDecorators) {
        validate(request, resource);

        int unitMinutes = resolveUnitMinutes(resource);
        String unitLabel = resolveUnitLabel(resource, unitMinutes);

        long totalMinutes = Duration.between(request.getStartTime(), request.getEndTime()).toMinutes();
        long units = Math.max(1, (long) Math.ceil(totalMinutes / (double) unitMinutes));

        Booking booking = new Booking();
        booking.setResource(resource);
        booking.setStartTime(request.getStartTime());
        booking.setEndTime(request.getEndTime());
        booking.setCustomerName(request.getCustomerName());
        booking.setCustomerEmail(request.getCustomerEmail());
        booking.setCustomerPhone(request.getCustomerPhone());
        booking.setPricingStrategy("CUSTOM_UNIT");
        booking.setTotalPrice(calculatedPrice);
        booking.setAppliedDecorators(appliedDecorators);
        booking.setStatus("CONFIRMED");
        booking.setPaymentMethod("NONE");
        booking.setPaymentStatus("UNPAID");

        String baseNotes = request.getNotes() != null ? request.getNotes() : "";
        String unitInfo = String.format("[Dat theo don vi tuy chinh: %d %s | Gia/%s: %s VNĐ]",
                units, unitLabel, unitLabel, resource.getBasePrice().toPlainString());
        booking.setNotes(baseNotes.isEmpty() ? unitInfo : baseNotes + " " + unitInfo);

        logger.info("📦 CustomUnitBookingFactory: Tạo booking {} {} cho tài nguyên '{}'",
                units, unitLabel, resource.getName());

        return booking;
    }

    @Override
    public void validate(BookingRequest request, Resource resource) {
        if (request.getStartTime() == null || request.getEndTime() == null) {
            throw new IllegalArgumentException("Thời gian bắt đầu và kết thúc không được null");
        }
        if (!request.getEndTime().isAfter(request.getStartTime())) {
            throw new IllegalArgumentException("Thời gian kết thúc phải sau thời gian bắt đầu");
        }
        if (request.getCustomerName() == null || request.getCustomerName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên khách hàng không được để trống");
        }

        int unitMinutes = resolveUnitMinutes(resource);
        if (unitMinutes < 15) {
            throw new IllegalArgumentException("CUSTOM_UNIT yêu cầu billingUnitMinutes tối thiểu 15 phút");
        }
    }

    @Override
    public String getType() {
        return "CUSTOM_UNIT";
    }

    private int resolveUnitMinutes(Resource resource) {
        Map<String, Object> attrs = resource != null ? resource.getDynamicAttributes() : null;
        if (attrs == null) return DEFAULT_UNIT_MINUTES;

        Object raw = attrs.get("billingUnitMinutes");
        if (raw instanceof Number n) return Math.max(15, n.intValue());
        try {
            return Math.max(15, Integer.parseInt(String.valueOf(raw)));
        } catch (Exception ex) {
            return DEFAULT_UNIT_MINUTES;
        }
    }

    private String resolveUnitLabel(Resource resource, int unitMinutes) {
        Map<String, Object> attrs = resource != null ? resource.getDynamicAttributes() : null;
        if (attrs != null) {
            Object raw = attrs.get("billingUnitLabel");
            if (raw != null && !String.valueOf(raw).trim().isEmpty()) {
                return String.valueOf(raw).trim();
            }
        }
        return unitMinutes + " phut";
    }
}
