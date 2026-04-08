package com.booking.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Entity đại diện cho Vật tư tiêu hao gắn với loại tài nguyên (ResourceType).
 *
 * Mỗi loại tài nguyên (VD: Phòng khách sạn) có thể có nhiều vật tư đi kèm
 * (VD: Nước suối, Khăn tắm, Nước ngọt minibar).
 *
 * Hỗ trợ 2 chế độ trừ kho:
 * - AUTO_DEDUCT: Tự động trừ khi booking hoàn thành
 * - CONFIRM_REQUIRED: Cần admin xác nhận trước khi trừ
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Entity
@Table(name = "materials")
@JsonIgnoreProperties({ "hibernateLazyInitializer", "handler" })
public class Material {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    /**
     * Tên vật tư (VD: "Nước suối Aquafina", "Khăn tắm lớn")
     */
    @Column(name = "name", nullable = false, length = 255)
    private String name;

    /**
     * Đơn vị tính (VD: "chai", "cái", "bộ", "gói")
     */
    @Column(name = "unit", nullable = false, length = 50)
    private String unit;

    /**
     * Số lượng vật tư sử dụng cho mỗi booking
     * VD: Mỗi lần thuê phòng dùng 2 chai nước
     */
    @Column(name = "quantity_per_booking", nullable = false)
    private int quantityPerBooking = 1;

    /**
     * Số lượng tồn kho hiện tại
     */
    @Column(name = "stock_quantity", nullable = false)
    private int stockQuantity = 0;

    /**
     * Đơn giá vật tư (để tính chi phí vật tư tiêu hao)
     */
    @Column(name = "unit_price", precision = 19, scale = 2)
    private BigDecimal unitPrice = BigDecimal.ZERO;

    /**
     * Ảnh đại diện vật tư
     */
    @Column(name = "image_url", length = 512)
    private String imageUrl;

    /**
     * Chế độ trừ kho khi booking hoàn thành:
     * - AUTO_DEDUCT: Tự động trừ ngay (VD: khăn tắm - chắc chắn phải thay)
     * - CONFIRM_REQUIRED: Cần xác nhận (VD: nước minibar - khách có thể dùng hoặc
     * không)
     */
    @Column(name = "deduction_mode", nullable = false, length = 30)
    private String deductionMode = "AUTO_DEDUCT";

    /**
     * Danh mục vật tư (MaterialCategory) – tùy chọn, dùng để phân nhóm khi chọn vật tư ngoài
     */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "material_category_id")
    @JsonIgnoreProperties({"owner", "createdAt", "updatedAt"})
    private MaterialCategory materialCategory;

    /**
     * Loại tài nguyên mà vật tư này thuộc về (tùy chọn).
     * - Nếu được gán: vật tư tự động áp dụng cho booking của loại tài nguyên đó.
     * - Nếu null: vật tư "độc lập" — có thể bán ngoài hoặc thêm thủ công vào hóa đơn.
     */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "resource_type_id", nullable = true)
    @JsonIgnoreProperties({ "attributeSchema", "owner", "createdAt", "updatedAt" })
    private ResourceType resourceType;

    /**
     * Chủ sở hữu (mỗi tài khoản có dữ liệu độc lập)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    @JsonIgnore
    private User owner;

    /**
     * Trạng thái: ACTIVE, INACTIVE
     */
    @Column(name = "status", length = 20)
    private String status = "ACTIVE";

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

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

    public Material() {
    }

    public Material(String name, String unit, int quantityPerBooking, String deductionMode) {
        this.name = name;
        this.unit = unit;
        this.quantityPerBooking = quantityPerBooking;
        this.deductionMode = deductionMode;
    }

    // ===================================================================
    // JSON Properties
    // ===================================================================

    @JsonProperty("resourceTypeId")
    public String getResourceTypeId() {
        return resourceType != null ? resourceType.getId().toString() : null;
    }

    @JsonProperty("resourceTypeName")
    public String getResourceTypeName() {
        return resourceType != null ? resourceType.getName() : null;
    }

    @JsonProperty("materialCategoryId")
    public String getMaterialCategoryId() {
        return materialCategory != null ? materialCategory.getId().toString() : null;
    }

    @JsonProperty("materialCategoryName")
    public String getMaterialCategoryName() {
        return materialCategory != null ? materialCategory.getName() : null;
    }

    public MaterialCategory getMaterialCategory() { return materialCategory; }
    public void setMaterialCategory(MaterialCategory materialCategory) { this.materialCategory = materialCategory; }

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

    public String getUnit() {
        return unit;
    }

    public void setUnit(String unit) {
        this.unit = unit;
    }

    public int getQuantityPerBooking() {
        return quantityPerBooking;
    }

    public void setQuantityPerBooking(int quantityPerBooking) {
        this.quantityPerBooking = quantityPerBooking;
    }

    public int getStockQuantity() {
        return stockQuantity;
    }

    public void setStockQuantity(int stockQuantity) {
        this.stockQuantity = stockQuantity;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public String getDeductionMode() {
        return deductionMode;
    }

    public void setDeductionMode(String deductionMode) {
        this.deductionMode = deductionMode;
    }

    public ResourceType getResourceType() {
        return resourceType;
    }

    public void setResourceType(ResourceType resourceType) {
        this.resourceType = resourceType;
    }

    public User getOwner() {
        return owner;
    }

    public void setOwner(User owner) {
        this.owner = owner;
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

    // ===================================================================
    // Utility Methods
    // ===================================================================

    /**
     * Kiểm tra tồn kho có đủ để trừ cho một booking không
     */
    public boolean hasEnoughStock() {
        return stockQuantity >= quantityPerBooking;
    }

    /**
     * Trừ tồn kho cho một booking
     */
    public void deductStock() {
        if (!hasEnoughStock()) {
            throw new IllegalStateException(
                    String.format("Vật tư '%s' không đủ tồn kho (cần %d %s, có %d %s)",
                            name, quantityPerBooking, unit, stockQuantity, unit));
        }
        this.stockQuantity -= quantityPerBooking;
    }

    /**
     * Hoàn trả tồn kho (khi hủy xác nhận)
     */
    public void restoreStock(int quantity) {
        this.stockQuantity += quantity;
    }

    @Override
    public String toString() {
        return "Material{" +
                "id=" + id +
                ", name='" + name + '\'' +
                ", unit='" + unit + '\'' +
                ", quantityPerBooking=" + quantityPerBooking +
                ", stockQuantity=" + stockQuantity +
                ", deductionMode='" + deductionMode + '\'' +
                '}';
    }
    public String getTenantId() { return tenantId; }

    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
}

