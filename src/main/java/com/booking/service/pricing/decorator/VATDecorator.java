package com.booking.service.pricing.decorator;

import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Decorator tính thuế VAT (Value Added Tax)
 * 
 * Áp dụng: Cộng thêm % VAT vào giá gốc
 * Công thức: Giá cuối = Giá gốc + (Giá gốc × % VAT)
 * 
 * VD: Giá gốc 1,000,000 VNĐ, VAT 10%
 * → Giá cuối = 1,000,000 + 100,000 = 1,100,000 VNĐ
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component
public class VATDecorator implements PriceDecorator {

    /**
     * Tỷ lệ VAT mặc định (10%)
     * Có thể thay đổi theo quy định pháp luật
     */
    private static final BigDecimal DEFAULT_VAT_RATE = new BigDecimal("0.10"); // 10%

    private BigDecimal vatRate;

    /**
     * Constructor mặc định - Sử dụng VAT 10%
     */
    public VATDecorator() {
        this.vatRate = DEFAULT_VAT_RATE;
    }

    /**
     * Constructor cho phép custom tỷ lệ VAT
     * 
     * @param vatRate Tỷ lệ VAT (VD: 0.10 = 10%, 0.08 = 8%)
     */
    public VATDecorator(BigDecimal vatRate) {
        if (vatRate.compareTo(BigDecimal.ZERO) < 0 || vatRate.compareTo(BigDecimal.ONE) > 0) {
            throw new IllegalArgumentException("Tỷ lệ VAT phải nằm trong khoảng 0-1");
        }
        this.vatRate = vatRate;
    }

    /**
     * Tính giá sau khi cộng VAT
     * 
     * @param basePrice Giá gốc
     * @return Giá sau khi cộng VAT
     */
    @Override
    public BigDecimal decorate(BigDecimal basePrice) {
        if (basePrice == null || basePrice.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Giá gốc phải lớn hơn 0");
        }

        // Tính số tiền VAT = Giá gốc × Tỷ lệ VAT
        BigDecimal vatAmount = basePrice.multiply(vatRate)
                .setScale(2, RoundingMode.HALF_UP);

        // Giá cuối = Giá gốc + VAT
        return basePrice.add(vatAmount)
                .setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    public String getDescription() {
        int percentage = vatRate.multiply(new BigDecimal("100")).intValue();
        return "VAT " + percentage + "%";
    }

    /**
     * Tính số tiền VAT riêng lẻ (không cộng vào giá gốc)
     * 
     * @param basePrice Giá gốc
     * @return Số tiền VAT
     */
    public BigDecimal calculateVATAmount(BigDecimal basePrice) {
        return basePrice.multiply(vatRate)
                .setScale(2, RoundingMode.HALF_UP);
    }

    // Getter và Setter
    public BigDecimal getVatRate() {
        return vatRate;
    }

    public void setVatRate(BigDecimal vatRate) {
        this.vatRate = vatRate;
    }
}
