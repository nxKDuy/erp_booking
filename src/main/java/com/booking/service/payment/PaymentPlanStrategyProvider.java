package com.booking.service.payment;

import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Provider chọn strategy phù hợp cho FULL / DEPOSIT.
 */
@Component
public class PaymentPlanStrategyProvider {

    private final List<PaymentPlanStrategy> strategies;

    public PaymentPlanStrategyProvider(List<PaymentPlanStrategy> strategies) {
        this.strategies = strategies;
    }

    public PaymentPlanStrategy select(String mode) {
        return strategies.stream()
                .filter(s -> s.supports(mode))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Không hỗ trợ chế độ thanh toán: " + mode));
    }
}
