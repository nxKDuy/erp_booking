package com.booking.service.pricing;

import com.booking.entity.Resource;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;

/**
 * Smart Flex Pricing Strategy
 * - Tính song song HOURLY và DAILY
 * - Chọn mức giá thấp hơn cho khách hàng
 */
@Component("SMART_FLEX")
public class SmartFlexStrategy implements PricingStrategy {

    private static final String STRATEGY_NAME = "SMART_FLEX";

    @Override
    public BigDecimal calculatePrice(Resource resource, LocalDateTime startTime, LocalDateTime endTime) {
        if (resource == null || startTime == null || endTime == null) {
            throw new IllegalArgumentException("Resource, startTime và endTime không được null");
        }
        if (!endTime.isAfter(startTime)) {
            throw new IllegalArgumentException("Thời gian kết thúc phải sau thời gian bắt đầu");
        }
        if (resource.getBasePrice() == null || resource.getBasePrice().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Giá cơ bản phải lớn hơn 0");
        }

        Duration duration = Duration.between(startTime, endTime);
        long totalMinutes = Math.max(1, duration.toMinutes());

        BigDecimal hourlyHours = BigDecimal.valueOf(totalMinutes)
                .divide(BigDecimal.valueOf(60), 4, RoundingMode.HALF_UP);
        BigDecimal hourlyPrice = resource.getBasePrice()
                .multiply(hourlyHours)
                .setScale(0, RoundingMode.HALF_UP);

        BigDecimal days = BigDecimal.valueOf(totalMinutes)
                .divide(BigDecimal.valueOf(24 * 60L), 4, RoundingMode.HALF_UP)
                .setScale(0, RoundingMode.CEILING);
        if (days.compareTo(BigDecimal.ONE) < 0) {
            days = BigDecimal.ONE;
        }
        BigDecimal dailyPrice = resource.getBasePrice()
                .multiply(days)
                .setScale(0, RoundingMode.HALF_UP);

        return hourlyPrice.min(dailyPrice);
    }

    @Override
    public String getStrategyName() {
        return STRATEGY_NAME;
    }
}
