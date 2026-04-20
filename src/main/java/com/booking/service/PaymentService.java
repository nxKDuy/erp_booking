package com.booking.service;

import com.booking.entity.Booking;
import com.booking.repository.BookingRepository;
import com.booking.service.payment.PaymentPlan;
import com.booking.service.payment.PaymentPlanStrategyProvider;
import com.booking.service.payment.VnpayCallbackAdapter;
import com.booking.service.payment.VnpayCallbackData;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.time.Duration;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

@Service
@Transactional
public class PaymentService {

    private static final Logger logger = LoggerFactory.getLogger(PaymentService.class);

    private static final DateTimeFormatter VNP_DATE_FORMAT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final BookingRepository bookingRepository;
    private final PaymentPlanStrategyProvider paymentPlanStrategyProvider;
    private final EmailService emailService;
    private final PaymentRealtimeService paymentRealtimeService;
    private final OwnerScopeService ownerScopeService;
    private final VnpayCallbackAdapter vnpayCallbackAdapter = new VnpayCallbackAdapter();
    private final ConcurrentHashMap<String, LocalDateTime> recentEmailSendMap = new ConcurrentHashMap<>();

    private static final long EMAIL_DEDUP_SECONDS = 45;
    private static final Pattern EMAIL_PATTERN = Pattern
            .compile("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");

    @Value("${vnpay.tmn-code}")
    private String vnpTmnCode;

    @Value("${vnpay.hash-secret}")
    private String vnpHashSecret;

    @Value("${vnpay.pay-url}")
    private String vnpPayUrl;

    @Value("${vnpay.return-url}")
    private String vnpReturnUrl;

    @Value("${payment.qr.bank-id:MB}")
    private String qrBankId;

    @Value("${payment.qr.account-no:0000000000}")
    private String qrAccountNo;

    @Value("${payment.qr.account-name:DYNAMIC BOOKING}")
    private String qrAccountName;

    private final InvoiceService invoiceService;

    public PaymentService(BookingRepository bookingRepository, PaymentPlanStrategyProvider paymentPlanStrategyProvider,
            EmailService emailService, PaymentRealtimeService paymentRealtimeService,
            OwnerScopeService ownerScopeService, InvoiceService invoiceService) {
        this.bookingRepository = bookingRepository;
        this.paymentPlanStrategyProvider = paymentPlanStrategyProvider;
        this.emailService = emailService;
        this.paymentRealtimeService = paymentRealtimeService;
        this.ownerScopeService = ownerScopeService;
        this.invoiceService = invoiceService;
    }

    /** Cổng thanh toán chỉ cập nhật booking — đồng bộ hóa đơn ISSUED → PAID để UI / báo cáo khớp. */
    private void syncInvoiceWhenBookingFullyPaid(Booking booking) {
        if (booking == null || booking.getId() == null) {
            return;
        }
        if (!"PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
            return;
        }
        try {
            invoiceService.markPaid(booking.getId());
        } catch (Exception e) {
            logger.warn("Không đồng bộ hóa đơn PAID sau thanh toán (booking {}): {}", booking.getId(), e.getMessage());
        }
    }

