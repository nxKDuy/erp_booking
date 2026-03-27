package com.booking.dto;

import java.math.BigDecimal;
import java.util.Map;

/**
 * DTO (Data Transfer Object) để nhận dữ liệu từ Frontend khi tạo/cập nhật
 * Resource
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
public class ResourceRequest {

    private String name;
    private String type;
    private BigDecimal basePrice;
    private String description;
    private Map<String, Object> dynamicAttributes;
    private String status;
    private String pricingStrategy;
    private String imageUrl;

    // Constructors
    public ResourceRequest() {
    }

    public ResourceRequest(String name, String type, BigDecimal basePrice) {
        this.name = name;
        this.type = type;
        this.basePrice = basePrice;
    }

    // Getters and Setters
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

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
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

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }
}
