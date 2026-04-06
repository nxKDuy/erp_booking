package com.booking.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Entity Combo - Gói dịch vụ (Composite Pattern)
 * Một Combo có thể chứa nhiều Resource hoặc Combo con
 */
@Entity
@Table(name = "combos")
public class Combo {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    @Column(name = "name", nullable = false, length = 255)
    private String name;

    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    /**
     * Danh sách items trong combo (JSONB)
     * Mỗi item có: itemType (RESOURCE/COMBO), itemId, name, price
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "items", columnDefinition = "jsonb")
    private List<Map<String, Object>> items = new ArrayList<>();

    /**
     * Tổng giá gốc (trước giảm giá)
     */
    @Column(name = "total_price", precision = 19, scale = 2)
    private BigDecimal totalPrice;

    /**
     * Phần trăm giảm giá
     */
    @Column(name = "discount_percent")
    private Integer discountPercent = 0;

    /**
     * Giá cuối cùng (sau giảm giá)
     */
    @Column(name = "final_price", precision = 19, scale = 2)
    private BigDecimal finalPrice;

    /**
     * Giá trị booking tối thiểu để combo được đề xuất/áp dụng
     */
    @Column(name = "min_booking_amount", precision = 19, scale = 2)
    private BigDecimal minBookingAmount = BigDecimal.ZERO;

    /**
     * Giới hạn số tiền giảm tối đa khi áp combo vào booking
     * Nếu null => không giới hạn
     */
    @Column(name = "max_discount_amount", precision = 19, scale = 2)
    private BigDecimal maxDiscountAmount;

    /**
     * Danh sách loại tài nguyên áp dụng (JSONB): ["CAR_RENTAL", "HOTEL_ROOM",
     * "SPA_SERVICE"...]
     * Nếu null hoặc rỗng = áp dụng cho tất cả
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "applicable_resource_types", columnDefinition = "jsonb")
    private List<String> applicableResourceTypes = new ArrayList<>();

    /**
     * Trạng thái: ACTIVE, INACTIVE
     */
    @Column(name = "status", length = 20)
    private String status = "ACTIVE";

    /**
     * Chủ sở hữu combo (mỗi tài khoản có dữ liệu độc lập)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    @com.fasterxml.jackson.annotation.JsonIgnore
    private User owner;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
        calculateFinalPrice();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
        calculateFinalPrice();
    }

    private void calculateFinalPrice() {
        if (totalPrice != null && discountPercent != null) {
            BigDecimal discount = totalPrice.multiply(BigDecimal.valueOf(discountPercent))
                    .divide(BigDecimal.valueOf(100));
            finalPrice = totalPrice.subtract(discount);
        }
    }

    // Constructors
    public Combo() {
    }

    public Combo(String name, String description) {
        this.name = name;
        this.description = description;
    }

    // Getters and Setters
    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public List<Map<String, Object>> getItems() {
        return items;
    }

    public void setItems(List<Map<String, Object>> items) {
        this.items = items;
    }

    public BigDecimal getTotalPrice() {
        return totalPrice;
    }

    public void setTotalPrice(BigDecimal totalPrice) {
        this.totalPrice = totalPrice;
    }

    public Integer getDiscountPercent() {
        return discountPercent;
    }

    public void setDiscountPercent(Integer discountPercent) {
        this.discountPercent = discountPercent;
    }

    public BigDecimal getFinalPrice() {
        return finalPrice;
    }

    public void setFinalPrice(BigDecimal finalPrice) {
        this.finalPrice = finalPrice;
    }

    public BigDecimal getMinBookingAmount() {
        return minBookingAmount;
    }

    public void setMinBookingAmount(BigDecimal minBookingAmount) {
        this.minBookingAmount = minBookingAmount;
    }

    public BigDecimal getMaxDiscountAmount() {
        return maxDiscountAmount;
    }

    public void setMaxDiscountAmount(BigDecimal maxDiscountAmount) {
        this.maxDiscountAmount = maxDiscountAmount;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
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

    public List<String> getApplicableResourceTypes() {
        return applicableResourceTypes;
    }

    public void setApplicableResourceTypes(List<String> applicableResourceTypes) {
        this.applicableResourceTypes = applicableResourceTypes;
    }

    public User getOwner() {
        return owner;
    }

    public void setOwner(User owner) {
        this.owner = owner;
    }
    public String getTenantId() { return tenantId; }

    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
}

