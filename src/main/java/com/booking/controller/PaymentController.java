package com.booking.controller;

import com.booking.entity.Booking;
import com.booking.entity.User;
import com.booking.repository.BookingRepository;
import com.booking.repository.UserRepository;
import com.booking.security.JwtTokenProvider;
import com.booking.service.PaymentRealtimeService;
import com.booking.service.PaymentService;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/payments")
@CrossOrigin(origins = "*")
public class PaymentController {

    private static final Logger logger = LoggerFactory.getLogger(PaymentController.class);

    private final PaymentService paymentService;
    private final PaymentRealtimeService paymentRealtimeService;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserRepository userRepository;
    private final BookingRepository bookingRepository;

    public PaymentController(PaymentService paymentService, PaymentRealtimeService paymentRealtimeService,
            JwtTokenProvider jwtTokenProvider, UserRepository userRepository, BookingRepository bookingRepository) {
        this.paymentService = paymentService;
        this.paymentRealtimeService = paymentRealtimeService;
        this.jwtTokenProvider = jwtTokenProvider;
        this.userRepository = userRepository;
        this.bookingRepository = bookingRepository;
    }

    @PostMapping("/vnpay/create")
    public ResponseEntity<?> createVnpayPayment(@RequestBody VnpayCreateRequest request,
            HttpServletRequest httpRequest) {
        if (request == null || request.bookingId() == null || request.bookingId().isBlank()) {
            return ResponseEntity.badRequest().body(new ErrorResponse("Thiếu bookingId", "PAYMENT_REQUEST_INVALID"));
        }

        try {
            Map<String, Object> response = paymentService.createVnpayPayment(
                    UUID.fromString(request.bookingId()),
                    request.bankCode(),
                    extractClientIp(httpRequest),
                    request.returnUrl(),
                    request.paymentMode(),
                    request.depositPercent(),
                    request.depositAmount(),
                    Boolean.TRUE.equals(request.sendPaymentLinkEmail()),
                    request.receiverEmail());
            return ResponseEntity.ok(response);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(new ErrorResponse(ex.getMessage(), "PAYMENT_REQUEST_INVALID"));
        } catch (RuntimeException ex) {
            logger.error("Lỗi tạo thanh toán VNPay cho booking {}: {}", request.bookingId(), ex.getMessage(), ex);
            if (ex.getMessage() != null && ex.getMessage().contains("Không tìm thấy booking")) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(new ErrorResponse(ex.getMessage(), "BOOKING_NOT_FOUND"));
            }
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(new ErrorResponse("Không thể gửi thanh toán lúc này. Vui lòng thử lại.",
                            "PAYMENT_CREATE_FAILED"));
        }
    }

    @GetMapping("/vnpay/ipn")
    public ResponseEntity<Map<String, String>> vnpayIpn(@RequestParam Map<String, String> params) {
        return ResponseEntity.ok(paymentService.processVnpayIpn(params));
    }

    @GetMapping("/vnpay/return")
    public ResponseEntity<Map<String, Object>> vnpayReturn(@RequestParam Map<String, String> params) {
        return ResponseEntity.ok(paymentService.verifyVnpayReturn(params));
    }

    @PostMapping("/qr/create")
    public ResponseEntity<?> createQrPayment(@RequestBody QrCreateRequest request) {
        return ResponseEntity.ok(paymentService.createAdminQrPayment(
                UUID.fromString(request.bookingId()),
                request.paymentMode(),
                request.depositPercent(),
                request.depositAmount()));
    }

    @PutMapping("/qr/{bookingId}/confirm")
    public ResponseEntity<Booking> confirmQrPaid(
            @PathVariable String bookingId,
            @RequestBody(required = false) Map<String, String> body) {

        String gatewayTxnRef = body != null ? body.getOrDefault("gatewayTxnRef", "MANUAL_QR") : "MANUAL_QR";
        Booking booking = paymentService.confirmQrPaid(UUID.fromString(bookingId), gatewayTxnRef);
        return ResponseEntity.ok(booking);
    }

    @GetMapping("/methods")
    public ResponseEntity<Map<String, Object>> getPaymentMethods() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("adminSuggested", "QR");
        data.put("userSuggested", "VNPAY");
        data.put("supported", new String[] { "VNPAY", "QR" });
        data.put("paymentModes", new String[] { "FULL", "DEPOSIT" });
        data.put("defaultDepositPercent", 30);
        return ResponseEntity.ok(data);
    }

    @GetMapping(value = "/{bookingId}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamPaymentStatus(
            @PathVariable String bookingId,
            @RequestParam("token") String token) {
        UUID id;
        try {
            id = UUID.fromString(bookingId);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Booking ID không hợp lệ");
        }

        if (token == null || token.isBlank() || !jwtTokenProvider.validateToken(token)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token không hợp lệ");
        }

        String username = jwtTokenProvider.getUsernameFromToken(token);
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Người dùng không tồn tại"));

        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy booking"));

        boolean isAdmin = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(role -> "ROLE_ADMIN".equals(role.getName()));
        boolean isOwner = booking.getOwner() != null && booking.getOwner().getId().equals(user.getId());
        if (!isAdmin && !isOwner) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Không có quyền truy cập stream");
        }

        SseEmitter emitter = paymentRealtimeService.subscribe(id);
        try {
            paymentRealtimeService.publish(booking, "SNAPSHOT");
        } catch (Exception ex) {
            logger.warn("Không thể phát snapshot payment cho booking {}: {}", id, ex.getMessage());
        }
        return emitter;
    }

    private String extractClientIp(HttpServletRequest request) {
        String xForwardedFor = request.getHeader("X-Forwarded-For");
        if (xForwardedFor != null && !xForwardedFor.isBlank()) {
            return xForwardedFor.split(",")[0].trim();
        }
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank()) {
            return realIp;
        }
        return request.getRemoteAddr();
    }

    public record VnpayCreateRequest(String bookingId, String bankCode, String returnUrl, String paymentMode,
            Integer depositPercent, java.math.BigDecimal depositAmount, Boolean sendPaymentLinkEmail,
            String receiverEmail) {
    }

    public record QrCreateRequest(String bookingId, String paymentMode, Integer depositPercent,
            java.math.BigDecimal depositAmount) {
    }

    private record ErrorResponse(String message, String code) {
    }
}
