package com.booking.service.pricing.decorator;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Decorator tính phụ phí ngày lễ (Holiday Surcharge)
 * 
 * Áp dụng: Cộng thêm phí khi đặt lịch vào ngày lễ
 * VD: Tăng 30% vào ngày lễ
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component
public class HolidayDecorator implements PriceDecorator {

    private static final BigDecimal DEFAULT_SURCHARGE_RATE = new BigDecimal("0.30"); // 30%

    private BigDecimal surchargeRate;

    public HolidayDecorator() {
        this.surchargeRate = DEFAULT_SURCHARGE_RATE;
    }

    @Override
    public BigDecimal decorate(BigDecimal basePrice) {
        BigDecimal surcharge = basePrice.multiply(surchargeRate).setScale(0, RoundingMode.HALF_UP);
        return basePrice.add(surcharge);
    }

    @Override
    public String getDescription() {
        return "Phụ thu ngày lễ 30%";
    }
}