    public Map<String, Object> createVnpayPayment(UUID bookingId, String bankCode, String clientIp,
            String returnUrlOverride, String paymentMode, Integer depositPercent, java.math.BigDecimal depositAmount,
            boolean sendPaymentLinkEmail, String receiverEmail) {
        ownerScopeService.requireOperator();
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy booking: " + bookingId));

        if ("PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
            Map<String, Object> alreadyPaid = new HashMap<>();
            alreadyPaid.put("paymentStatus", "PAID");
            alreadyPaid.put("message", "Booking đã thanh toán");
            alreadyPaid.put("bookingId", booking.getId());
            return alreadyPaid;
        }

        PaymentPlan plan = createPaymentPlan(booking, paymentMode, depositPercent, depositAmount);

        String txnRef = generateTxnRef(booking);
        LocalDateTime now = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        LocalDateTime expire = now.plusMinutes(15);

        SortedMap<String, String> params = new TreeMap<>();
        params.put("vnp_Version", "2.1.0");
        params.put("vnp_Command", "pay");
        params.put("vnp_TmnCode", vnpTmnCode);
        params.put("vnp_Amount", String.valueOf(toVnpAmount(plan.getPayableAmount().longValue())));
        params.put("vnp_CreateDate", now.format(VNP_DATE_FORMAT));
        params.put("vnp_CurrCode", "VND");
        params.put("vnp_IpAddr", normalizeIp(clientIp));
        params.put("vnp_Locale", "vn");
        params.put("vnp_OrderInfo", "Thanh toan " + plan.getDisplayName() + " booking " + booking.getId());
        params.put("vnp_OrderType", "other");
        params.put("vnp_ReturnUrl",
                (returnUrlOverride != null && !returnUrlOverride.isBlank()) ? returnUrlOverride : vnpReturnUrl);
        params.put("vnp_TxnRef", txnRef);
        params.put("vnp_ExpireDate", expire.format(VNP_DATE_FORMAT));

        if (bankCode != null && !bankCode.isBlank()) {
            params.put("vnp_BankCode", bankCode);
        }

        String hashData = buildHashData(params);
        String secureHash = hmacSHA512(vnpHashSecret, hashData);
        String query = buildQuery(params);
        String paymentUrl = vnpPayUrl + "?" + query + "&vnp_SecureHash=" + secureHash;

        booking.setPaymentMethod("VNPAY");
        booking.setPaymentStatus("PENDING");
        booking.setPaymentTxnRef(txnRef);
        booking.setPaymentMode(plan.getMode());
        booking.setDepositPercent(plan.getDepositPercent());
        booking.setPaymentAmount(plan.getPayableAmount());
        if (booking.getPaidAmount() == null) {
            booking.setPaidAmount(java.math.BigDecimal.ZERO);
        }
        booking.setRemainingAmount(currentOutstanding(booking));
        bookingRepository.save(booking);
        paymentRealtimeService.publish(booking, "PAYMENT_CREATED");

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("bookingId", booking.getId());
        response.put("txnRef", txnRef);
        response.put("paymentUrl", paymentUrl);
        response.put("amount", booking.getTotalPrice());
        response.put("amountToPay", plan.getPayableAmount());
        response.put("remainingAmount", booking.getRemainingAmount());
        response.put("paymentMode", plan.getMode());
        response.put("depositPercent", plan.getDepositPercent());
        response.put("depositAmount", plan.getDepositAmount());
        response.put("paymentModeLabel", plan.getDisplayName());
        response.put("paymentMethod", "VNPAY");
        response.put("paymentStatus", booking.getPaymentStatus());
        response.put("expiresAt", expire.toString());
        response.put("expiresInMinutes", Duration.between(now, expire).toMinutes());

        String emailTo = resolveReceiverEmail(booking, receiverEmail);
        if (sendPaymentLinkEmail) {
            if (emailTo == null) {
                response.put("paymentLinkEmailSent", false);
                response.put("paymentLinkEmailError", "Không tìm thấy email người nhận");
            } else if (!isValidEmail(emailTo)) {
                response.put("paymentLinkEmailSent", false);
                response.put("paymentLinkEmail", emailTo);
                response.put("paymentLinkEmailError", "Email người nhận không hợp lệ");
            } else if (isDuplicateEmailRequest(booking.getId(), emailTo)) {
                response.put("paymentLinkEmailSent", true);
                response.put("paymentLinkEmail", emailTo);
                response.put("paymentLinkEmailMessage",
                        "Link thanh toán đã được gửi gần đây. Vui lòng kiểm tra hộp thư.");
                return response;
            } else {
                try {
                    sendVnpayPaymentLinkEmail(emailTo, booking, paymentUrl, expire, plan);
                    markEmailSent(booking.getId(), emailTo);
                    response.put("paymentLinkEmailSent", true);
                    response.put("paymentLinkEmail", emailTo);
                } catch (Exception ex) {
                    logger.warn("Không gửi được email link thanh toán cho booking {} tới {}: {}",
                            booking.getId(), emailTo, ex.getMessage());
                    response.put("paymentLinkEmailSent", false);
                    response.put("paymentLinkEmail", emailTo);
                    response.put("paymentLinkEmailError", "Không gửi được email: " + safeErrorMessage(ex));
                }
            }
        } else {
            response.put("paymentLinkEmailSent", false);
        }

        return response;
    }

