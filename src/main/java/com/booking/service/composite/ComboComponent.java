package com.booking.service.composite;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Composite - Gói dịch vụ (Combo) trong Composite Pattern
 *
 * Đại diện cho một gói chứa nhiều ServiceComponent (cả Leaf lẫn Composite con).
 * Có khả năng tính giá đệ quy và áp dụng phần trăm giảm giá.
 *
 * Ví dụ cấu trúc:
 *
 *   ComboComponent("Gói Honeymoon", discount=20%)
 *   ├── ServiceItem("Phòng Deluxe", 2,000,000đ)      ← Leaf
 *   ├── ComboComponent("Gói Spa VIP", discount=10%)   ← Composite con
 *   │   ├── ServiceItem("Massage body", 400,000đ)
 *   │   ├── ServiceItem("Xông hơi", 150,000đ)
 *   │   └── ServiceItem("Đắp mặt nạ", 100,000đ)
 *   └── ServiceItem("Bữa tối lãng mạn", 500,000đ)    ← Leaf
 *
 * Tổng gốc = 2,000,000 + (400,000+150,000+100,000)*0.9 + 500,000 = 3,085,000đ
 * Sau discount 20% = 2,468,000đ
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
public class ComboComponent implements ServiceComponent {

    private final String name;
    private final String description;
    private final List<ServiceComponent> children; // Danh sách children (Leaf + Composite)
    private int discountPercent; // Phần trăm giảm giá combo

    /**
     * Constructor
     *
     * @param name            Tên combo
     * @param description     Mô tả
     * @param discountPercent Phần trăm giảm giá (0-100)
     */
    public ComboComponent(String name, String description, int discountPercent) {
        if (name == null || name.trim().isEmpty()) {
            throw new IllegalArgumentException("Tên combo không được null hoặc rỗng");
        }
        if (discountPercent < 0 || discountPercent > 100) {
            throw new IllegalArgumentException("Phần trăm giảm giá phải từ 0 đến 100");
        }
        this.name = name;
        this.description = description != null ? description : "";
        this.children = new ArrayList<>();
        this.discountPercent = discountPercent;
    }

    /**
     * Constructor không giảm giá
     */
    public ComboComponent(String name, String description) {
        this(name, description, 0);
    }

    // ===================================================================
    // Composite Methods - Quản lý children
    // ===================================================================

    /**
     * Thêm component con (Leaf hoặc Composite)
     *
     * @param component Component cần thêm
     */
    public void add(ServiceComponent component) {
        if (component == null) {
            throw new IllegalArgumentException("Component không được null");
        }
        if (component == this) {
            throw new IllegalArgumentException("Không thể thêm chính mình làm child (tránh vòng lặp vô hạn)");
        }
        children.add(component);
    }

    /**
     * Xóa component con
     *
     * @param component Component cần xóa
     */
    public void remove(ServiceComponent component) {
        children.remove(component);
    }

    /**
     * Lấy danh sách children
     */
    public List<ServiceComponent> getChildren() {
        return new ArrayList<>(children); // Trả về bản sao để bảo vệ
    }

    // ===================================================================
    // ServiceComponent Interface Implementation
    // ===================================================================

    /**
     * Tính giá đệ quy: Tổng giá tất cả children, sau đó áp dụng discount
     *
     * Công thức: finalPrice = sum(child.calculatePrice()) × (1 - discountPercent/100)
     */
    @Override
    public BigDecimal calculatePrice() {
        // Bước 1: Tính tổng giá gốc từ tất cả children (đệ quy)
        BigDecimal totalPrice = BigDecimal.ZERO;
        for (ServiceComponent child : children) {
            totalPrice = totalPrice.add(child.calculatePrice());
        }

        // Bước 2: Áp dụng giảm giá combo
        if (discountPercent > 0) {
            BigDecimal discountRate = BigDecimal.valueOf(discountPercent)
                    .divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
            BigDecimal discountAmount = totalPrice.multiply(discountRate);
            totalPrice = totalPrice.subtract(discountAmount);
        }

        return totalPrice.setScale(2, RoundingMode.HALF_UP);
    }

    /**
     * Tính tổng giá gốc TRƯỚC khi giảm giá (dùng để hiển thị)
     */
    public BigDecimal calculateOriginalPrice() {
        BigDecimal totalPrice = BigDecimal.ZERO;
        for (ServiceComponent child : children) {
            totalPrice = totalPrice.add(child.calculatePrice());
        }
        return totalPrice.setScale(2, RoundingMode.HALF_UP);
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
     * Đây là Composite
     */
    @Override
    public boolean isComposite() {
        return true;
    }

    /**
     * Chuyển sang Map để lưu JSONB (bao gồm cả children)
     */
    @Override
    public Map<String, Object> toMap() {
        Map<String, Object> map = new HashMap<>();
        map.put("itemType", "COMBO");
        map.put("name", name);
        map.put("price", calculatePrice().doubleValue());
        map.put("originalPrice", calculateOriginalPrice().doubleValue());
        map.put("discountPercent", discountPercent);

        // Chuyển children sang List<Map>
        List<Map<String, Object>> childMaps = new ArrayList<>();
        for (ServiceComponent child : children) {
            childMaps.add(child.toMap());
        }
        map.put("children", childMaps);

        return map;
    }

    /**
     * Hiển thị cấu trúc cây đệ quy
     *
     * Ví dụ output:
     * 📦 Gói Honeymoon (-20%) = 2,468,000 VNĐ
     *   ├── 🏟 Phòng Deluxe (2,000,000 VNĐ)
     *   ├── 📦 Gói Spa VIP (-10%) = 585,000 VNĐ
     *   │   ├── 🔧 Massage body (400,000 VNĐ)
     *   │   ├── 🔧 Xông hơi (150,000 VNĐ)
     *   │   └── 🔧 Đắp mặt nạ (100,000 VNĐ)
     *   └── 🔧 Bữa tối lãng mạn (500,000 VNĐ)
     */
    @Override
    public String printTree(String indent) {
        StringBuilder sb = new StringBuilder();
        sb.append(indent).append("📦 ").append(name);
        if (discountPercent > 0) {
            sb.append(" (-").append(discountPercent).append("%)");
        }
        sb.append(" = ").append(calculatePrice().toPlainString()).append(" VNĐ\n");

        for (int i = 0; i < children.size(); i++) {
            ServiceComponent child = children.get(i);
            String childIndent = indent + "  ";
            sb.append(child.printTree(childIndent));
        }

        return sb.toString();
    }

    // Getters & Setters
    public int getDiscountPercent() {
        return discountPercent;
    }

    public void setDiscountPercent(int discountPercent) {
        this.discountPercent = discountPercent;
    }

    public int getChildCount() {
        return children.size();
    }

    @Override
    public String toString() {
        return "ComboComponent{" +
                "name='" + name + '\'' +
                ", children=" + children.size() +
                ", discount=" + discountPercent + "%" +
                ", price=" + calculatePrice() +
                '}';
    }
}
