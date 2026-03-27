package com.booking.service.payment;

import com.booking.entity.Booking;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class FullPaymentPlanStrategy implements PaymentPlanStrategy {

    @Override
    public boolean supports(String mode) {
        return mode == null || mode.isBlank() || "FULL".equalsIgnoreCase(mode);
    }

    @Override
    public PaymentPlan createPlan(Booking booking, Integer depositPercent, BigDecimal depositAmount) {
        BigDecimal total = booking.getTotalPrice() != null ? booking.getTotalPrice() : BigDecimal.ZERO;
        BigDecimal remaining = booking.getRemainingAmount() != null ? booking.getRemainingAmount() : BigDecimal.ZERO;

        BigDecimal payable = remaining.compareTo(BigDecimal.ZERO) > 0 ? remaining : total;
        return new PaymentPlan(
                "FULL",
                null,
                null,
                payable,
                BigDecimal.ZERO,
                "Thanh toán toàn phần");
    }
}