    public Map<String, String> processVnpayIpn(Map<String, String> requestParams) {
        Map<String, String> response = new HashMap<>();
        VnpayCallbackData callbackData = vnpayCallbackAdapter.adapt(requestParams);

        String vnpSecureHash = callbackData.getSecureHash();
        if (vnpSecureHash == null || vnpSecureHash.isBlank()) {
            response.put("RspCode", "97");
            response.put("Message", "Invalid signature");
            return response;
        }

        SortedMap<String, String> params = extractVnpParams(requestParams);
        params.remove("vnp_SecureHash");
        params.remove("vnp_SecureHashType");

        String hashData = buildHashData(params);
        String secureHash = hmacSHA512(vnpHashSecret, hashData);

        if (!secureHash.equalsIgnoreCase(vnpSecureHash)) {
            response.put("RspCode", "97");
            response.put("Message", "Invalid signature");
            return response;
        }

        String txnRef = callbackData.getTxnRef();
        Optional<Booking> bookingOpt = bookingRepository.findByPaymentTxnRef(txnRef);

        if (bookingOpt.isEmpty()) {
            response.put("RspCode", "01");
            response.put("Message", "Order not found");
            return response;
        }

        Booking booking = bookingRepository.findByIdForUpdate(bookingOpt.get().getId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy booking: " + bookingOpt.get().getId()));

        long requestAmount = callbackData.getAmount();
        java.math.BigDecimal expectedPayment = (booking.getPaymentAmount() != null
                && booking.getPaymentAmount().compareTo(java.math.BigDecimal.ZERO) > 0)
                        ? booking.getPaymentAmount()
                        : booking.getTotalPrice();
        long expectedAmount = toVnpAmount(expectedPayment.longValue());
        if (requestAmount != expectedAmount) {
            response.put("RspCode", "04");
            response.put("Message", "invalid amount");
            return response;
        }

        if ("PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
            response.put("RspCode", "02");
            response.put("Message", "Order already confirmed");
            return response;
        }

        boolean success = callbackData.isSuccess();

        booking.setPaymentMethod("VNPAY");
        booking.setPaymentGatewayTxn(callbackData.getTransactionNo());
        if (success) {
            if (booking.getPaidAmount() == null) {
                booking.setPaidAmount(java.math.BigDecimal.ZERO);
            }
            java.math.BigDecimal paidThisRound = booking.getPaymentAmount() != null
                    ? booking.getPaymentAmount()
                    : booking.getTotalPrice();
            java.math.BigDecimal newPaid = booking.getPaidAmount().add(paidThisRound);
            java.math.BigDecimal remaining = booking.getTotalPrice().subtract(newPaid).max(java.math.BigDecimal.ZERO);

            booking.setPaidAmount(newPaid);
            booking.setRemainingAmount(remaining);
            booking.setPaymentStatus(remaining.compareTo(java.math.BigDecimal.ZERO) > 0 ? "PARTIALLY_PAID" : "PAID");
            booking.setPaidAt(LocalDateTime.now());
        } else {
            booking.setPaymentStatus("FAILED");
        }
        bookingRepository.save(booking);
        paymentRealtimeService.publish(booking, success ? "PAYMENT_SUCCEEDED" : "PAYMENT_FAILED");
        if (success && "PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
            syncInvoiceWhenBookingFullyPaid(booking);
        }

        response.put("RspCode", "00");
        response.put("Message", "Confirm Success");
        return response;
    }

    public Map<String, Object> verifyVnpayReturn(Map<String, String> requestParams) {
        Map<String, Object> result = new LinkedHashMap<>();
        VnpayCallbackData callbackData = vnpayCallbackAdapter.adapt(requestParams);

        String vnpSecureHash = callbackData.getSecureHash();
        SortedMap<String, String> params = extractVnpParams(requestParams);
        params.remove("vnp_SecureHash");
        params.remove("vnp_SecureHashType");

        String hashData = buildHashData(params);
        String secureHash = hmacSHA512(vnpHashSecret, hashData);
        boolean verified = secureHash.equalsIgnoreCase(vnpSecureHash);

        String txnRef = callbackData.getTxnRef();
        Booking booking = bookingRepository.findByPaymentTxnRef(txnRef).orElse(null);

        result.put("verified", verified);
        result.put("txnRef", txnRef);
        result.put("responseCode", callbackData.getResponseCode());
        result.put("transactionStatus", callbackData.getTransactionStatus());
        result.put("message", (verified && callbackData.isSuccess())
                ? "Thanh toán thành công"
                : "Thanh toán thất bại hoặc chữ ký không hợp lệ");

        if (booking != null) {
            if (verified && callbackData.isSuccess() && !"PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
                markBookingAsPaid(booking, callbackData.getTransactionNo(), "PAYMENT_SUCCEEDED_RETURN");
            }
            result.put("bookingId", booking.getId());
            result.put("paymentStatus", booking.getPaymentStatus());
            result.put("paidAmount", booking.getPaidAmount());
            result.put("remainingAmount", booking.getRemainingAmount());
        }

        return result;
    }

    public Map<String, Object> createAdminQrPayment(UUID bookingId, String paymentMode, Integer depositPercent,
            java.math.BigDecimal depositAmount) {
        ownerScopeService.requireOperator();
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy booking: " + bookingId));

        if ("PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
            Map<String, Object> alreadyPaid = new HashMap<>();
            alreadyPaid.put("paymentStatus", "PAID");
            alreadyPaid.put("message", "Booking đã thanh toán đủ");
            alreadyPaid.put("bookingId", booking.getId());
            return alreadyPaid;
        }

        PaymentPlan plan = createPaymentPlan(booking, paymentMode, depositPercent, depositAmount);

        String qrRef = "QR" + booking.getId().toString().replace("-", "").substring(0, 12);
        String addInfo = "BOOKING " + booking.getId() + " " + plan.getMode();

        String qrImageUrl = String.format(
                "https://img.vietqr.io/image/%s-%s-compact2.png?amount=%d&addInfo=%s&accountName=%s",
                urlEncode(qrBankId),
                urlEncode(qrAccountNo),
                plan.getPayableAmount().longValue(),
                urlEncode(addInfo),
                urlEncode(qrAccountName));

        booking.setPaymentMethod("QR");
        booking.setPaymentStatus("PENDING");
        booking.setPaymentTxnRef(qrRef);
        booking.setPaymentMode(plan.getMode());
        booking.setDepositPercent(plan.getDepositPercent());
        booking.setPaymentAmount(plan.getPayableAmount());
        if (booking.getPaidAmount() == null) {
            booking.setPaidAmount(java.math.BigDecimal.ZERO);
        }
        booking.setRemainingAmount(currentOutstanding(booking));
        bookingRepository.save(booking);
        paymentRealtimeService.publish(booking, "PAYMENT_CREATED");

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("bookingId", booking.getId());
        response.put("paymentMethod", "QR");
        response.put("paymentStatus", booking.getPaymentStatus());
        response.put("amount", booking.getTotalPrice());
        response.put("amountToPay", plan.getPayableAmount());
        response.put("remainingAmount", booking.getRemainingAmount());
        response.put("paymentMode", plan.getMode());
        response.put("depositPercent", plan.getDepositPercent());
        response.put("depositAmount", plan.getDepositAmount());
        response.put("paymentModeLabel", plan.getDisplayName());
        response.put("bankId", qrBankId);
        response.put("accountNo", qrAccountNo);
        response.put("accountName", qrAccountName);
        response.put("content", addInfo);
        response.put("qrImageUrl", qrImageUrl);
        return response;
    }

    public Booking confirmQrPaid(UUID bookingId, String gatewayTxnRef) {
        ownerScopeService.requireOperator();
        Booking booking = bookingRepository.findByIdForUpdate(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy booking: " + bookingId));

        booking.setPaymentMethod("QR");
        if (booking.getPaidAmount() == null) {
            booking.setPaidAmount(java.math.BigDecimal.ZERO);
        }
        java.math.BigDecimal paidThisRound = booking.getPaymentAmount() != null
                ? booking.getPaymentAmount()
                : booking.getTotalPrice();
        java.math.BigDecimal newPaid = booking.getPaidAmount().add(paidThisRound);
        java.math.BigDecimal remaining = booking.getTotalPrice().subtract(newPaid).max(java.math.BigDecimal.ZERO);

        booking.setPaidAmount(newPaid);
        booking.setRemainingAmount(remaining);
        booking.setPaymentStatus(remaining.compareTo(java.math.BigDecimal.ZERO) > 0 ? "PARTIALLY_PAID" : "PAID");
        booking.setPaymentGatewayTxn(gatewayTxnRef);
        booking.setPaidAt(LocalDateTime.now());
        Booking saved = bookingRepository.save(booking);
        paymentRealtimeService.publish(saved, "PAYMENT_CONFIRMED");
        if ("PAID".equalsIgnoreCase(saved.getPaymentStatus())) {
            syncInvoiceWhenBookingFullyPaid(saved);
        }
        return saved;
    }

    private PaymentPlan createPaymentPlan(Booking booking, String paymentMode, Integer depositPercent,
            java.math.BigDecimal depositAmount) {
        return paymentPlanStrategyProvider.select(paymentMode).createPlan(booking, depositPercent, depositAmount);
    }

    private long toVnpAmount(long amountVnd) {
        return amountVnd * 100L;
    }

    private String generateTxnRef(Booking booking) {
        String seed = booking.getId().toString().replace("-", "");
        String suffix = LocalDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).format(DateTimeFormatter.ofPattern("HHmmss"));
        return "BK" + seed.substring(0, 10) + suffix;
    }

    private SortedMap<String, String> extractVnpParams(Map<String, String> input) {
        SortedMap<String, String> result = new TreeMap<>();
        for (Map.Entry<String, String> entry : input.entrySet()) {
            if (entry.getKey() != null && entry.getKey().startsWith("vnp_") && entry.getValue() != null) {
                result.put(entry.getKey(), entry.getValue());
            }
        }
        return result;
    }

    private String buildQuery(SortedMap<String, String> params) {
        StringBuilder query = new StringBuilder();
        boolean first = true;
        for (Map.Entry<String, String> entry : params.entrySet()) {
            if (!first)
                query.append('&');
            first = false;
            query.append(urlEncode(entry.getKey())).append('=').append(urlEncode(entry.getValue()));
        }
        return query.toString();
    }

    private String buildHashData(SortedMap<String, String> params) {
        StringBuilder hashData = new StringBuilder();
        boolean first = true;
        for (Map.Entry<String, String> entry : params.entrySet()) {
            if (!first)
                hashData.append('&');
            first = false;
            hashData.append(urlEncode(entry.getKey())).append('=').append(urlEncode(entry.getValue()));
        }
        return hashData.toString();
    }

    private String hmacSHA512(String key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            SecretKeySpec secretKeySpec = new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA512");
            mac.init(secretKeySpec);
            byte[] bytes = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            StringBuilder hash = new StringBuilder();
            for (byte b : bytes) {
                hash.append(String.format("%02x", b));
            }
            return hash.toString();
        } catch (Exception e) {
            throw new RuntimeException("Không thể tạo chữ ký VNPay", e);
        }
    }

