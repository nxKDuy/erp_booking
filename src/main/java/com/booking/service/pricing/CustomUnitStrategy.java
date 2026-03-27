package com.booking.service.pricing;

import com.booking.entity.Resource;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Map;

@Component("CUSTOM_UNIT")
public class CustomUnitStrategy implements PricingStrategy {

    private static final String STRATEGY_NAME = "CUSTOM_UNIT";
    private static final int DEFAULT_UNIT_MINUTES = 60;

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

        long totalMinutes = Duration.between(startTime, endTime).toMinutes();
        int unitMinutes = resolveUnitMinutes(resource);
        long units = (long) Math.ceil(totalMinutes / (double) unitMinutes);
        units = Math.max(units, 1);

        return resource.getBasePrice()
                .multiply(BigDecimal.valueOf(units))
                .setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    public String getStrategyName() {
        return STRATEGY_NAME;
    }

    private int resolveUnitMinutes(Resource resource) {
        Map<String, Object> attrs = resource.getDynamicAttributes();
        if (attrs == null) {
            return DEFAULT_UNIT_MINUTES;
        }

        Object raw = attrs.get("billingUnitMinutes");
        if (raw instanceof Number n) {
            return Math.max(15, n.intValue());
        }
        try {
            return Math.max(15, Integer.parseInt(String.valueOf(raw)));
        } catch (Exception ex) {
            return DEFAULT_UNIT_MINUTES;
        }
    }
}
