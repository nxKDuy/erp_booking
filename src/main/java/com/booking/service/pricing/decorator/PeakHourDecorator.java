package com.booking.service.pricing.decorator;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Decorator tính phí giờ cao điểm (Peak Hour Surcharge)
 * 
 * Áp dụng: Cộng thêm phí khi đặt lịch vào giờ cao điểm
 * VD: Tăng 20% vào giờ cao điểm (18:00 - 22:00)
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component
public class PeakHourDecorator implements PriceDecorator {

    /**
     * Tỷ lệ phụ phí giờ cao điểm mặc định (20%)
     */
    private static final BigDecimal DEFAULT_SURCHARGE_RATE = new BigDecimal("0.20"); // 20%

    private BigDecimal surchargeRate;

    public PeakHourDecorator() {
        this.surchargeRate = DEFAULT_SURCHARGE_RATE;
    }

    public PeakHourDecorator(BigDecimal surchargeRate) {
        if (surchargeRate.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tỷ lệ phụ phí không được âm");
        }
        this.surchargeRate = surchargeRate;
    }

    @Override
    public BigDecimal decorate(BigDecimal basePrice) {
        if (basePrice == null || basePrice.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Giá gốc phải lớn hơn 0");
        }

        // Tính phụ phí = Giá gốc × Tỷ lệ phụ phí
        BigDecimal surcharge = basePrice.multiply(surchargeRate)
                .setScale(2, RoundingMode.HALF_UP);

        // Giá cuối = Giá gốc + Phụ phí
        return basePrice.add(surcharge)
                .setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    public String getDescription() {
        int percentage = surchargeRate.multiply(new BigDecimal("100")).intValue();
        return "Phụ phí giờ cao điểm " + percentage + "%";
    }

    public BigDecimal getSurchargeRate() {
        return surchargeRate;
    }

    public void setSurchargeRate(BigDecimal surchargeRate) {
        this.surchargeRate = surchargeRate;
    }
}