    private String normalizeIp(String ip) {
        if (ip == null || ip.isBlank())
            return "127.0.0.1";
        if ("0:0:0:0:0:0:0:1".equals(ip) || "::1".equals(ip))
            return "127.0.0.1";
        return ip;
    }

    private String urlEncode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private String resolveReceiverEmail(Booking booking, String receiverEmail) {
        if (receiverEmail != null && !receiverEmail.isBlank()) {
            return receiverEmail.trim();
        }
        if (booking.getCustomerEmail() != null && !booking.getCustomerEmail().isBlank()) {
            return booking.getCustomerEmail().trim();
        }
        return null;
    }

    private boolean isValidEmail(String email) {
        if (email == null || email.isBlank()) {
            return false;
        }
        return EMAIL_PATTERN.matcher(email.trim()).matches();
    }

    private void sendVnpayPaymentLinkEmail(String toEmail, Booking booking, String paymentUrl,
            LocalDateTime expireAt, PaymentPlan plan) {
        String customerName = booking.getCustomerName() != null ? booking.getCustomerName() : "Quý khách";
        String subject = "Link thanh toán booking #" + booking.getId();
        String html = """
                <div style='font-family:Arial,sans-serif;line-height:1.6'>
                  <h3>Xin chào %s,</h3>
                  <p>Hệ thống đã tạo link thanh toán cho booking <b>%s</b>.</p>
                  <p><b>Hình thức:</b> VNPay - %s</p>
                  <p><b>Số tiền cần thanh toán:</b> %sđ</p>
                  <p><b>Link có hiệu lực đến:</b> %s</p>
                  <p>
                    <a href='%s' target='_blank' style='display:inline-block;padding:10px 16px;background:#1677ff;color:#fff;text-decoration:none;border-radius:6px'>
                      Thanh toán ngay
                    </a>
                  </p>
                  <p style='color:#666'>Vui lòng hoàn tất trước thời hạn hiệu lực để tránh link hết hạn.</p>
                </div>
                """
                .formatted(
                        customerName,
                        booking.getId(),
                        plan.getDisplayName(),
                        formatCurrency(plan.getPayableAmount()),
                        expireAt.format(DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss")),
                        paymentUrl);
        emailService.sendHtmlEmail(toEmail, subject, html);
    }

    private String formatCurrency(java.math.BigDecimal amount) {
        if (amount == null) {
            return "0";
        }
        return String.format("%,.0f", amount.doubleValue());
    }

    private String safeErrorMessage(Exception ex) {
        String message = ex.getMessage();
        if (message == null || message.isBlank()) {
            return "vui lòng kiểm tra cấu hình SMTP";
        }
        return message;
    }

    private BigDecimal currentOutstanding(Booking booking) {
        BigDecimal total = booking.getTotalPrice() != null ? booking.getTotalPrice() : BigDecimal.ZERO;
        BigDecimal paid = booking.getPaidAmount() != null ? booking.getPaidAmount() : BigDecimal.ZERO;
        return total.subtract(paid).max(BigDecimal.ZERO);
    }

    private boolean isDuplicateEmailRequest(UUID bookingId, String email) {
        String key = (bookingId + "|" + email).toLowerCase(Locale.ROOT);
        LocalDateTime sentAt = recentEmailSendMap.get(key);
        if (sentAt == null) {
            return false;
        }
        return Duration.between(sentAt, LocalDateTime.now()).getSeconds() <= EMAIL_DEDUP_SECONDS;
    }

    private void markEmailSent(UUID bookingId, String email) {
        String key = (bookingId + "|" + email).toLowerCase(Locale.ROOT);
        recentEmailSendMap.put(key, LocalDateTime.now());
    }

    private void markBookingAsPaid(Booking booking, String gatewayTxn, String eventType) {
        booking.setPaymentMethod("VNPAY");
        booking.setPaymentGatewayTxn(gatewayTxn);
        if (booking.getPaidAmount() == null) {
            booking.setPaidAmount(BigDecimal.ZERO);
        }
        BigDecimal paidThisRound = booking.getPaymentAmount() != null
                ? booking.getPaymentAmount()
                : booking.getTotalPrice();
        BigDecimal newPaid = booking.getPaidAmount().add(paidThisRound);
        BigDecimal remaining = booking.getTotalPrice().subtract(newPaid).max(BigDecimal.ZERO);

        booking.setPaidAmount(newPaid);
        booking.setRemainingAmount(remaining);
        booking.setPaymentStatus(remaining.compareTo(BigDecimal.ZERO) > 0 ? "PARTIALLY_PAID" : "PAID");
        booking.setPaidAt(LocalDateTime.now());
        bookingRepository.save(booking);
        paymentRealtimeService.publish(booking, eventType);
        if ("PAID".equalsIgnoreCase(booking.getPaymentStatus())) {
            syncInvoiceWhenBookingFullyPaid(booking);
        }
    }
}
