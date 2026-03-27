package com.booking.service.factory;

import com.booking.dto.BookingRequest;
import com.booking.entity.Booking;
import com.booking.entity.Resource;

import java.math.BigDecimal;
import java.util.List;

/**
 * Factory Method Pattern - Interface tạo đối tượng Booking
 *
 * Định nghĩa phương thức khởi tạo Booking nhưng để các lớp con
 * quyết định cách tạo cụ thể dựa trên loại tài nguyên/chiến lược giá.
 *
 * Lợi ích:
 * - Tách rời logic khởi tạo Booking phức tạp ra khỏi BookingService
 * - Mỗi factory xử lý validation và business rules riêng cho từng loại
 * - Dễ dàng thêm loại booking mới (WEEKLY, MONTHLY...) bằng cách tạo factory mới
 * - Tuân thủ nguyên lý Open/Closed (SOLID)
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
public interface BookingFactory {

    /**
     * Tạo đối tượng Booking từ request và resource
     *
     * Factory Method - Mỗi concrete factory sẽ:
     * 1. Validate dữ liệu đầu vào theo quy tắc riêng
     * 2. Tạo Booking entity với các giá trị mặc định phù hợp
     * 3. Thiết lập thông tin khách hàng
     * 4. Gán pricing strategy tương ứng
     *
     * @param request  Thông tin đặt lịch từ Frontend
     * @param resource Tài nguyên được đặt
     * @param calculatedPrice Giá đã tính (sau Strategy + Decorator)
     * @param appliedDecorators Danh sách decorators đã áp dụng
     * @return Booking entity sẵn sàng lưu vào database
     */
    Booking createBooking(BookingRequest request, Resource resource,
                          BigDecimal calculatedPrice, List<String> appliedDecorators);

    /**
     * Validate dữ liệu đầu vào theo quy tắc riêng của từng loại booking
     *
     * @param request  Thông tin đặt lịch
     * @param resource Tài nguyên
     * @throws IllegalArgumentException Nếu dữ liệu không hợp lệ
     */
    void validate(BookingRequest request, Resource resource);

    /**
     * Lấy loại booking mà factory này tạo ra
     *
     * @return Mã loại booking (HOURLY, DAILY...)
     */
    String getType();
}
