package com.booking.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.TenantId;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

/**
 * Entity SystemLog để lưu nhật ký hệ thống (Observer Pattern)
 */
@Entity
@Table(name = "system_logs")
public class SystemLog {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", updatable = false, nullable = false)
    private UUID id;

    @TenantId
    @Column(name = "tenant_id")
    private String tenantId;

    /**
     * Loại log: EMAIL, INVENTORY, ANALYTICS, SYSTEM
     */
    @Column(name = "type", nullable = false, length = 50)
    private String type;

    /**
     * Tên observer xử lý
     */
    @Column(name = "observer", length = 100)
    private String observer;

    /**
     * Sự kiện trigger: BookingCreated, BookingConfirmed, BookingCancelled
     */
    @Column(name = "event", length = 100)
    private String event;

    /**
     * ID của booking liên quan (nếu có)
     */
    @Column(name = "booking_id")
    private UUID bookingId;

    /**
     * Nội dung log
     */
    @Column(name = "message", columnDefinition = "TEXT")
    private String message;

    /**
     * Trạng thái: SUCCESS, FAILED, PENDING
     */
    @Column(name = "status", length = 20)
    private String status;

    /**
     * Chi tiết bổ sung (JSONB)
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "details", columnDefinition = "jsonb")
    private Map<String, Object> details;

    /**
     * Chủ sở hữu log (mỗi tài khoản có dữ liệu độc lập)
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "owner_id")
    @com.fasterxml.jackson.annotation.JsonIgnore
    private User owner;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
    }

    // Constructors
    public SystemLog() {
    }

    public SystemLog(String type, String observer, String event, String message, String status) {
        this.type = type;
        this.observer = observer;
        this.event = event;
        this.message = message;
        this.status = status;
    }

    // Getters and Setters
    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public String getObserver() {
        return observer;
    }

    public void setObserver(String observer) {
        this.observer = observer;
    }

    public String getEvent() {
        return event;
    }

    public void setEvent(String event) {
        this.event = event;
    }

    public UUID getBookingId() {
        return bookingId;
    }

    public void setBookingId(UUID bookingId) {
        this.bookingId = bookingId;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Map<String, Object> getDetails() {
        return details;
    }

    public void setDetails(Map<String, Object> details) {
        this.details = details;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getTimestamp() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public User getOwner() {
        return owner;
    }

    public void setOwner(User owner) {
        this.owner = owner;
    }

    public String getActorUsername() {
        if (details != null && details.get("actorUsername") != null) {
            return String.valueOf(details.get("actorUsername"));
        }
        return "SYSTEM";
    }

    public String getActorRole() {
        if (details != null && details.get("actorRole") != null) {
            return String.valueOf(details.get("actorRole"));
        }
        return "SYSTEM";
    }
    public String getTenantId() { return tenantId; }

    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
}

