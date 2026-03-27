package com.booking.service.pricing;

import com.booking.entity.Booking;
import com.booking.entity.Resource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;

/**
 * Service quản lý việc tính giá sử dụng Strategy Pattern
 * 
 * Service này đóng vai trò Context trong Strategy Pattern:
 * - Nhận yêu cầu tính giá từ Controller
 * - Chọn Strategy phù hợp dựa trên mã chiến lược
 * - Gọi Strategy để tính giá
 * 
 * Lợi ích:
 * - Dễ dàng thêm chiến lược mới (WEEKLY, MONTHLY...) mà không sửa code cũ
 * - Tách biệt logic tính giá ra khỏi business logic chính
 * - Tuân thủ nguyên lý Open/Closed (SOLID)
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Service
public class PricingService {

    /**
     * Map chứa tất cả các Strategy đã đăng ký
     * Key: Tên strategy (HOURLY, DAILY...)
     * Value: Instance của strategy
     * 
     * Spring tự động inject tất cả bean implements PricingStrategy
     * và đặt tên bean (@Component("HOURLY")) làm key
     */
    private final Map<String, PricingStrategy> strategies;

    @Autowired
    public PricingService(Map<String, PricingStrategy> strategies) {
        this.strategies = strategies;
    }

    /**
     * Tính giá cho đơn đặt lịch sử dụng strategy cụ thể
     * 
     * @param resource     Tài nguyên được đặt
     * @param startTime    Thời gian bắt đầu
     * @param endTime      Thời gian kết thúc
     * @param strategyCode Mã chiến lược (HOURLY, DAILY, WEEKLY...)
     * @return Giá tiền đã tính toán
     * @throws IllegalArgumentException Nếu strategy không tồn tại
     */
    public BigDecimal calculatePrice(Resource resource,
            LocalDateTime startTime,
            LocalDateTime endTime,
            String strategyCode) {

        // Lấy strategy tương ứng từ Map
        PricingStrategy strategy = getStrategy(strategyCode);

        // Gọi strategy để tính giá
        return strategy.calculatePrice(resource, startTime, endTime);
    }

    /**
     * Tính giá cho Booking object (overload method)
     * 
     * @param booking      Đơn đặt lịch
     * @param strategyCode Mã chiến lược
     * @return Giá tiền đã tính toán
     */
    public BigDecimal calculatePrice(Booking booking, String strategyCode) {
        PricingStrategy strategy = getStrategy(strategyCode);
        return strategy.calculatePrice(booking);
    }

    /**
     * Lấy Strategy instance dựa trên mã
     * 
     * @param strategyCode Mã chiến lược
     * @return Strategy instance
     * @throws IllegalArgumentException Nếu strategy không tồn tại
     */
    public PricingStrategy getStrategy(String strategyCode) {
        if (strategyCode == null || strategyCode.trim().isEmpty()) {
            throw new IllegalArgumentException("Mã chiến lược không được rỗng");
        }

        PricingStrategy strategy = strategies.get(strategyCode.toUpperCase());

        if (strategy == null) {
            throw new IllegalArgumentException(
                    "Không tìm thấy chiến lược tính giá: " + strategyCode +
                            ". Các chiến lược khả dụng: " + strategies.keySet());
        }

        return strategy;
    }

    /**
     * Lấy danh sách tất cả các strategy đang có trong hệ thống
     * 
     * @return Map chứa tất cả strategies
     */
    public Map<String, PricingStrategy> getAllStrategies() {
        return Map.copyOf(strategies);
    }

    /**
     * Kiểm tra xem một strategy có tồn tại không
     * 
     * @param strategyCode Mã chiến lược
     * @return true nếu tồn tại, false nếu không
     */
    public boolean hasStrategy(String strategyCode) {
        return strategyCode != null && strategies.containsKey(strategyCode.toUpperCase());
    }
}
