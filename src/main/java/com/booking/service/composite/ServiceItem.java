package com.booking.service.composite;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;

/**
 * Leaf - Dịch vụ lẻ trong Composite Pattern
 *
 * Đại diện cho một item đơn lẻ trong gói combo:
 * - Một tài nguyên cụ thể (VD: "Sân bóng số 1", "Phòng Deluxe 101")
 * - Một dịch vụ bổ sung (VD: "Nước uống", "Trọng tài")
 *
 * Leaf không chứa children, trả về giá trực tiếp.
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
public class ServiceItem implements ServiceComponent {

    private final String name;
    private final String description;
    private final BigDecimal price;
    private final String itemType; // RESOURCE hoặc SERVICE
    private final String itemId;   // ID tài nguyên (nếu là RESOURCE)

    /**
     * Constructor đầy đủ
     *
     * @param name        Tên dịch vụ
     * @param description Mô tả
     * @param price       Giá
     * @param itemType    Loại (RESOURCE/SERVICE)
     * @param itemId      ID tài nguyên (nullable)
     */
    public ServiceItem(String name, String description, BigDecimal price,
                       String itemType, String itemId) {
        if (name == null || name.trim().isEmpty()) {
            throw new IllegalArgumentException("Tên dịch vụ không được null hoặc rỗng");
        }
        if (price == null || price.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Giá dịch vụ không được null hoặc âm");
        }
        this.name = name;
        this.description = description != null ? description : "";
        this.price = price;
        this.itemType = itemType != null ? itemType : "SERVICE";
        this.itemId = itemId;
    }

    /**
     * Constructor đơn giản cho dịch vụ bổ sung
     */
    public ServiceItem(String name, BigDecimal price) {
        this(name, "", price, "SERVICE", null);
    }

    /**
     * Leaf trả về giá trực tiếp (không tính đệ quy)
     */
    @Override
    public BigDecimal calculatePrice() {
        return price;
    }

    @Override
    public String getName() {
        return name;
    }

    @Override
    public String getDescription() {
        return description;
    }

    /**
     * Leaf không phải Composite
     */
    @Override
    public boolean isComposite() {
        return false;
    }

    /**
     * Chuyển sang Map để lưu JSONB
     */
    @Override
    public Map<String, Object> toMap() {
        Map<String, Object> map = new HashMap<>();
        map.put("itemType", itemType);
        map.put("name", name);
        map.put("price", price.doubleValue());
        if (itemId != null) {
            map.put("itemId", itemId);
        }
        if (!description.isEmpty()) {
            map.put("description", description);
        }
        return map;
    }

    /**
     * Hiển thị Leaf trong cấu trúc cây
     * Ví dụ: "  ├── 🏟 Sân bóng số 1 (150,000 VNĐ)"
     */
    @Override
    public String printTree(String indent) {
        String icon = "RESOURCE".equals(itemType) ? "🏟" : "🔧";
        return indent + "├── " + icon + " " + name + " (" + price.toPlainString() + " VNĐ)\n";
    }

    // Getters
    public String getItemType() {
        return itemType;
    }

    public String getItemId() {
        return itemId;
    }

    public BigDecimal getPrice() {
        return price;
    }

    @Override
    public String toString() {
        return "ServiceItem{" +
                "name='" + name + '\'' +
                ", price=" + price +
                ", type='" + itemType + '\'' +
                '}';
    }
}
