package com.booking.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.TenantId;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Entity đại diện cho Hóa đơn (Invoice).
 *
 * Vòng đời:
 *   DRAFT   → tạo khi booking được xác nhận (ước tính)
 *   ISSUED  → xuất chính thức khi booking hoàn thành
 *   PAID    → đã nhận thanh toán đầy đủ
 *   CANCELLED → booking bị hủy (có thể giữ lại tiền cọc)
 *   VOID    → hủy không phát sinh chi phí gì
 *
 * Pattern: Builder (nested class InvoiceBuilder)
 */
@Entity
@Table(name = "invoices", indexes = {
        @Index(name = "idx_invoice_booking", columnList = "booking_id"),
        @Index(name = "idx_invoice_number", columnList = "invoice_number"),
        @Index(name = "idx_invoice_status", columnList = "status")
})
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class Invoice {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    /** Mã hóa đơn dạng HD-YYYYMMDD-XXXXXX, sinh tự động */
    @Column(name = "invoice_number", unique = true, nullable = false, length = 30)
    private String invoiceNumber;

    /** Booking liên kết */
    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "booking_id", nullable = false)
    private Booking booking;

    /**
     * Trạng thái hóa đơn:
     * DRAFT | ISSUED | PAID | CANCELLED | VOID
     */
    @Column(name = "status", nullable = false, length = 20)
    private String status = "DRAFT";

    /** Tên khách hàng (snapshot tại thời điểm tạo hóa đơn) */
    @Column(name = "customer_name", length = 255)
    private String customerName;

    @Column(name = "customer_email", length = 255)
    private String customerEmail;

    @Column(name = "customer_phone", length = 30)
    private String customerPhone;

    /** Tên tài nguyên (snapshot) */
    @Column(name = "resource_name", length = 255)
    private String resourceName;

    /** Chiến lược giá (snapshot) */
    @Column(name = "pricing_strategy", length = 50)
    private String pricingStrategy;

    @Column(name = "start_time")
    private LocalDateTime startTime;

    @Column(name = "end_time")
    private LocalDateTime endTime;

    /** Phí dịch vụ đặt lịch cơ bản */
    @Column(name = "base_booking_fee", precision = 19, scale = 2)
    private BigDecimal baseBookingFee = BigDecimal.ZERO;

    /** Tổng chi phí vật tư tiêu hao tự động (từ resource) */
    @Column(name = "material_fee", precision = 19, scale = 2)
    private BigDecimal materialFee = BigDecimal.ZERO;

    /** Tổng chi phí vật tư ngoài (nhân viên thêm thủ công) */
    @Column(name = "extra_fee", precision = 19, scale = 2)
    private BigDecimal extraFee = BigDecimal.ZERO;

    /** Tổng tiền trước thuế/phụ phí */
    @Column(name = "subtotal", precision = 19, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;

    /** Tổng tiền cuối cùng */
    @Column(name = "total_amount", precision = 19, scale = 2)
    private BigDecimal totalAmount = BigDecimal.ZERO;

    /** Tiền cọc đã nhận (nếu thanh toán theo DEPOSIT mode) */
    @Column(name = "deposit_amount", precision = 19, scale = 2)
    private BigDecimal depositAmount = BigDecimal.ZERO;

    /** Số tiền còn lại cần thanh toán */
    @Column(name = "remaining_amount", precision = 19, scale = 2)
    private BigDecimal remainingAmount = BigDecimal.ZERO;

    /** Số tiền hoàn lại nếu hủy (nếu có) */
    @Column(name = "refund_amount", precision = 19, scale = 2)
    private BigDecimal refundAmount = BigDecimal.ZERO;

    /** Lý do hủy hoặc ghi chú */
    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    /**
     * Các dòng chi tiết trong hóa đơn.
     * Mỗi dòng là một Map với các key: itemType, name, quantity, unit, unitPrice, subtotal
     * itemType: SERVICE | MATERIAL | EXTRA | SURCHARGE | DISCOUNT | DEPOSIT
     *
     * Lưu dạng JSONB để linh hoạt.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "line_items", columnDefinition = "jsonb")
    private List<Map<String, Object>> lineItems = new ArrayList<>();

    @Column(name = "issued_at")
    private LocalDateTime issuedAt;

    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    @Column(name = "cancelled_at")
    private LocalDateTime cancelledAt;

    /** Staff/admin xử lý hóa đơn lần cuối (sync, xuất, thanh toán, hủy...) — chỉ để audit, hiển thị cho admin */
    @Column(name = "last_handled_by_user_id")
    private UUID lastHandledByUserId;

    @Column(name = "last_handled_by_display_name", length = 200)
    private String lastHandledByDisplayName;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // ===================================================================
    // Lifecycle
    // ===================================================================

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    // ===================================================================
    // Builder Pattern
    // ===================================================================

    public static class InvoiceBuilder {
        private final Invoice invoice = new Invoice();

        public InvoiceBuilder invoiceNumber(String n) { invoice.invoiceNumber = n; return this; }
        public InvoiceBuilder booking(Booking b) { invoice.booking = b; return this; }
        public InvoiceBuilder status(String s) { invoice.status = s; return this; }
        public InvoiceBuilder customerName(String v) { invoice.customerName = v; return this; }
        public InvoiceBuilder customerEmail(String v) { invoice.customerEmail = v; return this; }
        public InvoiceBuilder customerPhone(String v) { invoice.customerPhone = v; return this; }
        public InvoiceBuilder resourceName(String v) { invoice.resourceName = v; return this; }
        public InvoiceBuilder pricingStrategy(String v) { invoice.pricingStrategy = v; return this; }
        public InvoiceBuilder startTime(LocalDateTime v) { invoice.startTime = v; return this; }
        public InvoiceBuilder endTime(LocalDateTime v) { invoice.endTime = v; return this; }
        public InvoiceBuilder baseBookingFee(BigDecimal v) { invoice.baseBookingFee = v != null ? v : BigDecimal.ZERO; return this; }
        public InvoiceBuilder materialFee(BigDecimal v) { invoice.materialFee = v != null ? v : BigDecimal.ZERO; return this; }
        public InvoiceBuilder extraFee(BigDecimal v) { invoice.extraFee = v != null ? v : BigDecimal.ZERO; return this; }
        public InvoiceBuilder subtotal(BigDecimal v) { invoice.subtotal = v != null ? v : BigDecimal.ZERO; return this; }
        public InvoiceBuilder totalAmount(BigDecimal v) { invoice.totalAmount = v != null ? v : BigDecimal.ZERO; return this; }
        public InvoiceBuilder depositAmount(BigDecimal v) { invoice.depositAmount = v != null ? v : BigDecimal.ZERO; return this; }
        public InvoiceBuilder remainingAmount(BigDecimal v) { invoice.remainingAmount = v != null ? v : BigDecimal.ZERO; return this; }
        public InvoiceBuilder lineItems(List<Map<String, Object>> v) { invoice.lineItems = v != null ? v : new ArrayList<>(); return this; }
        public InvoiceBuilder notes(String v) { invoice.notes = v; return this; }

        public Invoice build() { return invoice; }
    }

    public static InvoiceBuilder builder() { return new InvoiceBuilder(); }

    // ===================================================================
    // Getters / Setters
    // ===================================================================

    public UUID getId() { return id; }
    public String getTenantId() { return tenantId; }
    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
    public Booking getBooking() { return booking; }
    public void setBooking(Booking booking) { this.booking = booking; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }
    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String customerPhone) { this.customerPhone = customerPhone; }
    public String getResourceName() { return resourceName; }
    public void setResourceName(String resourceName) { this.resourceName = resourceName; }
    public String getPricingStrategy() { return pricingStrategy; }
    public void setPricingStrategy(String pricingStrategy) { this.pricingStrategy = pricingStrategy; }
    public LocalDateTime getStartTime() { return startTime; }
    public void setStartTime(LocalDateTime startTime) { this.startTime = startTime; }
    public LocalDateTime getEndTime() { return endTime; }
    public void setEndTime(LocalDateTime endTime) { this.endTime = endTime; }
    public BigDecimal getBaseBookingFee() { return baseBookingFee != null ? baseBookingFee : BigDecimal.ZERO; }
    public void setBaseBookingFee(BigDecimal v) { this.baseBookingFee = v; }
    public BigDecimal getMaterialFee() { return materialFee != null ? materialFee : BigDecimal.ZERO; }
    public void setMaterialFee(BigDecimal v) { this.materialFee = v; }
    public BigDecimal getExtraFee() { return extraFee != null ? extraFee : BigDecimal.ZERO; }
    public void setExtraFee(BigDecimal v) { this.extraFee = v; }
    public BigDecimal getSubtotal() { return subtotal != null ? subtotal : BigDecimal.ZERO; }
    public void setSubtotal(BigDecimal v) { this.subtotal = v; }
    public BigDecimal getTotalAmount() { return totalAmount != null ? totalAmount : BigDecimal.ZERO; }
    public void setTotalAmount(BigDecimal v) { this.totalAmount = v; }
    public BigDecimal getDepositAmount() { return depositAmount != null ? depositAmount : BigDecimal.ZERO; }
    public void setDepositAmount(BigDecimal v) { this.depositAmount = v; }
    public BigDecimal getRemainingAmount() { return remainingAmount != null ? remainingAmount : BigDecimal.ZERO; }
    public void setRemainingAmount(BigDecimal v) { this.remainingAmount = v; }
    public BigDecimal getRefundAmount() { return refundAmount != null ? refundAmount : BigDecimal.ZERO; }
    public void setRefundAmount(BigDecimal v) { this.refundAmount = v; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public List<Map<String, Object>> getLineItems() { return lineItems != null ? lineItems : new ArrayList<>(); }
    public void setLineItems(List<Map<String, Object>> lineItems) { this.lineItems = lineItems; }
    public LocalDateTime getIssuedAt() { return issuedAt; }
    public void setIssuedAt(LocalDateTime issuedAt) { this.issuedAt = issuedAt; }
    public LocalDateTime getPaidAt() { return paidAt; }
    public void setPaidAt(LocalDateTime paidAt) { this.paidAt = paidAt; }
    public LocalDateTime getCancelledAt() { return cancelledAt; }
    public void setCancelledAt(LocalDateTime cancelledAt) { this.cancelledAt = cancelledAt; }

    public UUID getLastHandledByUserId() { return lastHandledByUserId; }
    public void setLastHandledByUserId(UUID lastHandledByUserId) { this.lastHandledByUserId = lastHandledByUserId; }
    public String getLastHandledByDisplayName() { return lastHandledByDisplayName; }
    public void setLastHandledByDisplayName(String lastHandledByDisplayName) { this.lastHandledByDisplayName = lastHandledByDisplayName; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }

    /** Tiện ích: trả về bookingId để serialize JSON mà không cần load toàn bộ Booking */
    @JsonProperty("bookingId")
    public String getBookingId() {
        return booking != null ? booking.getId().toString() : null;
    }
}
