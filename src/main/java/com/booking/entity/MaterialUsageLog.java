package com.booking.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Entity ghi nhận việc trừ / xác nhận vật tư tiêu hao cho mỗi booking.
 *
 * Khi booking COMPLETED:
 * - Vật tư AUTO_DEDUCT → tạo log DEDUCTED (trừ stock ngay)
 * - Vật tư CONFIRM_REQUIRED → tạo log PENDING_CONFIRM (chờ admin xác nhận)
 *
 * Trạng thái (status):
 * - DEDUCTED: Đã trừ kho tự động
 * - PENDING_CONFIRM: Chờ admin xác nhận
 * - CONFIRMED: Admin đã xác nhận trừ kho
 * - SKIPPED: Admin xác nhận khách không sử dụng
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Entity
@Table(name = "material_usage_logs", indexes = {
        @Index(name = "idx_usage_booking", columnList = "booking_id"),
        @Index(name = "idx_usage_status", columnList = "status")
})
@JsonIgnoreProperties({ "hibernateLazyInitializer", "handler" })
public class MaterialUsageLog {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    /**
     * Vật tư được sử dụng
     */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "material_id", nullable = false)
    @JsonIgnoreProperties({ "resourceType", "owner", "createdAt", "updatedAt" })
    private Material material;

    /**
     * Booking liên quan
     */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "booking_id", nullable = false)
    @JsonIgnore
    private Booking booking;

    /**
     * Số lượng đã sử dụng / sẽ trừ
     */
    @Column(name = "quantity_used", nullable = false)
    private int quantityUsed;

    /**
     * Trạng thái: DEDUCTED, PENDING_CONFIRM, CONFIRMED, SKIPPED
     */
    @Column(name = "status", nullable = false, length = 30)
    private String status;

    /**
     * Chế độ trừ kho tại thời điểm tạo log (copy từ Material)
     */
    @Column(name = "deduction_mode", length = 30)
    private String deductionMode;

    /**
     * Người xác nhận (nếu CONFIRM_REQUIRED)
     */
    @Column(name = "confirmed_by", length = 255)
    private String confirmedBy;

    /**
     * Thời gian xác nhận
     */
    @Column(name = "confirmed_at")
    private LocalDateTime confirmedAt;

    /**
     * Chủ sở hữu (mỗi tài khoản có dữ liệu độc lập)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    @JsonIgnore
    private User owner;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    // ===================================================================
    // Lifecycle Callbacks
    // ===================================================================

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }

    // ===================================================================
    // Constructors
    // ===================================================================

    public MaterialUsageLog() {
    }

    public MaterialUsageLog(Material material, Booking booking, int quantityUsed,
            String status, String deductionMode) {
        this.material = material;
        this.booking = booking;
        this.quantityUsed = quantityUsed;
        this.status = status;
        this.deductionMode = deductionMode;
    }

    // ===================================================================
    // JSON Properties
    // ===================================================================

    @JsonProperty("bookingId")
    public String getBookingIdStr() {
        return booking != null ? booking.getId().toString() : null;
    }

    @JsonProperty("materialName")
    public String getMaterialName() {
        return material != null ? material.getName() : null;
    }

    @JsonProperty("materialUnit")
    public String getMaterialUnit() {
        return material != null ? material.getUnit() : null;
    }

    @JsonProperty("customerName")
    public String getCustomerName() {
        return booking != null ? booking.getCustomerName() : null;
    }

    @JsonProperty("resourceName")
    public String getResourceName() {
        return booking != null && booking.getResource() != null ? booking.getResource().getName() : null;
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

    public Material getMaterial() {
        return material;
    }

    public void setMaterial(Material material) {
        this.material = material;
    }

    public Booking getBooking() {
        return booking;
    }

    public void setBooking(Booking booking) {
        this.booking = booking;
    }

    public int getQuantityUsed() {
        return quantityUsed;
    }

    public void setQuantityUsed(int quantityUsed) {
        this.quantityUsed = quantityUsed;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getDeductionMode() {
        return deductionMode;
    }

    public void setDeductionMode(String deductionMode) {
        this.deductionMode = deductionMode;
    }

    public String getConfirmedBy() {
        return confirmedBy;
    }

    public void setConfirmedBy(String confirmedBy) {
        this.confirmedBy = confirmedBy;
    }

    public LocalDateTime getConfirmedAt() {
        return confirmedAt;
    }

    public void setConfirmedAt(LocalDateTime confirmedAt) {
        this.confirmedAt = confirmedAt;
    }

    public User getOwner() {
        return owner;
    }

    public void setOwner(User owner) {
        this.owner = owner;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    @Override
    public String toString() {
        return "MaterialUsageLog{" +
                "id=" + id +
                ", materialName=" + (material != null ? material.getName() : null) +
                ", quantityUsed=" + quantityUsed +
                ", status='" + status + '\'' +
                ", deductionMode='" + deductionMode + '\'' +
                '}';
    }
    public String getTenantId() { return tenantId; }

    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
}

