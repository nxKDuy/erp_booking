package com.booking.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * DTO để nhận dữ liệu từ Frontend khi tạo Booking
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
public class BookingRequest {

    private String resourceId;
    private LocalDateTime startTime;
    private LocalDateTime endTime;
    private String customerName;
    private String customerEmail;
    private String customerPhone;
    private String notes;
    private String pricingStrategy; // HOURLY, DAILY
    private List<String> decorators; // ["VAT", "ServiceFee", "PeakHour"]
    private String comboId;
    private Map<String, Object> moduleContext;
    /** Số tiền cọc thỏa thuận khi đặt lịch (tùy chọn) */
    private BigDecimal depositAmount;

    // Getters and Setters
    public String getResourceId() {
        return resourceId;
    }

    public void setResourceId(String resourceId) {
        this.resourceId = resourceId;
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

    public String getPricingStrategy() {
        return pricingStrategy;
    }

    public void setPricingStrategy(String pricingStrategy) {
        this.pricingStrategy = pricingStrategy;
    }

    public List<String> getDecorators() {
        return decorators;
    }

    public void setDecorators(List<String> decorators) {
        this.decorators = decorators;
    }

    public String getComboId() {
        return comboId;
    }

    public void setComboId(String comboId) {
        this.comboId = comboId;
    }

    public Map<String, Object> getModuleContext() {
        return moduleContext;
    }

    public void setModuleContext(Map<String, Object> moduleContext) {
        this.moduleContext = moduleContext;
    }

    public BigDecimal getDepositAmount() {
        return depositAmount;
    }

    public void setDepositAmount(BigDecimal depositAmount) {
        this.depositAmount = depositAmount;
    }
}
