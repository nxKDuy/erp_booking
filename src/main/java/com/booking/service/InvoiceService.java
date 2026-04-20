package com.booking.service;

import com.booking.dto.AddExtraItemRequest;
import com.booking.entity.Booking;
import com.booking.entity.Invoice;
import com.booking.entity.Material;
import com.booking.entity.MaterialUsageLog;
import com.booking.repository.BookingRepository;
import com.booking.repository.InvoiceRepository;
import com.booking.repository.MaterialRepository;
import com.booking.repository.MaterialUsageLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Service quản lý vòng đời Hóa đơn (Invoice).
 *
 * Các trạng thái:
 * DRAFT – tạo khi booking được tạo/xác nhận (ước tính chi phí)
 * ISSUED – xuất chính thức khi booking hoàn thành
 * PAID – đã nhận thanh toán đầy đủ
 * CANCELLED – booking hủy, ghi nhận cọc/hoàn tiền
 * VOID – hủy không phát sinh chi phí
 */
@Service
public class InvoiceService {

    private static final Logger log = LoggerFactory.getLogger(InvoiceService.class);
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyyMMdd");

    private final InvoiceRepository invoiceRepository;
    private final BookingRepository bookingRepository;
    private final MaterialRepository materialRepository;
    private final MaterialUsageLogRepository materialUsageLogRepository;
    private final OwnerScopeService ownerScopeService;
    private final CurrentUserService currentUserService;

    @Autowired
    public InvoiceService(InvoiceRepository invoiceRepository,
            BookingRepository bookingRepository,
            MaterialRepository materialRepository,
            MaterialUsageLogRepository materialUsageLogRepository,
            OwnerScopeService ownerScopeService,
            CurrentUserService currentUserService) {
        this.invoiceRepository = invoiceRepository;
        this.bookingRepository = bookingRepository;
        this.materialRepository = materialRepository;
        this.materialUsageLogRepository = materialUsageLogRepository;
        this.ownerScopeService = ownerScopeService;
        this.currentUserService = currentUserService;
    }

    /** Đồng bộ tổng tiền / còn lại từ hóa đơn sang booking (đặt lịch, lịch tài nguyên hiển thị đúng). */
    private void pushInvoiceAmountsToBooking(Invoice inv) {
        if (inv == null) {
            return;
        }
        Booking b = inv.getBooking();
        if (b == null) {
            return;
        }
        if (inv.getTotalAmount() != null) {
            b.setTotalPrice(inv.getTotalAmount());
        }
        if (inv.getRemainingAmount() != null) {
            b.setRemainingAmount(inv.getRemainingAmount());
        }
        bookingRepository.save(b);
    }

    /** Sau thanh toán: đồng bộ trạng thái thanh toán + số tiền đã thu trên booking. */
    private void pushPaidSnapshotToBooking(Invoice inv) {
        if (inv == null) {
            return;
        }
        Booking b = inv.getBooking();
        if (b == null) {
            return;
        }
        if (inv.getTotalAmount() != null) {
            b.setTotalPrice(inv.getTotalAmount());
        }
        BigDecimal rem = inv.getRemainingAmount() != null ? inv.getRemainingAmount() : BigDecimal.ZERO;
        BigDecimal total = inv.getTotalAmount() != null ? inv.getTotalAmount() : BigDecimal.ZERO;
        b.setRemainingAmount(rem);
        BigDecimal paid = total.subtract(rem);
        if (paid.compareTo(BigDecimal.ZERO) < 0) {
            paid = BigDecimal.ZERO;
        }
        b.setPaidAmount(paid);
        if (rem.compareTo(BigDecimal.ZERO) > 0) {
            b.setPaymentStatus("PARTIALLY_PAID");
        } else {
            b.setPaymentStatus("PAID");
        }
        if (inv.getPaidAt() != null) {
            b.setPaidAt(inv.getPaidAt());
        }
        bookingRepository.save(b);
    }

