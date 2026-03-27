package com.booking.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public record PaymentStatusEvent(
        UUID bookingId,
        String eventType,
        String paymentStatus,
        String paymentMethod,
        String paymentMode,
        BigDecimal paymentAmount,
        BigDecimal paidAmount,
        BigDecimal remainingAmount,
        LocalDateTime paidAt,
        LocalDateTime emittedAt) {
}
