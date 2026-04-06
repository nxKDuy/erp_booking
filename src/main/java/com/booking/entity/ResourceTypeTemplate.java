package com.booking.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Template loai tai nguyen co the tai su dung.
 * - isGlobal=true : template he thong, moi nguoi dung deu thay va dung duoc
 * - isGlobal=false: template ca nhan, chi owner moi thay
 *
 * Khong dung @TenantId vi template la du lieu chia se lien tenant.
 */
@Entity
@Table(name = "resource_type_templates")
public class ResourceTypeTemplate {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    /** Ten hien thi cua template */
    @Column(name = "name", nullable = false, length = 120)
    private String name;

    /** Mo ta ngan */
    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    /** Module ERP ma template nay thuoc ve */
    @Column(name = "module_code", length = 80)
    private String moduleCode;

    /** Nhom linh vuc */
    @Column(name = "domain_group", length = 80)
    private String domainGroup;

    /** Icon (Ant Design icon name) */
    @Column(name = "icon", length = 80)
    private String icon;

    /** Mau hien thi */
    @Column(name = "color", length = 20)
    private String color;

    /** Chien luoc dinh gia mac dinh */
    @Column(name = "default_pricing_strategy", length = 50)
    private String defaultPricingStrategy = "HOURLY";

    /**
     * Dinh nghia cac truong dong cho template.
     * Khi "Dung template", attributeSchema nay se duoc copy sang ResourceType moi.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "attribute_schema", columnDefinition = "jsonb")
    private List<Map<String, Object>> attributeSchema;

    /**
     * true  = template he thong, ai cung thay
     * false = template ca nhan, chi owner thay
     */
    @Column(name = "is_global", nullable = false)
    private boolean isGlobal = false;

    /**
     * Nguoi tao template (null neu la global system template).
     * Khong dung lazy de tranh van de session khi serialize JSON.
     */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "owner_id")
    @com.fasterxml.jackson.annotation.JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "roles"})
    private User owner;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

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
    public ResourceTypeTemplate() {}

    public ResourceTypeTemplate(String name, String moduleCode, String domainGroup) {
        this.name = name;
        this.moduleCode = moduleCode;
        this.domainGroup = domainGroup;
        this.isGlobal = true;
    }

    // Getters & Setters
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getModuleCode() { return moduleCode; }
    public void setModuleCode(String moduleCode) { this.moduleCode = moduleCode; }

    public String getDomainGroup() { return domainGroup; }
    public void setDomainGroup(String domainGroup) { this.domainGroup = domainGroup; }

    public String getIcon() { return icon; }
    public void setIcon(String icon) { this.icon = icon; }

    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }

    public String getDefaultPricingStrategy() { return defaultPricingStrategy; }
    public void setDefaultPricingStrategy(String s) { this.defaultPricingStrategy = s; }

    public List<Map<String, Object>> getAttributeSchema() { return attributeSchema; }
    public void setAttributeSchema(List<Map<String, Object>> attributeSchema) { this.attributeSchema = attributeSchema; }

    public boolean isGlobal() { return isGlobal; }
    public void setGlobal(boolean global) { isGlobal = global; }

    public User getOwner() { return owner; }
    public void setOwner(User owner) { this.owner = owner; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}