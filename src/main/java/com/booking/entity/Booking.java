package com.booking.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Entity đại diện cho Đơn đặt lịch (Booking)
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Entity
@Table(name = "bookings", indexes = {
        @Index(name = "idx_booking_resource", columnList = "resource_id"),
        @Index(name = "idx_booking_time", columnList = "start_time, end_time"),
        @Index(name = "idx_booking_status", columnList = "status")
})
@JsonIgnoreProperties({ "hibernateLazyInitializer", "handler" })
public class Booking {

    /**
     * ID đơn đặt lịch - Sử dụng UUID để đảm bảo tính duy nhất toàn cục
     */
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    /**
     * Tài nguyên được đặt (Liên kết với bảng resources)
     */
    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "resource_id", nullable = false, foreignKey = @ForeignKey(name = "fk_booking_resource"))
    @JsonIgnore
    private Resource resource;

    /**
     * Thời gian bắt đầu đặt lịch
     */
    @Column(name = "start_time", nullable = false)
    private LocalDateTime startTime;

    /**
     * Thời gian kết thúc đặt lịch
     */
    @Column(name = "end_time", nullable = false)
    private LocalDateTime endTime;

    /**
     * Phí đặt lịch cơ bản (chỉ từ PricingStrategy, chưa tính vật tư + phụ phí)
     */
    @Column(name = "base_booking_fee", precision = 19, scale = 2)
    private BigDecimal baseBookingFee = BigDecimal.ZERO;

    /**
     * Tổng chi phí vật tư tiêu hao gắn với booking
     */
    @Column(name = "material_fee", precision = 19, scale = 2)
    private BigDecimal materialFee = BigDecimal.ZERO;

    /**
     * Tổng giá tiền sau khi áp dụng các chiến lược tính giá và decorator
     * = baseBookingFee + materialFee + surcharges (decorators) - discounts (combo)
     */
    @Column(name = "total_price", nullable = false, precision = 19, scale = 2)
    private BigDecimal totalPrice;

    /**
     * Trạng thái đơn đặt lịch
     * Các giá trị: PENDING, CONFIRMED, CANCELLED, COMPLETED
     */
    @Column(name = "status", nullable = false, length = 50)
    private String status = "PENDING";

    /**
     * Tên khách hàng đặt lịch
     */
    @Column(name = "customer_name", length = 255)
    private String customerName;

    /**
     * Email khách hàng
     */
    @Column(name = "customer_email", length = 255)
    private String customerEmail;

    /**
     * Số điện thoại khách hàng
     */
    @Column(name = "customer_phone", length = 20)
    private String customerPhone;

    /**
     * Ghi chú đặc biệt từ khách hàng
     */
    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    /**
     * Dữ liệu chuyên biệt theo module (CINEMA/CLINIC/...)
     * Lưu dạng JSONB để mở rộng đa lĩnh vực linh hoạt.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "module_context", columnDefinition = "jsonb")
    private Map<String, Object> moduleContext = new HashMap<>();

    /**
     * Mã chiến lược tính giá đã áp dụng (HOURLY, DAILY, WEEKLY...)
     */
    @Column(name = "pricing_strategy", length = 50)
    private String pricingStrategy;

    /**
     * Phương thức thanh toán
     * Các giá trị: NONE, VNPAY, QR
     */
    @Column(name = "payment_method", length = 30)
    private String paymentMethod = "NONE";

    /**
     * Trạng thái thanh toán
     * Các giá trị: UNPAID, PENDING, PARTIALLY_PAID, PAID, FAILED, REFUNDED
     */
    @Column(name = "payment_status", length = 30)
    private String paymentStatus = "UNPAID";

    /**
     * Chế độ thanh toán: FULL hoặc DEPOSIT
     */
    @Column(name = "payment_mode", length = 20)
    private String paymentMode = "FULL";

    /**
     * Tỷ lệ đặt cọc (%), chỉ dùng khi paymentMode = DEPOSIT
     */
    @Column(name = "deposit_percent")
    private Integer depositPercent;

    /**
     * Số tiền cọc yêu cầu khi tạo đặt lịch (thỏa thuận ban đầu).
     * Khác paidAmount (tiền thực nhận qua cổng thanh toán).
     */
    @Column(name = "deposit_amount", precision = 19, scale = 2)
    private BigDecimal depositAmount = BigDecimal.ZERO;

    /**
     * Số tiền cần thanh toán cho đợt hiện tại
     */
    @Column(name = "payment_amount", precision = 19, scale = 2)
    private BigDecimal paymentAmount;

    /**
     * Số tiền đã thanh toán lũy kế
     */
    @Column(name = "paid_amount", precision = 19, scale = 2)
    private BigDecimal paidAmount = BigDecimal.ZERO;

    /**
     * Số tiền còn phải thanh toán
     */
    @Column(name = "remaining_amount", precision = 19, scale = 2)
    private BigDecimal remainingAmount = BigDecimal.ZERO;

    /**
     * Mã giao dịch tham chiếu phía merchant (vnp_TxnRef hoặc mã QR nội bộ)
     */
    @Column(name = "payment_txn_ref", length = 100)
    private String paymentTxnRef;

    /**
     * Mã giao dịch phía cổng thanh toán (vnp_TransactionNo)
     */
    @Column(name = "payment_gateway_txn", length = 100)
    private String paymentGatewayTxn;

    /**
     * Thời điểm thanh toán thành công
     */
    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    /**
     * Danh sách các phụ phí đã áp dụng (Decorator Pattern)
     * Lưu dạng: ["VAT: +50000đ", "ServiceFee: +25000đ"]
     */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "booking_decorators", joinColumns = @JoinColumn(name = "booking_id"))
    @Column(name = "decorator_description")
    private List<String> appliedDecorators = new ArrayList<>();

    /**
     * Chủ sở hữu booking (mỗi tài khoản có dữ liệu độc lập)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    @JsonIgnore
    private User owner;

    /**
     * User (staff/admin) tạo đặt lịch.
     */
    @Column(name = "created_by_user_id")
    private UUID createdByUserId;

    @Column(name = "created_by_display_name", length = 200)
    private String createdByDisplayName;

    /** User thực hiện hủy đặt lịch */
    @Column(name = "cancelled_by_user_id")
    private UUID cancelledByUserId;

    @Column(name = "cancelled_by_display_name", length = 200)
    private String cancelledByDisplayName;

    @Column(name = "cancelled_at")
    private LocalDateTime cancelledAt;

    /** Lý do hủy (nhập khi hủy) */
    @Column(name = "cancellation_reason", columnDefinition = "TEXT")
    private String cancellationReason;

    /**
     * Tên hiển thị người tạo (khi cột audit trống, lấy từ owner trong @PostLoad). Không map DB.
     */
    @Transient
    private String creatorDisplayResolved;

    /**
     * Thời gian checkout thực tế
     */
    @Column(name = "actual_check_out_time")
    private LocalDateTime actualCheckOutTime;

    /**
     * Thời gian checkin thực tế
     */
    @Column(name = "actual_check_in_time")
    private LocalDateTime actualCheckInTime;

    /**
     * Thời gian tạo bản ghi
     */
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    /**
     * Thời gian cập nhật bản ghi
     */
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // ===================================================================
    // Lifecycle Callbacks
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

    @PostLoad
    protected void resolveCreatorDisplayForApi() {
        creatorDisplayResolved = null;
        if (createdByDisplayName != null && !createdByDisplayName.isBlank()) {
            creatorDisplayResolved = createdByDisplayName.trim();
            return;
        }
        try {
            if (owner != null) {
                creatorDisplayResolved = owner.getDisplayName();
            }
        } catch (Exception ignored) {
            // lazy / ngoài session — để getter trả về null hoặc chỉ field
        }
    }

    // ===================================================================
    // Constructors
    // ===================================================================

    public Booking() {
    }

    public Booking(Resource resource, LocalDateTime startTime, LocalDateTime endTime) {
        this.resource = resource;
        this.startTime = startTime;
        this.endTime = endTime;
    }

    // ===================================================================
    // Getters and Setters
    // ===================================================================

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public Resource getResource() {
        return resource;
    }

    public void setResource(Resource resource) {
        this.resource = resource;
    }

    /**
     * Trả về resourceId cho JSON serialization
     */
    @JsonProperty("resourceId")
    public String getResourceId() {
        return resource != null ? resource.getId().toString() : null;
    }

    /**
     * Trả về tên resource cho JSON serialization
     */
    @JsonProperty("resourceName")
    public String getResourceName() {
        return resource != null ? resource.getName() : null;
    }

    /**
     * Trả về giá cơ bản của resource cho JSON serialization
     */
    @JsonProperty("resourceBasePrice")
    public java.math.BigDecimal getResourceBasePrice() {
        return resource != null ? resource.getBasePrice() : java.math.BigDecimal.ZERO;
    }

    public LocalDateTime getStartTime() {
        return startTime;
    }

    public void setStartTime(LocalDateTime startTime) {
        this.startTime = startTime;
    }

    public LocalDateTime getEndTime() {
        return endTime;
    }

    public void setEndTime(LocalDateTime endTime) {
        this.endTime = endTime;
    }

    public BigDecimal getBaseBookingFee() {
        return baseBookingFee != null ? baseBookingFee : BigDecimal.ZERO;
    }

    public void setBaseBookingFee(BigDecimal baseBookingFee) {
        this.baseBookingFee = baseBookingFee;
    }

    public BigDecimal getMaterialFee() {
        return materialFee != null ? materialFee : BigDecimal.ZERO;
    }

    public void setMaterialFee(BigDecimal materialFee) {
        this.materialFee = materialFee;
    }

    public BigDecimal getTotalPrice() {
        return totalPrice;
    }

    public void setTotalPrice(BigDecimal totalPrice) {
        this.totalPrice = totalPrice;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getCustomerName() {
        return customerName;
    }

    public void setCustomerName(String customerName) {
        this.customerName = customerName;
    }

    public String getCustomerEmail() {
        return customerEmail;
    }

    public void setCustomerEmail(String customerEmail) {
        this.customerEmail = customerEmail;
    }

    public String getCustomerPhone() {
        return customerPhone;
    }

    public void setCustomerPhone(String customerPhone) {
        this.customerPhone = customerPhone;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }

    public Map<String, Object> getModuleContext() {
        return moduleContext;
    }

    public void setModuleContext(Map<String, Object> moduleContext) {
        this.moduleContext = moduleContext;
    }

    public String getPricingStrategy() {
        return pricingStrategy;
    }

    public void setPricingStrategy(String pricingStrategy) {
        this.pricingStrategy = pricingStrategy;
    }

    public String getPaymentMethod() {
        return paymentMethod;
    }

    public void setPaymentMethod(String paymentMethod) {
        this.paymentMethod = paymentMethod;
    }

    public String getPaymentStatus() {
        return paymentStatus;
    }

    public void setPaymentStatus(String paymentStatus) {
        this.paymentStatus = paymentStatus;
    }

    public String getPaymentMode() {
        return paymentMode;
    }

    public void setPaymentMode(String paymentMode) {
        this.paymentMode = paymentMode;
    }

    public Integer getDepositPercent() {
        return depositPercent;
    }

    public void setDepositPercent(Integer depositPercent) {
        this.depositPercent = depositPercent;
    }

    public BigDecimal getDepositAmount() {
        return depositAmount != null ? depositAmount : BigDecimal.ZERO;
    }

    public void setDepositAmount(BigDecimal depositAmount) {
        this.depositAmount = depositAmount != null ? depositAmount : BigDecimal.ZERO;
    }

    public BigDecimal getPaymentAmount() {
        return paymentAmount;
    }

    public void setPaymentAmount(BigDecimal paymentAmount) {
        this.paymentAmount = paymentAmount;
    }

    public BigDecimal getPaidAmount() {
        return paidAmount;
    }

    public void setPaidAmount(BigDecimal paidAmount) {
        this.paidAmount = paidAmount;
    }

    public BigDecimal getRemainingAmount() {
        return remainingAmount;
    }

    public void setRemainingAmount(BigDecimal remainingAmount) {
        this.remainingAmount = remainingAmount;
    }

    public String getPaymentTxnRef() {
        return paymentTxnRef;
    }

    public void setPaymentTxnRef(String paymentTxnRef) {
        this.paymentTxnRef = paymentTxnRef;
    }

    public String getPaymentGatewayTxn() {
        return paymentGatewayTxn;
    }

    public void setPaymentGatewayTxn(String paymentGatewayTxn) {
        this.paymentGatewayTxn = paymentGatewayTxn;
    }

    public LocalDateTime getPaidAt() {
        return paidAt;
    }

    public void setPaidAt(LocalDateTime paidAt) {
        this.paidAt = paidAt;
    }

    public LocalDateTime getActualCheckInTime() {
        return actualCheckInTime;
    }

    public void setActualCheckInTime(LocalDateTime actualCheckInTime) {
        this.actualCheckInTime = actualCheckInTime;
    }

    public LocalDateTime getActualCheckOutTime() {
        return actualCheckOutTime;
    }

    public void setActualCheckOutTime(LocalDateTime actualCheckOutTime) {
        this.actualCheckOutTime = actualCheckOutTime;
    }

    @JsonProperty("decorators")
    public List<String> getAppliedDecorators() {
        return appliedDecorators;
    }

    public void setAppliedDecorators(List<String> appliedDecorators) {
        this.appliedDecorators = appliedDecorators;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    @JsonIgnore
    public User getOwner() {
        return owner;
    }

    public void setOwner(User owner) {
        this.owner = owner;
    }

    public UUID getCreatedByUserId() {
        return createdByUserId;
    }

    public void setCreatedByUserId(UUID createdByUserId) {
        this.createdByUserId = createdByUserId;
    }

    /**
     * JSON/API: ưu tiên {@link #creatorDisplayResolved} (điền trong {@code @PostLoad} từ audit hoặc owner).
     */
    public String getCreatedByDisplayName() {
        if (creatorDisplayResolved != null && !creatorDisplayResolved.isBlank()) {
            return creatorDisplayResolved;
        }
        if (createdByDisplayName != null && !createdByDisplayName.isBlank()) {
            return createdByDisplayName;
        }
        return null;
    }

    public void setCreatedByDisplayName(String createdByDisplayName) {
        this.createdByDisplayName = createdByDisplayName;
        this.creatorDisplayResolved = null;
    }

    public UUID getCancelledByUserId() {
        return cancelledByUserId;
    }

    public void setCancelledByUserId(UUID cancelledByUserId) {
        this.cancelledByUserId = cancelledByUserId;
    }

    public String getCancelledByDisplayName() {
        return cancelledByDisplayName;
    }

    public void setCancelledByDisplayName(String cancelledByDisplayName) {
        this.cancelledByDisplayName = cancelledByDisplayName;
    }

    public LocalDateTime getCancelledAt() {
        return cancelledAt;
    }

    public void setCancelledAt(LocalDateTime cancelledAt) {
        this.cancelledAt = cancelledAt;
    }

    public String getCancellationReason() {
        return cancellationReason;
    }

    public void setCancellationReason(String cancellationReason) {
        this.cancellationReason = cancellationReason;
    }

    /**
     * Tính số giờ giữa thời gian bắt đầu và kết thúc
     * 
     * @return Số giờ đặt lịch
     */
    public long getDurationInHours() {
        return java.time.Duration.between(startTime, endTime).toHours();
    }

    /**
     * Tính số ngày giữa thời gian bắt đầu và kết thúc
     * 
     * @return Số ngày đặt lịch
     */
    public long getDurationInDays() {
        return java.time.Duration.between(startTime, endTime).toDays();
    }

    /**
     * Kiểm tra đơn đặt lịch có đang hoạt động không
     * 
     * @return true nếu đơn đặt đã được xác nhận
     */
    public boolean isConfirmed() {
        return "CONFIRMED".equals(this.status);
    }

    /**
     * Kiểm tra đơn đặt lịch có bị hủy không
     * 
     * @return true nếu đơn đặt đã bị hủy
     */
    public boolean isCancelled() {
        return "CANCELLED".equals(this.status);
    }

    @Override
    public String toString() {
        return "Booking{" +
                "id=" + id +
                ", resourceId=" + (resource != null ? resource.getId() : null) +
                ", startTime=" + startTime +
                ", endTime=" + endTime +
                ", totalPrice=" + totalPrice +
                ", status='" + status + '\'' +
                ", paymentMethod='" + paymentMethod + '\'' +
                ", paymentStatus='" + paymentStatus + '\'' +
                ", paymentMode='" + paymentMode + '\'' +
                ", customerName='" + customerName + '\'' +
                '}';
    }

    /**
     * Builder cho Booking (Builder Pattern)
     * Giải quyết vấn đề khởi tạo đối tượng Booking có quá nhiều thuộc tính
     * giúp mã nguồn tạo đối tượng dễ đọc và tránh thiếu sót tham số
     */
    public static class BookingBuilder {
        private Booking booking;

        public BookingBuilder() {
            this.booking = new Booking();
        }

        public BookingBuilder id(UUID id) {
            this.booking.setId(id);
            return this;
        }

        public BookingBuilder resource(Resource resource) {
            this.booking.setResource(resource);
            return this;
        }

        public BookingBuilder timeFrame(LocalDateTime startTime, LocalDateTime endTime) {
            this.booking.setStartTime(startTime);
            this.booking.setEndTime(endTime);
            return this;
        }

        public BookingBuilder customerInfo(String name, String email, String phone) {
            this.booking.setCustomerName(name);
            this.booking.setCustomerEmail(email);
            this.booking.setCustomerPhone(phone);
            return this;
        }

        public BookingBuilder priceAndStrategy(BigDecimal totalPrice, String pricingStrategy) {
            this.booking.setTotalPrice(totalPrice);
            this.booking.setPricingStrategy(pricingStrategy);
            return this;
        }

        public BookingBuilder baseBookingFee(BigDecimal baseBookingFee) {
            this.booking.setBaseBookingFee(baseBookingFee);
            return this;
        }

        public BookingBuilder materialFee(BigDecimal materialFee) {
            this.booking.setMaterialFee(materialFee);
            return this;
        }

        public BookingBuilder applyDecorators(List<String> decorators) {
            this.booking.setAppliedDecorators(decorators);
            return this;
        }

        public BookingBuilder status(String status) {
            this.booking.setStatus(status);
            return this;
        }

        public BookingBuilder paymentInfo(String method, String status, String mode) {
            this.booking.setPaymentMethod(method);
            this.booking.setPaymentStatus(status);
            this.booking.setPaymentMode(mode);
            return this;
        }

        public BookingBuilder notes(String notes) {
            this.booking.setNotes(notes);
            return this;
        }

        public BookingBuilder moduleContext(Map<String, Object> context) {
            this.booking.setModuleContext(context);
            return this;
        }

        public BookingBuilder checkIn(LocalDateTime checkInTime) {
            this.booking.setActualCheckInTime(checkInTime);
            return this;
        }

        public BookingBuilder checkOut(LocalDateTime checkOutTime) {
            this.booking.setActualCheckOutTime(checkOutTime);
            return this;
        }

        public BookingBuilder owner(User owner) {
            this.booking.setOwner(owner);
            return this;
        }

        public Booking build() {
            return this.booking;
        }
    }
    public String getTenantId() { return tenantId; }

    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
}

