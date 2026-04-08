package com.booking.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;

import java.time.LocalDateTime;
import java.util.UUID;

/**
 * Loại / danh mục vật tư (MaterialCategory).
 * VD: Đồ uống, Dụng cụ thể thao, Vật tư y tế, Văn phòng phẩm...
 */
@Entity
@Table(name = "material_categories", indexes = {
        @Index(name = "idx_mat_cat_owner", columnList = "owner_id")
})
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class MaterialCategory {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    /** Tên danh mục */
    @Column(name = "name", nullable = false, length = 100)
    private String name;

    /** Mô tả */
    @Column(name = "description", columnDefinition = "TEXT")
    private String description;

    /** Màu badge hiển thị trên UI (hex) */
    @Column(name = "color", length = 20)
    private String color = "#1677ff";

    /** Icon (emoji hoặc icon key) hiển thị */
    @Column(name = "icon", length = 10)
    private String icon = "";

    /** Thứ tự hiển thị */
    @Column(name = "sort_order")
    private int sortOrder = 0;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    @JsonIgnore
    private User owner;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() { createdAt = LocalDateTime.now(); updatedAt = LocalDateTime.now(); }
    @PreUpdate
    protected void onUpdate() { updatedAt = LocalDateTime.now(); }

    public MaterialCategory() {}

    // ===================================================================
    // Getters / Setters
    // ===================================================================

    public UUID getId() { return id; }
    public String getTenantId() { return tenantId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getColor() { return color; }
    public void setColor(String color) { this.color = color; }
    public String getIcon() { return icon; }
    public void setIcon(String icon) { this.icon = icon; }
    public int getSortOrder() { return sortOrder; }
    public void setSortOrder(int sortOrder) { this.sortOrder = sortOrder; }
    public User getOwner() { return owner; }
    public void setOwner(User owner) { this.owner = owner; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}
