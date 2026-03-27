package com.booking.service.pricing.decorator;

import java.math.BigDecimal;

/**
 * Interface cho Decorator Pattern - Bọc các lớp tính phụ phí
 * 
 * Decorator Pattern cho phép thêm các tính năng mới (phụ phí)
 * vào giá gốc mà không cần sửa đổi code hiện tại
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
public interface PriceDecorator {

    /**
     * Tính giá sau khi áp dụng decorator (phụ phí)
     * 
     * @param basePrice Giá gốc trước khi áp dụng phụ phí
     * @return Giá sau khi áp dụng phụ phí
     */
    BigDecimal decorate(BigDecimal basePrice);

    /**
     * Lấy mô tả của decorator (VD: "VAT 10%", "Phí dịch vụ 5%")
     * 
     * @return Mô tả
     */
    String getDescription();
}