    /** Ghi nhận user hiện tại là người xử lý hóa đơn lần cuối (khi có SecurityContext). */
    private void touchInvoiceHandler(Invoice inv) {
        currentUserService.getCurrentUser().ifPresent(u -> {
            inv.setLastHandledByUserId(u.getId());
            inv.setLastHandledByDisplayName(CurrentUserService.displayName(u));
        });
    }

    // ===================================================================
    // Tạo mã hóa đơn
    // ===================================================================

    private String generateInvoiceNumber(Booking booking) {
        String date = LocalDateTime.now().format(DATE_FMT);
        String suffix = booking.getId().toString().replace("-", "").substring(0, 6).toUpperCase();
        return "HD-" + date + "-" + suffix;
    }

    // ===================================================================
    // Tạo các dòng line item từ booking decorator list
    // ===================================================================

    private List<Map<String, Object>> buildLineItemsFromBooking(Booking booking) {
        List<Map<String, Object>> items = new ArrayList<>();

        // Dòng 1: Phí dịch vụ cơ bản
        Map<String, Object> svcLine = new LinkedHashMap<>();
        svcLine.put("itemType", "SERVICE");
        svcLine.put("name", "Phí dịch vụ đặt lịch");
        svcLine.put("detail", buildServiceDetail(booking));
        svcLine.put("quantity", 1);
        svcLine.put("unit", "lần");
        svcLine.put("unitPrice", booking.getBaseBookingFee());
        svcLine.put("subtotal", booking.getBaseBookingFee());
        items.add(svcLine);

        // Dòng vật tư từ appliedDecorators
        if (booking.getAppliedDecorators() != null) {
            for (String d : booking.getAppliedDecorators()) {
                String type = resolveDecoratorType(d);
                Map<String, Object> line = new LinkedHashMap<>();
                line.put("itemType", type);
                line.put("rawDecorator", d);
                String[] parsed = parseDecoratorLine(d);
                line.put("name", parsed[0]);
                line.put("detail", "");
                line.put("quantity", 1);
                line.put("unit", "");
                line.put("unitPrice", BigDecimal.ZERO);
                line.put("amountText", parsed[1]);
                line.put("subtotal", parseAmount(parsed[1]));
                items.add(line);
            }
        }

        return items;
    }

    private String buildServiceDetail(Booking booking) {
        if (booking.getStartTime() == null || booking.getEndTime() == null)
            return "";
        long mins = java.time.Duration.between(booking.getStartTime(), booking.getEndTime()).toMinutes();
        if ("HOURLY".equals(booking.getPricingStrategy())) {
            return String.format("%.1f giờ (%d phút)", mins / 60.0, mins);
        } else if ("DAILY".equals(booking.getPricingStrategy())) {
            long days = Math.max(1, (long) Math.ceil(mins / 1440.0));
            return days + " ngày";
        }
        return mins + " phút";
    }

    private String resolveDecoratorType(String d) {
        if (d == null)
            return "SURCHARGE";
        String lower = d.toLowerCase();
        if (lower.contains("vật tư") || lower.contains("vat tu"))
            return "MATERIAL";
        if (lower.contains("combo") || lower.contains("discount") || lower.startsWith("-"))
            return "DISCOUNT";
        return "SURCHARGE";
    }

    private String[] parseDecoratorLine(String d) {
        int idx = d.lastIndexOf(": ");
        if (idx == -1)
            return new String[] { d, "" };
        return new String[] { d.substring(0, idx).trim(), d.substring(idx + 2).trim() };
    }

    private BigDecimal parseAmount(String text) {
        if (text == null || text.isBlank())
            return BigDecimal.ZERO;
        try {
            String cleaned = text.replaceAll("[^\\d.\\-]", "");
            if (cleaned.isBlank())
                return BigDecimal.ZERO;
            return new BigDecimal(cleaned);
        } catch (Exception e) {
            return BigDecimal.ZERO;
        }
    }

    // ===================================================================
    // createOrUpdateDraftInvoice – gọi ngay sau khi tạo/cập nhật booking
    // ===================================================================

