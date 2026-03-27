package com.booking.service.payment;

import com.booking.entity.Booking;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.junit.jupiter.api.Assertions.*;

class DepositPaymentPlanStrategyTest {

    private final DepositPaymentPlanStrategy strategy = new DepositPaymentPlanStrategy();

    @Test
    void shouldUseFixedDepositAmountWhenProvided() {
        Booking booking = new Booking();
        booking.setTotalPrice(new BigDecimal("5000000"));
        booking.setRemainingAmount(BigDecimal.ZERO);

        PaymentPlan plan = strategy.createPlan(booking, null, new BigDecimal("1500000"));

        assertEquals("DEPOSIT", plan.getMode());
        assertEquals(new BigDecimal("1500000"), plan.getDepositAmount());
        assertEquals(new BigDecimal("1500000"), plan.getPayableAmount());
        assertEquals(new BigDecimal("3500000"), plan.getRemainingAfterPayment());
        assertEquals(30, plan.getDepositPercent());
    }

    @Test
    void shouldRejectDepositAmountGreaterThanOrEqualTotal() {
        Booking booking = new Booking();
        booking.setTotalPrice(new BigDecimal("5000000"));
        booking.setRemainingAmount(BigDecimal.ZERO);

        IllegalArgumentException ex = assertThrows(IllegalArgumentException.class,
                () -> strategy.createPlan(booking, null, new BigDecimal("5000000")));

        assertTrue(ex.getMessage().contains("nhỏ hơn tổng tiền"));
    }
}
