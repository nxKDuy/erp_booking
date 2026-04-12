package com.booking.dto;

import java.math.BigDecimal;

/**
 * DTO để thêm vật tư/dịch vụ ngoài vào hóa đơn đang diễn ra.
 * itemType: EXTRA | SURCHARGE | DISCOUNT
 */
public class AddExtraItemRequest {

    private String itemType = "EXTRA";
    private String materialId;
    private String name;
    private BigDecimal quantity = BigDecimal.ONE;
    private String unit = "cái";
    private BigDecimal unitPrice = BigDecimal.ZERO;
    private String notes;

    public String getItemType() {
        return itemType;
    }

    public void setItemType(String itemType) {
        this.itemType = itemType;
    }

    public String getMaterialId() {
        return materialId;
    }

    public void setMaterialId(String materialId) {
        this.materialId = materialId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public BigDecimal getQuantity() {
        return quantity;
    }

    public void setQuantity(BigDecimal quantity) {
        this.quantity = quantity;
    }

    public String getUnit() {
        return unit;
    }

    public void setUnit(String unit) {
        this.unit = unit;
    }

    public BigDecimal getUnitPrice() {
        return unitPrice;
    }

    public void setUnitPrice(BigDecimal unitPrice) {
        this.unitPrice = unitPrice;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }
}
