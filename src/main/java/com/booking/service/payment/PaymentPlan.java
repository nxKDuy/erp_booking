package com.booking.service.payment;

import java.math.BigDecimal;

/**
 * Kết quả tính toán kế hoạch thanh toán cho booking.
 */
public class PaymentPlan {

    private final String mode;
    private final Integer depositPercent;
    private final BigDecimal depositAmount;
    private final BigDecimal payableAmount;
    private final BigDecimal remainingAfterPayment;
    private final String displayName;

    public PaymentPlan(String mode, Integer depositPercent, BigDecimal depositAmount, BigDecimal payableAmount,
            BigDecimal remainingAfterPayment, String displayName) {
        this.mode = mode;
        this.depositPercent = depositPercent;
        this.depositAmount = depositAmount;
        this.payableAmount = payableAmount;
        this.remainingAfterPayment = remainingAfterPayment;
        this.displayName = displayName;
    }

    public String getMode() {
        return mode;
    }

    public Integer getDepositPercent() {
        return depositPercent;
    }

    public BigDecimal getDepositAmount() {
        return depositAmount;
    }

    public BigDecimal getPayableAmount() {
        return payableAmount;
    }

    public BigDecimal getRemainingAfterPayment() {
        return remainingAfterPayment;
    }

    public String getDisplayName() {
        return displayName;
    }
}
