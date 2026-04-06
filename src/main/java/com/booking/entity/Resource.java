package com.booking.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.fasterxml.jackson.annotation.JsonIgnore;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Entity đại diện cho Tài nguyên có thể đặt lịch (Sân bóng, Phòng khách sạn,
 * ...)
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Entity
@Table(name = "resources")
@JsonIgnoreProperties({ "hibernateLazyInitializer", "handler" })
public class Resource {

    /**
     * ID tài nguyên - Sử dụng UUID để đảm bảo tính duy nhất toàn cục
     */
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    /**
     * Tên tài nguyên (VD: "Sân bóng A1", "Phòng Deluxe 201")
     */
    @Column(name = "name", nullable = false, length = 255)
    private String name;

    /**
     * Loại tài nguyên (VD: "FOOTBALL_FIELD", "HOTEL_ROOM", "MEETING_ROOM")
     */
    @Column(name = "type", nullable = false, length = 100)
    private String type;

    /**
     * Giá cơ bản (giá gốc trước khi áp dụng các chiến lược tính giá)
     */
    @Column(name = "base_price", nullable = false, precision = 19, scale = 2)
    private BigDecimal basePrice;

    /**
     * Thuộc tính động - Lưu trữ các thông tin đặc thù của từng loại tài nguyên
     * Sử dụng kiểu JSONB của PostgreSQL để linh hoạt trong việc mở rộng
     * 
     * VD: {"capacity": 11, "has_light": true, "area_sqm": 500}
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "dynamic_attributes", columnDefinition = "jsonb")
    private Map<String, Object> dynamicAttributes = new HashMap<>();

    /**
     * Trạng thái tài nguyên (ACTIVE, INACTIVE, MAINTENANCE)
     */
    @Column(name = "status", length = 50)
    private String status = "AVAILABLE";

    /**
     * Chiến lược tính giá (HOURLY, DAILY)
     */
    @Column(name = "pricing_strategy", length = 50)
    private String pricingStrategy = "HOURLY";

    /**
     * Mô tả chi tiết về tài nguyên
     */
    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    /**
     * Đường dẫn ảnh đại diện tài nguyên
     */
    @Column(name = "image_url", length = 500)
    private String imageUrl;

    /**
     * Chủ sở hữu tài nguyên (mỗi tài khoản có dữ liệu độc lập)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    @JsonIgnore
    private User owner;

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

    // ===================================================================
    // Constructors
    // ===================================================================

    public Resource() {
    }

    public Resource(String name, String type, BigDecimal basePrice) {
        this.name = name;
        this.type = type;
        this.basePrice = basePrice;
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

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public BigDecimal getBasePrice() {
        return basePrice;
    }

    public void setBasePrice(BigDecimal basePrice) {
        this.basePrice = basePrice;
    }

    public Map<String, Object> getDynamicAttributes() {
        return dynamicAttributes;
    }

    public void setDynamicAttributes(Map<String, Object> dynamicAttributes) {
        this.dynamicAttributes = dynamicAttributes;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getPricingStrategy() {
        return pricingStrategy;
    }

    public void setPricingStrategy(String pricingStrategy) {
        this.pricingStrategy = pricingStrategy;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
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

    public User getOwner() {
        return owner;
    }

    public void setOwner(User owner) {
        this.owner = owner;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    // ===================================================================
    // Utility Methods
    // ===================================================================

    /**
     * Thêm một thuộc tính động vào tài nguyên
     * 
     * @param key   Tên thuộc tính
     * @param value Giá trị thuộc tính
     */
    public void addDynamicAttribute(String key, Object value) {
        if (this.dynamicAttributes == null) {
            this.dynamicAttributes = new HashMap<>();
        }
        this.dynamicAttributes.put(key, value);
    }

    /**
     * Lấy giá trị thuộc tính động
     * 
     * @param key Tên thuộc tính
     * @return Giá trị thuộc tính hoặc null nếu không tồn tại
     */
    public Object getDynamicAttribute(String key) {
        if (this.dynamicAttributes == null) {
            return null;
        }
        return this.dynamicAttributes.get(key);
    }

    @Override
    public String toString() {
        return "Resource{" +
                "id=" + id +
                ", name='" + name + '\'' +
                ", type='" + type + '\'' +
                ", basePrice=" + basePrice +
                ", pricingStrategy='" + pricingStrategy + '\'' +
                ", status='" + status + '\'' +
                '}';
    }
    public String getTenantId() { return tenantId; }

    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
}

