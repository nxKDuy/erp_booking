package com.booking.service.pricing.decorator;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Decorator tính phí dịch vụ (Service Fee)
 * 
 * Áp dụng: Cộng thêm phí dịch vụ cố định hoặc theo %
 * 
 * VD 1: Phí dịch vụ 5% trên giá gốc
 * VD 2: Phí dịch vụ cố định 50,000 VNĐ
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component
public class ServiceFeeDecorator implements PriceDecorator {

    /**
     * Tỷ lệ phí dịch vụ mặc định (5%)
     */
    private static final BigDecimal DEFAULT_FEE_RATE = new BigDecimal("0.05"); // 5%

    private BigDecimal feeRate;
    private BigDecimal fixedFee; // Phí cố định (nếu có)
    private boolean isPercentage; // true = tính theo %, false = phí cố định

    /**
     * Constructor mặc định - Phí dịch vụ 5%
     */
    public ServiceFeeDecorator() {
        this.feeRate = DEFAULT_FEE_RATE;
        this.isPercentage = true;
    }

    /**
     * Constructor tính phí theo % (phần trăm)
     * 
     * @param feeRate Tỷ lệ phí (VD: 0.05 = 5%)
     */
    public ServiceFeeDecorator(BigDecimal feeRate) {
        if (feeRate.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Tỷ lệ phí không được âm");
        }
        this.feeRate = feeRate;
        this.isPercentage = true;
    }

    /**
     * Constructor tính phí cố định
     * 
     * @param fixedFee   Số tiền phí cố định
     * @param isFixedFee Đặt true để dùng phí cố định
     */
    public ServiceFeeDecorator(BigDecimal fixedFee, boolean isFixedFee) {
        if (fixedFee.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Phí cố định không được âm");
        }
        this.fixedFee = fixedFee;
        this.isPercentage = !isFixedFee;
    }

    /**
     * Tính giá sau khi cộng phí dịch vụ
     * 
     * @param basePrice Giá gốc
     * @return Giá sau khi cộng phí dịch vụ
     */
    @Override
    public BigDecimal decorate(BigDecimal basePrice) {
        if (basePrice == null || basePrice.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Giá gốc phải lớn hơn 0");
        }

        BigDecimal serviceFee;

        if (isPercentage) {
            // Tính phí theo % = Giá gốc × Tỷ lệ phí
            serviceFee = basePrice.multiply(feeRate)
                    .setScale(2, RoundingMode.HALF_UP);
        } else {
            // Phí cố định
            serviceFee = fixedFee;
        }

        // Giá cuối = Giá gốc + Phí dịch vụ
        return basePrice.add(serviceFee)
                .setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    public String getDescription() {
        if (isPercentage) {
            int percentage = feeRate.multiply(new BigDecimal("100")).intValue();
            return "Phí dịch vụ " + percentage + "%";
        } else {
            return "Phí dịch vụ cố định " + fixedFee.toPlainString() + " VNĐ";
        }
    }

    /**
     * Tính số tiền phí riêng lẻ
     * 
     * @param basePrice Giá gốc
     * @return Số tiền phí dịch vụ
     */
    public BigDecimal calculateServiceFee(BigDecimal basePrice) {
        if (isPercentage) {
            return basePrice.multiply(feeRate)
                    .setScale(2, RoundingMode.HALF_UP);
        } else {
            return fixedFee;
        }
    }

    // Getters và Setters
    public BigDecimal getFeeRate() {
        return feeRate;
    }

    public void setFeeRate(BigDecimal feeRate) {
        this.feeRate = feeRate;
    }

    public BigDecimal getFixedFee() {
        return fixedFee;
    }

    public void setFixedFee(BigDecimal fixedFee) {
        this.fixedFee = fixedFee;
    }

    public boolean isPercentage() {
        return isPercentage;
    }

    public void setPercentage(boolean percentage) {
        isPercentage = percentage;
    }
}