    @Transactional
    public Invoice createOrUpdateDraftInvoice(Booking booking) {
        Optional<Invoice> existing = invoiceRepository.findByBookingId(booking.getId());

        if (existing.isPresent()) {
            Invoice inv = existing.get();
            // Chỉ cập nhật nếu còn ở trạng thái DRAFT
            if ("DRAFT".equals(inv.getStatus())) {
                syncFromBooking(inv, booking);
                touchInvoiceHandler(inv);
                Invoice saved = invoiceRepository.save(inv);
                log.info("Cập nhật DRAFT invoice {} cho booking {}", saved.getInvoiceNumber(), booking.getId());
                return saved;
            }
            return inv;
        }

        Invoice inv = Invoice.builder()
                .invoiceNumber(generateInvoiceNumber(booking))
                .booking(booking)
                .status("DRAFT")
                .build();
        syncFromBooking(inv, booking);
        touchInvoiceHandler(inv);
        Invoice saved = invoiceRepository.save(inv);
        log.info("Tạo DRAFT invoice {} cho booking {}", saved.getInvoiceNumber(), booking.getId());
        return saved;
    }

    private void syncFromBooking(Invoice inv, Booking booking) {
        inv.setCustomerName(booking.getCustomerName());
        inv.setCustomerEmail(booking.getCustomerEmail());
        inv.setCustomerPhone(booking.getCustomerPhone());
        inv.setResourceName(booking.getResourceName());
        inv.setPricingStrategy(booking.getPricingStrategy());
        inv.setStartTime(booking.getStartTime());
        inv.setEndTime(booking.getEndTime());
        inv.setBaseBookingFee(booking.getBaseBookingFee());
        inv.setMaterialFee(booking.getMaterialFee());

        // Giữ nguyên extraFee (vật tư ngoài đã thêm thủ công)
        BigDecimal extra = inv.getExtraFee() != null ? inv.getExtraFee() : BigDecimal.ZERO;

        BigDecimal sub = booking.getBaseBookingFee()
                .add(booking.getMaterialFee())
                .add(extra);
        inv.setSubtotal(sub);
        inv.setTotalAmount(booking.getTotalPrice() != null ? booking.getTotalPrice().add(extra) : sub);

        // Cọc: ưu tiên paidAmount (đã thực thu qua cổng), fallback sang depositAmount
        // (thỏa thuận khi đặt lịch)
        BigDecimal paid = booking.getPaidAmount() != null ? booking.getPaidAmount() : BigDecimal.ZERO;
        BigDecimal agreedDeposit = booking.getDepositAmount() != null ? booking.getDepositAmount() : BigDecimal.ZERO;
        BigDecimal effectiveDeposit = paid.compareTo(BigDecimal.ZERO) > 0 ? paid : agreedDeposit;
        inv.setDepositAmount(effectiveDeposit);
        inv.setRemainingAmount(inv.getTotalAmount().subtract(effectiveDeposit).max(BigDecimal.ZERO));

        // Merge line items: giữ các dòng thêm thủ công (vật tư ngoài, phụ phí, giảm giá), rebuild phần tự động từ booking
        List<Map<String, Object>> manualLines = new ArrayList<>();
        if (inv.getLineItems() != null) {
            for (Map<String, Object> item : inv.getLineItems()) {
                if (isManualInvoiceLineItem(item)) {
                    manualLines.add(item);
                }
            }
        }
        List<Map<String, Object>> freshLines = buildLineItemsFromBooking(booking);
        freshLines.addAll(manualLines);
        inv.setLineItems(freshLines);
    }

    /** Dòng do người dùng thêm qua hóa đơn — không được mất khi đồng bộ từ booking / xuất ISSUED. */
    private boolean isManualInvoiceLineItem(Map<String, Object> item) {
        if (item == null) {
            return false;
        }
        Object t = item.get("itemType");
        if (t == null) {
            return false;
        }
        String type = String.valueOf(t);
        return "EXTRA".equals(type) || "SURCHARGE".equals(type) || "DISCOUNT".equals(type);
    }

