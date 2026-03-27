package com.booking.service.pricing;

import com.booking.entity.Booking;
import com.booking.entity.Resource;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Interface Strategy Pattern cho việc tính giá đặt lịch
 * 
 * Cho phép linh hoạt thay đổi thuật toán tính giá dựa trên loại tài nguyên
 * hoặc yêu cầu nghiệp vụ mà không cần sửa đổi code gọi
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
public interface PricingStrategy {

    /**
     * Tính giá cho một đơn đặt lịch
     * 
     * @param resource  Tài nguyên được đặt
     * @param startTime Thời gian bắt đầu
     * @param endTime   Thời gian kết thúc
     * @return Giá tiền đã tính toán
     */
    BigDecimal calculatePrice(Resource resource, LocalDateTime startTime, LocalDateTime endTime);

    /**
     * Tính giá cho đơn đặt lịch đã có (overload method)
     * 
     * @param booking Đơn đặt lịch
     * @return Giá tiền đã tính toán
     */
    default BigDecimal calculatePrice(Booking booking) {
        return calculatePrice(booking.getResource(), booking.getStartTime(), booking.getEndTime());
    }

    /**
     * Lấy tên của chiến lược tính giá
     * 
     * @return Mã định danh chiến lược (HOURLY, DAILY, WEEKLY...)
     */
    String getStrategyName();
}
