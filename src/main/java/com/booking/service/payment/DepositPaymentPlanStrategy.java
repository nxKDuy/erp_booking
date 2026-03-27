package com.booking.service.payment;

import com.booking.entity.Booking;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;

@Component
public class DepositPaymentPlanStrategy implements PaymentPlanStrategy {

    private static final int DEFAULT_DEPOSIT_PERCENT = 30;

    @Override
    public boolean supports(String mode) {
        return "DEPOSIT".equalsIgnoreCase(mode);
    }

    @Override
    public PaymentPlan createPlan(Booking booking, Integer depositPercent, BigDecimal depositAmount) {
        BigDecimal total = booking.getTotalPrice() != null ? booking.getTotalPrice() : BigDecimal.ZERO;
        BigDecimal remaining = booking.getRemainingAmount() != null ? booking.getRemainingAmount() : BigDecimal.ZERO;

        if (remaining.compareTo(BigDecimal.ZERO) > 0) {
            throw new IllegalArgumentException("Đơn đã có công nợ. Vui lòng chọn thanh toán toàn phần để tất toán.");
        }

        BigDecimal payable;
        Integer resolvedPercent;

        if (depositAmount != null && depositAmount.compareTo(BigDecimal.ZERO) > 0) {
            payable = normalizeAmount(depositAmount, total);
            resolvedPercent = payable.multiply(BigDecimal.valueOf(100))
                    .divide(total, 0, RoundingMode.HALF_UP)
                    .intValue();
        } else {
            int percent = normalizePercent(resolvePercent(booking, depositPercent));
            payable = total
                    .multiply(BigDecimal.valueOf(percent))
                    .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP);
            resolvedPercent = percent;
        }

        BigDecimal remainingAfter = total.subtract(payable).max(BigDecimal.ZERO);

        return new PaymentPlan(
                "DEPOSIT",
                resolvedPercent,
                payable,
                payable,
                remainingAfter,
                "Thanh toán đặt cọc");
    }

    private BigDecimal normalizeAmount(BigDecimal amount, BigDecimal total) {
        if (amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Số tiền cọc phải lớn hơn 0.");
        }
        if (amount.compareTo(total) >= 0) {
            throw new IllegalArgumentException("Số tiền cọc phải nhỏ hơn tổng tiền booking.");
        }
        return amount.setScale(0, RoundingMode.HALF_UP);
    }

    private int resolvePercent(Booking booking, Integer percentInput) {
        if (percentInput != null) {
            return percentInput;
        }
        if (booking.getResource() != null
                && booking.getResource().getDynamicAttributes() != null
                && booking.getResource().getDynamicAttributes().get("depositPercent") instanceof Number n) {
            return n.intValue();
        }
        return DEFAULT_DEPOSIT_PERCENT;
    }

    private int normalizePercent(int percent) {
        if (percent < 10) {
            return 10;
        }
        if (percent > 90) {
            return 90;
        }
        return percent;
    }
}
