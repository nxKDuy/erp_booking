package com.booking.service.factory;

import com.booking.dto.BookingRequest;
import com.booking.entity.Booking;
import com.booking.entity.Resource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.util.List;

/**
 * SMART_FLEX factory: tự động tối ưu giữa HOURLY và DAILY.
 */
@Component("SMART_FLEX_FACTORY")
public class SmartFlexBookingFactory implements BookingFactory {

    private static final Logger logger = LoggerFactory.getLogger(SmartFlexBookingFactory.class);

    @Override
    public Booking createBooking(BookingRequest request, Resource resource,
            BigDecimal calculatedPrice, List<String> appliedDecorators) {
        validate(request, resource);

        long totalMinutes = Math.max(1, Duration.between(request.getStartTime(), request.getEndTime()).toMinutes());
        BigDecimal hourlyPrice = resource.getBasePrice()
                .multiply(BigDecimal.valueOf(totalMinutes).divide(BigDecimal.valueOf(60), 4, RoundingMode.HALF_UP))
                .setScale(0, RoundingMode.HALF_UP);

        BigDecimal days = BigDecimal.valueOf(totalMinutes)
                .divide(BigDecimal.valueOf(24 * 60L), 4, RoundingMode.HALF_UP)
                .setScale(0, RoundingMode.CEILING);
        if (days.compareTo(BigDecimal.ONE) < 0) {
            days = BigDecimal.ONE;
        }
        BigDecimal dailyPrice = resource.getBasePrice().multiply(days).setScale(0, RoundingMode.HALF_UP);
        String bestMode = hourlyPrice.compareTo(dailyPrice) <= 0 ? "HOURLY" : "DAILY";

        String baseNotes = request.getNotes() != null ? request.getNotes() : "";
        String flexInfo = String.format("[SMART_FLEX: tối ưu %s | Hourly=%sđ | Daily=%sđ]",
                bestMode,
                hourlyPrice.toPlainString(),
                dailyPrice.toPlainString());
        String finalNotes = baseNotes.isEmpty() ? flexInfo : baseNotes + " " + flexInfo;

        Booking booking = new Booking.BookingBuilder()
                .resource(resource)
                .timeFrame(request.getStartTime(), request.getEndTime())
                .customerInfo(request.getCustomerName(), request.getCustomerEmail(), request.getCustomerPhone())
                .priceAndStrategy(calculatedPrice, "SMART_FLEX")
                .applyDecorators(appliedDecorators)
                .status("CONFIRMED")
                .paymentInfo("NONE", "UNPAID", null)
                .moduleContext(request.getModuleContext())
                .notes(finalNotes)
                .build();

        logger.info("📦 SmartFlexBookingFactory: Tạo booking tối ưu {} cho tài nguyên '{}'",
                bestMode, resource.getName());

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
        long minutes = Duration.between(request.getStartTime(), request.getEndTime()).toMinutes();
        if (minutes < 60) {
            throw new IllegalArgumentException("SMART_FLEX yêu cầu thời lượng tối thiểu 60 phút");
        }
    }

    @Override
    public String getType() {
        return "SMART_FLEX";
    }
}
