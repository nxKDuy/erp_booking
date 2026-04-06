package com.booking.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Entity đại diện cho Loại tài nguyên (Metadata-driven)
 * Cho phép Admin định nghĩa loại tài nguyên mới mà không cần sửa code
 */
@Entity
@Table(name = "resource_types")
public class ResourceType {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    /**
     * Mã loại tài nguyên (unique key)
     * VD: FOOTBALL_FIELD, HOTEL_ROOM, CAR_RENTAL
     */
    @Column(name = "code", nullable = false, length = 50)
    private String code;

    /**
     * Tên hiển thị
     * VD: "Sân bóng đá", "Phòng khách sạn", "Thuê xe"
     */
    @Column(name = "name", nullable = false, length = 100)
    private String name;

    /**
     * Nhóm lĩnh vực nghiệp vụ
     * VD: ENTERTAINMENT, HEALTHCARE, EDUCATION, TRAVEL
     */
    @Column(name = "domain_group", length = 80)
    private String domainGroup;

    /**
     * Mã module ERP theo ngành
     * VD: CINEMA_MODULE, CLINIC_MODULE, HOTEL_MODULE
     */
    @Column(name = "module_code", length = 80)
    private String moduleCode;

    /**
     * Mô tả loại tài nguyên
     */
    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    /**
     * Icon class (Ant Design icon name)
     */
    @Column(name = "icon", length = 50)
    private String icon;

    /**
     * Màu hiển thị (hex color)
     */
    @Column(name = "color", length = 20)
    private String color;

    /**
     * Schema định nghĩa các thuộc tính động cho loại tài nguyên này
     * JSONB chứa array các field definition
     * 
     * Ví dụ:
     * [
     * {"key": "grassType", "label": "Loại cỏ", "inputType": "SELECT", "options":
     * ["Cỏ thật", "Cỏ nhân tạo"]},
     * {"key": "hasLighting", "label": "Có đèn", "inputType": "BOOLEAN"},
     * {"key": "capacity", "label": "Sức chứa", "inputType": "NUMBER"}
     * ]
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "attribute_schema", columnDefinition = "jsonb")
    private List<Map<String, Object>> attributeSchema;

    /**
     * Preset đơn vị tính cho CUSTOM_UNIT
     * Ví dụ: [{"minutes":30,"label":"ca 30 phút"}, {"minutes":60,"label":"ca 60 phút"}]
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "custom_unit_presets", columnDefinition = "jsonb")
    private List<Map<String, Object>> customUnitPresets;

    /**
     * Chiến lược định giá mặc định cho loại này
     * VD: HOURLY, DAILY
     */
    @Column(name = "default_pricing_strategy", length = 50)
    private String defaultPricingStrategy = "HOURLY";

    /**
     * Trạng thái (ACTIVE, INACTIVE)
     */
    @Column(name = "status", length = 20)
    private String status = "ACTIVE";

    /**
     * Chủ sở hữu loại tài nguyên (mỗi tài khoản có dữ liệu độc lập)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    @com.fasterxml.jackson.annotation.JsonIgnore
    private User owner;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // Lifecycle Callbacks
    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    // Constructors
    public ResourceType() {
    }

    public ResourceType(String code, String name) {
        this.code = code;
        this.name = name;
    }

    // Getters and Setters
    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public User getOwner() {
        return owner;
    }

    public void setOwner(User owner) {
        this.owner = owner;
    }

    public String getCode() {
        return code;
    }

    public void setCode(String code) {
        this.code = code;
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

    public String getDomainGroup() {
        return domainGroup;
    }

    public void setDomainGroup(String domainGroup) {
        this.domainGroup = domainGroup;
    }

    public String getModuleCode() {
        return moduleCode;
    }

    public void setModuleCode(String moduleCode) {
        this.moduleCode = moduleCode;
    }

    public String getIcon() {
        return icon;
    }

    public void setIcon(String icon) {
        this.icon = icon;
    }

    public String getColor() {
        return color;
    }

    public void setColor(String color) {
        this.color = color;
    }

    public List<Map<String, Object>> getAttributeSchema() {
        return attributeSchema;
    }

    public void setAttributeSchema(List<Map<String, Object>> attributeSchema) {
        this.attributeSchema = attributeSchema;
    }

    public List<Map<String, Object>> getCustomUnitPresets() {
        return customUnitPresets;
    }

    public void setCustomUnitPresets(List<Map<String, Object>> customUnitPresets) {
        this.customUnitPresets = customUnitPresets;
    }

    public String getDefaultPricingStrategy() {
        return defaultPricingStrategy;
    }

    public void setDefaultPricingStrategy(String defaultPricingStrategy) {
        this.defaultPricingStrategy = defaultPricingStrategy;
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
    public String getTenantId() { return tenantId; }

    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
}

