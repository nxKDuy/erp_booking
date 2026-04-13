package com.booking.controller;

import com.booking.entity.Booking;
import com.booking.entity.SystemLog;
import com.booking.entity.User;
import com.booking.repository.BookingRepository;
import com.booking.repository.SystemLogRepository;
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
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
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
    private final SystemLogRepository systemLogRepository;

    public PaymentController(PaymentService paymentService, PaymentRealtimeService paymentRealtimeService,
            JwtTokenProvider jwtTokenProvider, UserRepository userRepository, BookingRepository bookingRepository,
            SystemLogRepository systemLogRepository) {
        this.paymentService = paymentService;
        this.paymentRealtimeService = paymentRealtimeService;
        this.jwtTokenProvider = jwtTokenProvider;
        this.userRepository = userRepository;
        this.bookingRepository = bookingRepository;
        this.systemLogRepository = systemLogRepository;
    }

    @PostMapping("/vnpay/create")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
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
            Map<String, Object> details = new LinkedHashMap<>();
            details.put("paymentMode", String.valueOf(response.get("paymentMode")));
            details.put("amountToPay", response.get("amountToPay"));
            details.put("paymentStatus", String.valueOf(response.get("paymentStatus")));
            savePaymentActionLog(UUID.fromString(request.bookingId()), "PaymentCreatedVnpay", "SUCCESS",
                    "Tạo giao dịch VNPay", details);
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
        Map<String, String> result = paymentService.processVnpayIpn(params);
        String txnRef = params.get("vnp_TxnRef");
        if (txnRef != null) {
            bookingRepository.findByPaymentTxnRef(txnRef).ifPresent(booking -> {
                Map<String, Object> details = new LinkedHashMap<>();
                details.put("txnRef", txnRef);
                details.put("rspCode", result.get("RspCode"));
                savePaymentActionLog(booking.getId(), "PaymentIpnProcessed", "SUCCESS",
                        "Nhận callback IPN", details);
            });
        }
        return ResponseEntity.ok(result);
    }

    @GetMapping("/vnpay/return")
    public ResponseEntity<Map<String, Object>> vnpayReturn(@RequestParam Map<String, String> params) {
        return ResponseEntity.ok(paymentService.verifyVnpayReturn(params));
    }

    @PostMapping("/qr/create")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> createQrPayment(@RequestBody QrCreateRequest request) {
        Map<String, Object> response = paymentService.createAdminQrPayment(
                UUID.fromString(request.bookingId()),
                request.paymentMode(),
                request.depositPercent(),
                request.depositAmount());
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("paymentMode", String.valueOf(response.get("paymentMode")));
        details.put("amountToPay", response.get("amountToPay"));
        details.put("paymentStatus", String.valueOf(response.get("paymentStatus")));
        savePaymentActionLog(UUID.fromString(request.bookingId()), "PaymentCreatedQr", "SUCCESS",
                "Tạo thanh toán QR", details);
        return ResponseEntity.ok(response);
    }

    @PutMapping("/qr/{bookingId}/confirm")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<Booking> confirmQrPaid(
            @PathVariable String bookingId,
            @RequestBody(required = false) Map<String, String> body) {

        String gatewayTxnRef = body != null ? body.getOrDefault("gatewayTxnRef", "MANUAL_QR") : "MANUAL_QR";
        Booking booking = paymentService.confirmQrPaid(UUID.fromString(bookingId), gatewayTxnRef);
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("gatewayTxnRef", gatewayTxnRef);
        details.put("paymentStatus", booking.getPaymentStatus());
        details.put("remainingAmount", booking.getRemainingAmount());
        savePaymentActionLog(booking.getId(), "PaymentConfirmedQr", "SUCCESS",
                "Xác nhận QR đã thanh toán", details);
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

        boolean isOperator = user.getRoles() != null && user.getRoles().stream()
                .anyMatch(role -> "ROLE_ADMIN".equals(role.getName()) || "ROLE_STAFF".equals(role.getName()));
        boolean isOwner = booking.getOwner() != null && booking.getOwner().getId().equals(user.getId());
        if (!isOperator && !isOwner) {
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

    private void savePaymentActionLog(UUID bookingId, String event, String status, String message,
            Map<String, Object> extraDetails) {
        try {
            Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
            String actorUsername = (authentication != null && authentication.getName() != null)
                    ? authentication.getName()
                    : "SYSTEM";
            String actorRole = "SYSTEM";
            User actor = null;
            if (!"SYSTEM".equals(actorUsername)) {
                actor = userRepository.findByUsername(actorUsername).orElse(null);
                if (actor != null && actor.getRoles() != null) {
                    actorRole = actor.getRoles().stream()
                            .map(role -> role.getName())
                            .filter(role -> "ROLE_ADMIN".equals(role) || "ROLE_STAFF".equals(role))
                            .findFirst()
                            .orElse("SYSTEM");
                }
            }

            SystemLog log = new SystemLog("PAYMENT", "PaymentController", event, message, status);
            log.setBookingId(bookingId);

            Booking booking = bookingRepository.findById(bookingId).orElse(null);
            if (booking != null && booking.getOwner() != null) {
                log.setOwner(booking.getOwner());
            }

            Map<String, Object> details = new LinkedHashMap<>();
            details.put("actorUsername", actorUsername);
            details.put("actorRole", actorRole);
            details.put("bookingId", bookingId != null ? bookingId.toString() : null);
            if (extraDetails != null) {
                details.putAll(extraDetails);
            }
            log.setDetails(details);
            systemLogRepository.save(log);
        } catch (Exception ex) {
            logger.warn("Không ghi được payment log cho booking {}: {}", bookingId, ex.getMessage());
        }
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