    // ===================================================================
    // issueInvoice – gọi khi booking COMPLETED
    // ===================================================================

    @Transactional
    public Invoice issueInvoice(Booking booking) {
        Invoice inv = invoiceRepository.findByBookingId(booking.getId())
                .orElseGet(() -> {
                    Invoice newInv = Invoice.builder()
                            .invoiceNumber(generateInvoiceNumber(booking))
                            .booking(booking)
                            .status("DRAFT")
                            .build();
                    return newInv;
                });

        syncFromBooking(inv, booking);
        inv.setStatus("ISSUED");
        inv.setIssuedAt(LocalDateTime.now());

        touchInvoiceHandler(inv);
        Invoice saved = invoiceRepository.save(inv);
        log.info("Xuất hóa đơn {} (ISSUED) cho booking {}", saved.getInvoiceNumber(), booking.getId());
        pushInvoiceAmountsToBooking(saved);
        return saved;
    }

    // ===================================================================
    // markPaid – gọi khi nhận tiền thành công
    // ===================================================================

    @Transactional
    public Invoice markPaid(UUID bookingId) {
        Invoice inv = invoiceRepository.findByBookingId(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn cho booking: " + bookingId));
        if ("PAID".equals(inv.getStatus())) {
            return inv;
        }
        inv.setStatus("PAID");
        inv.setPaidAt(LocalDateTime.now());
        inv.setRemainingAmount(BigDecimal.ZERO);
        touchInvoiceHandler(inv);
        Invoice saved = invoiceRepository.save(inv);
        log.info("Hóa đơn {} đã thanh toán (PAID)", saved.getInvoiceNumber());
        pushPaidSnapshotToBooking(saved);
        return saved;
    }

    /**
     * Thanh toán tiền mặt – ghi nhận trực tiếp, không qua cổng thanh toán.
     *
     * @param bookingId  ID booking
     * @param paidAmount Số tiền nhận được (null = toàn bộ)
     * @param notes      Ghi chú (tùy chọn)
     */
    @Transactional
    public Invoice markPaidCash(UUID bookingId, BigDecimal paidAmount, String notes) {
        Invoice inv = invoiceRepository.findByBookingId(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn cho booking: " + bookingId));

        if ("PAID".equals(inv.getStatus())) {
            throw new RuntimeException("Hóa đơn này đã được thanh toán trước đó");
        }

        // Nếu không truyền số tiền → thanh toán toàn phần
        BigDecimal totalAmt = inv.getTotalAmount() != null ? inv.getTotalAmount() : BigDecimal.ZERO;
        BigDecimal actualPaid = (paidAmount != null && paidAmount.compareTo(BigDecimal.ZERO) > 0)
                ? paidAmount
                : totalAmt;

        // Ghi dòng thanh toán tiền mặt vào line items
        Map<String, Object> cashLine = new LinkedHashMap<>();
        cashLine.put("type", "PAYMENT");
        cashLine.put("name", "Thanh toán tiền mặt");
        cashLine.put("amount", actualPaid);
        cashLine.put("paidAt", LocalDateTime.now().toString());
        cashLine.put("method", "CASH");
        if (notes != null && !notes.isBlank())
            cashLine.put("notes", notes);
        if (inv.getLineItems() == null)
            inv.setLineItems(new ArrayList<>());
        inv.getLineItems().add(cashLine);

        inv.setStatus("PAID");
        inv.setPaidAt(LocalDateTime.now());
        inv.setDepositAmount(actualPaid);
        inv.setRemainingAmount(totalAmt.subtract(actualPaid).max(BigDecimal.ZERO));
        if (notes != null && !notes.isBlank())
            inv.setNotes(notes);

        touchInvoiceHandler(inv);
        Invoice saved = invoiceRepository.save(inv);
        log.info("Hóa đơn {} thanh toán tiền mặt: {}đ", saved.getInvoiceNumber(), actualPaid);
        pushPaidSnapshotToBooking(saved);
        return saved;
    }

    // ===================================================================
    // cancelInvoice – gọi khi booking CANCELLED
    // ===================================================================

    @Transactional
    public Invoice cancelInvoice(Booking booking, BigDecimal retainAmount, String reason) {
        Invoice inv = invoiceRepository.findByBookingId(booking.getId())
                .orElseGet(() -> {
                    Invoice newInv = Invoice.builder()
                            .invoiceNumber(generateInvoiceNumber(booking))
                            .booking(booking)
                            .status("DRAFT")
                            .build();
                    syncFromBooking(newInv, booking);
                    return newInv;
                });

        // Ưu tiên tiền đã thực thu qua cổng, fallback cọc thỏa thuận khi đặt
        BigDecimal paidViaGateway = booking.getPaidAmount() != null ? booking.getPaidAmount() : BigDecimal.ZERO;
        BigDecimal agreedDeposit = booking.getDepositAmount() != null ? booking.getDepositAmount() : BigDecimal.ZERO;
        BigDecimal deposit = paidViaGateway.compareTo(BigDecimal.ZERO) > 0 ? paidViaGateway : agreedDeposit;
        BigDecimal retain = retainAmount != null ? retainAmount : BigDecimal.ZERO;
        // Nếu deposit = 0 nhưng retain > 0 (người dùng nhập override khi hủy),
        // dùng retain làm deposit để ghi nhận đúng tiền thực thu vào invoice
        if (deposit.compareTo(BigDecimal.ZERO) == 0 && retain.compareTo(BigDecimal.ZERO) > 0) {
            deposit = retain;
        }
        BigDecimal refund = deposit.subtract(retain).max(BigDecimal.ZERO);

        inv.setStatus(deposit.compareTo(BigDecimal.ZERO) > 0 ? "CANCELLED" : "VOID");
        inv.setCancelledAt(LocalDateTime.now());
        inv.setDepositAmount(deposit);
        inv.setRefundAmount(refund);
        inv.setRemainingAmount(BigDecimal.ZERO);

        String noteText = "Hủy booking";
        if (reason != null && !reason.isBlank())
            noteText += ": " + reason;
        if (deposit.compareTo(BigDecimal.ZERO) > 0) {
            noteText += String.format(". Đã nhận cọc: %sđ, Giữ lại: %sđ, Hoàn lại: %sđ",
                    deposit.toPlainString(), retain.toPlainString(), refund.toPlainString());
        }
        inv.setNotes((inv.getNotes() != null ? inv.getNotes() + "\n" : "") + noteText);

        // Thêm dòng ghi nhận cọc/hoàn tiền vào lineItems
        if (deposit.compareTo(BigDecimal.ZERO) > 0) {
            Map<String, Object> depositLine = new LinkedHashMap<>();
            depositLine.put("itemType", "DEPOSIT");
            depositLine.put("name", "Tiền cọc đã nhận");
            depositLine.put("detail", "");
            depositLine.put("quantity", 1);
            depositLine.put("unit", "");
            depositLine.put("unitPrice", deposit);
            depositLine.put("subtotal", deposit.negate());
            depositLine.put("amountText", "-" + deposit.toPlainString() + "đ");
            List<Map<String, Object>> lines = new ArrayList<>(inv.getLineItems());
            lines.add(depositLine);

            if (retain.compareTo(BigDecimal.ZERO) > 0) {
                Map<String, Object> retainLine = new LinkedHashMap<>();
                retainLine.put("itemType", "PENALTY");
                retainLine.put("name", "Phí hủy (giữ lại)");
                retainLine.put("detail", reason != null ? reason : "");
                retainLine.put("quantity", 1);
                retainLine.put("unit", "");
                retainLine.put("unitPrice", retain);
                retainLine.put("subtotal", retain);
                retainLine.put("amountText", "+" + retain.toPlainString() + "đ");
                lines.add(retainLine);
            }
            inv.setLineItems(lines);
        }

        touchInvoiceHandler(inv);
        Invoice saved = invoiceRepository.save(inv);
        log.info("Hóa đơn {} đã hủy ({}), hoàn: {}đ", saved.getInvoiceNumber(), saved.getStatus(), refund);
        return saved;
    }

    // ===================================================================
    // addExtraItem – thêm vật tư ngoài vào hóa đơn đang diễn ra
    // ===================================================================

    @Transactional
    public Invoice addExtraItem(UUID bookingId, AddExtraItemRequest req) {
        Invoice inv = invoiceRepository.findByBookingId(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn cho booking: " + bookingId));

        if ("PAID".equals(inv.getStatus()) || "VOID".equals(inv.getStatus())) {
            throw new RuntimeException("Không thể chỉnh sửa hóa đơn ở trạng thái: " + inv.getStatus());
        }

        String itemType = normalizeItemType(req.getItemType());
        BigDecimal qty = req.getQuantity() != null ? req.getQuantity() : BigDecimal.ONE;
        BigDecimal unitPrice = req.getUnitPrice() != null ? req.getUnitPrice() : BigDecimal.ZERO;
        BigDecimal subtotal = unitPrice.multiply(qty);
        if ("DISCOUNT".equals(itemType) && subtotal.compareTo(BigDecimal.ZERO) > 0) {
            subtotal = subtotal.negate();
        }

        Material extraMaterial = null;
        if ("EXTRA".equals(itemType) && req.getMaterialId() != null && !req.getMaterialId().isBlank()) {
            extraMaterial = resolveOwnedMaterial(inv.getBooking(), req.getMaterialId());
            int requiredQty = Math.max(0, qty.setScale(0, java.math.RoundingMode.CEILING).intValue());
            if (requiredQty > 0) {
                int currentStock = Math.max(0, extraMaterial.getStockQuantity());
                if (currentStock < requiredQty) {
                    throw new RuntimeException("Không đủ tồn kho vật tư ngoài: " + extraMaterial.getName()
                            + " (cần " + requiredQty + ", còn " + currentStock + ")");
                }
                extraMaterial.setStockQuantity(currentStock - requiredQty);
                materialRepository.save(extraMaterial);

                MaterialUsageLog usageLog = new MaterialUsageLog(
                        extraMaterial,
                        inv.getBooking(),
                        requiredQty,
                        "DEDUCTED",
                        "MANUAL_EXTRA");
                usageLog.setOwner(inv.getBooking().getOwner());
                usageLog.setConfirmedBy("INVOICE_EXTRA_ITEM");
                usageLog.setConfirmedAt(LocalDateTime.now());
                materialUsageLogRepository.save(usageLog);
            }
        }

        Map<String, Object> item = new LinkedHashMap<>();
        item.put("itemType", itemType);
        item.put("name", req.getName());
        item.put("detail", req.getNotes() != null ? req.getNotes() : "");
        item.put("quantity", qty);
        item.put("unit", req.getUnit() != null ? req.getUnit() : "cái");
        item.put("unitPrice", unitPrice);
        item.put("subtotal", subtotal);
        item.put("amountText", (subtotal.compareTo(BigDecimal.ZERO) >= 0 ? "+" : "") + subtotal.toPlainString() + "đ");
        item.put("addedAt", LocalDateTime.now().toString());
        if (extraMaterial != null) {
            item.put("materialId", extraMaterial.getId().toString());
        }

        List<Map<String, Object>> lines = new ArrayList<>(inv.getLineItems());
        lines.add(item);
        inv.setLineItems(lines);

        // Cập nhật extraFee và tổng
        BigDecimal newExtra = inv.getExtraFee().add(subtotal);
        inv.setExtraFee(newExtra);
        BigDecimal newTotal = inv.getTotalAmount().add(subtotal);
        inv.setTotalAmount(newTotal);
        inv.setRemainingAmount(newTotal.subtract(inv.getDepositAmount()).max(BigDecimal.ZERO));

        touchInvoiceHandler(inv);
        Invoice saved = invoiceRepository.save(inv);
        log.info("Thêm item '{}' vào hóa đơn {}: +{}đ", req.getName(), saved.getInvoiceNumber(), subtotal);
        pushInvoiceAmountsToBooking(saved);
        return saved;
    }

    // ===================================================================
    // removeExtraItem – xóa dòng vật tư ngoài
    // ===================================================================

    @Transactional
    public Invoice removeExtraItem(UUID bookingId, int lineIndex) {
        ownerScopeService.requireAdmin();
        Invoice inv = invoiceRepository.findByBookingId(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn"));

        if ("PAID".equals(inv.getStatus()) || "VOID".equals(inv.getStatus())) {
            throw new RuntimeException("Không thể chỉnh sửa hóa đơn ở trạng thái: " + inv.getStatus());
        }

        List<Map<String, Object>> lines = new ArrayList<>(inv.getLineItems());
        if (lineIndex < 0 || lineIndex >= lines.size()) {
            throw new RuntimeException("Chỉ số dòng không hợp lệ: " + lineIndex);
        }

        Map<String, Object> removed = lines.get(lineIndex);
        if (!"EXTRA".equals(removed.get("itemType"))) {
            throw new RuntimeException("Chỉ có thể xóa dòng vật tư ngoài (EXTRA)");
        }

        BigDecimal subtotal = removed.get("subtotal") instanceof BigDecimal
                ? (BigDecimal) removed.get("subtotal")
                : new BigDecimal(removed.get("subtotal").toString());

        Object materialIdRaw = removed.get("materialId");
        if (materialIdRaw != null && !String.valueOf(materialIdRaw).isBlank()) {
            Material material = resolveOwnedMaterial(inv.getBooking(), String.valueOf(materialIdRaw));
            BigDecimal qty = removed.get("quantity") instanceof BigDecimal
                    ? (BigDecimal) removed.get("quantity")
                    : new BigDecimal(String.valueOf(removed.getOrDefault("quantity", "0")));
            int restoreQty = Math.max(0, qty.setScale(0, java.math.RoundingMode.CEILING).intValue());
            if (restoreQty > 0) {
                material.setStockQuantity(Math.max(0, material.getStockQuantity()) + restoreQty);
                materialRepository.save(material);
            }
        }

        lines.remove(lineIndex);
        inv.setLineItems(lines);
        inv.setExtraFee(inv.getExtraFee().subtract(subtotal).max(BigDecimal.ZERO));
        inv.setTotalAmount(inv.getTotalAmount().subtract(subtotal).max(BigDecimal.ZERO));
        inv.setRemainingAmount(inv.getTotalAmount().subtract(inv.getDepositAmount()).max(BigDecimal.ZERO));

        touchInvoiceHandler(inv);
        Invoice saved = invoiceRepository.save(inv);
        pushInvoiceAmountsToBooking(saved);
        return saved;
    }

    private String normalizeItemType(String itemType) {
        if (itemType == null || itemType.isBlank()) {
            return "EXTRA";
        }
        return itemType.trim().toUpperCase(Locale.ROOT);
    }

    private Material resolveOwnedMaterial(Booking booking, String materialId) {
        UUID ownerId = booking.getOwner() != null ? booking.getOwner().getId() : null;
        if (ownerId == null) {
            throw new RuntimeException("Booking không có owner để đối chiếu vật tư");
        }
        UUID materialUuid;
        try {
            materialUuid = UUID.fromString(materialId.trim());
        } catch (Exception ex) {
            throw new RuntimeException("materialId không hợp lệ: " + materialId);
        }
        return materialRepository.findByIdAndOwner_Id(materialUuid, ownerId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy vật tư ngoài hợp lệ"));
    }

    // ===================================================================
    // Query methods
    // ===================================================================

    public List<Invoice> getAllInvoices() {
        return invoiceRepository.findAllByOrderByCreatedAtDesc();
    }

    public Optional<Invoice> getByBookingId(UUID bookingId) {
        return invoiceRepository.findByBookingId(bookingId);
    }

    public Optional<Invoice> getById(UUID id) {
        return invoiceRepository.findById(id);
    }
}
