package com.booking.service;

import com.booking.dto.PaymentStatusEvent;
import com.booking.entity.Booking;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class PaymentRealtimeService {

    private static final Logger logger = LoggerFactory.getLogger(PaymentRealtimeService.class);

    private static final long SSE_TIMEOUT_MS = 30 * 60 * 1000L;

    private final ConcurrentHashMap<UUID, CopyOnWriteArrayList<SseEmitter>> emittersByBooking = new ConcurrentHashMap<>();

    public SseEmitter subscribe(UUID bookingId) {
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        emittersByBooking.computeIfAbsent(bookingId, key -> new CopyOnWriteArrayList<>()).add(emitter);

        emitter.onCompletion(() -> removeEmitter(bookingId, emitter));
        emitter.onTimeout(() -> {
            emitter.complete();
            removeEmitter(bookingId, emitter);
        });
        emitter.onError(error -> removeEmitter(bookingId, emitter));

        try {
            emitter.send(SseEmitter.event().name("connected").data("ok"));
        } catch (Exception e) {
            logger.debug("Không thể gửi sự kiện connected cho booking {}: {}", bookingId, e.getMessage());
            emitter.completeWithError(e);
            removeEmitter(bookingId, emitter);
        }

        return emitter;
    }

    public void publish(Booking booking, String eventType) {
        if (booking == null || booking.getId() == null) {
            return;
        }

        PaymentStatusEvent payload = new PaymentStatusEvent(
                booking.getId(),
                eventType,
                booking.getPaymentStatus(),
                booking.getPaymentMethod(),
                booking.getPaymentMode(),
                booking.getPaymentAmount(),
                booking.getPaidAmount(),
                booking.getRemainingAmount(),
                booking.getPaidAt(),
                LocalDateTime.now());

        List<SseEmitter> emitters = emittersByBooking.getOrDefault(booking.getId(), new CopyOnWriteArrayList<>());
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().name("payment-status").data(payload));
            } catch (Exception ex) {
                logger.debug("Không thể push payment-status cho booking {}: {}", booking.getId(), ex.getMessage());
                emitter.completeWithError(ex);
                removeEmitter(booking.getId(), emitter);
            }
        }
    }

    private void removeEmitter(UUID bookingId, SseEmitter emitter) {
        CopyOnWriteArrayList<SseEmitter> emitters = emittersByBooking.get(bookingId);
        if (emitters == null) {
            return;
        }

        emitters.remove(emitter);
        if (emitters.isEmpty()) {
            emittersByBooking.remove(bookingId);
        }
    }
}
