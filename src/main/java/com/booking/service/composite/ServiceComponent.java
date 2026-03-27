package com.booking.service.composite;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Component Interface - Composite Pattern cho gói dịch vụ (Combo)
 *
 * Đây là interface chung cho cả dịch vụ lẻ (Leaf) và gói dịch vụ (Composite).
 * Cho phép xử lý đồng nhất bất kể đó là item đơn hay gói chứa nhiều item.
 *
 * Cấu trúc cây:
 *
 *        [Combo Honeymoon]          ◄── Composite (ComboComponent)
 *        /       |        \
 *   [Phòng]  [Combo Spa]  [Bữa tối]  ◄── Leaf + Composite + Leaf
 *            /     |     \
 *       [Massage] [Xông]  [Đắp mặt]  ◄── Leaf (ServiceItem)
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
public interface ServiceComponent {

    /**
     * Tính tổng giá của component này
     * - Leaf: trả về giá trực tiếp
     * - Composite: tính tổng đệ quy từ tất cả children
     *
     * @return Tổng giá
     */
    BigDecimal calculatePrice();

    /**
     * Lấy tên hiển thị
     *
     * @return Tên component
     */
    String getName();

    /**
     * Lấy mô tả chi tiết
     *
     * @return Mô tả
     */
    String getDescription();

    /**
     * Kiểm tra đây có phải là Composite (có chứa children) không
     *
     * @return true nếu là Composite, false nếu là Leaf
     */
    boolean isComposite();

    /**
     * Chuyển đổi sang dạng Map để lưu trữ JSONB
     *
     * @return Map chứa thông tin component
     */
    Map<String, Object> toMap();

    /**
     * Hiển thị cấu trúc cây (dùng cho debug / logging)
     *
     * @param indent Mức thụt đầu dòng
     * @return Chuỗi hiển thị cấu trúc cây
     */
    String printTree(String indent);
}
