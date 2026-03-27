package com.booking.service.payment;

import com.booking.entity.Booking;

/**
 * Strategy Pattern: tính toán số tiền cần thanh toán theo chế độ.
 */
public interface PaymentPlanStrategy {

    /**
     * @param mode FULL/DEPOSIT
     */
    boolean supports(String mode);

    /**
     * @param booking        booking cần thanh toán
     * @param depositPercent tỷ lệ cọc (chỉ dùng cho DEPOSIT)
     * @param depositAmount  số tiền cọc cụ thể (chỉ dùng cho DEPOSIT)
     */
    PaymentPlan createPlan(Booking booking, Integer depositPercent, java.math.BigDecimal depositAmount);
}
