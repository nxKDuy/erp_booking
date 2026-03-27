package com.booking.service.pricing;

import com.booking.entity.Resource;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;

/**
 * Chiến lược tính giá theo GIỜ (Hourly Pricing Strategy)
 * 
 * Áp dụng cho các dịch vụ tính giá theo giờ như:
 * - Sân bóng đá
 * - Phòng họp
 * - Cho thuê thiết bị theo giờ
 * 
 * Công thức: Tổng giá = Giá cơ bản × Số giờ
 * (Làm tròn lên nếu có phần lẻ, VD: 2.5 giờ = 3 giờ)
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component("HOURLY")
public class HourlyStrategy implements PricingStrategy {

    private static final String STRATEGY_NAME = "HOURLY";

    /**
     * Tính giá dựa trên số giờ đặt lịch
     * 
     * Logic chi tiết:
     * 1. Tính khoảng thời gian giữa startTime và endTime (bằng phút)
     * 2. Chuyển đổi sang giờ (chia cho 60)
     * 3. Làm tròn LÊN (ceiling) để đảm bảo không bị mất tiền
     * VD: 2 giờ 15 phút sẽ tính là 3 giờ
     * 4. Nhân với giá cơ bản của tài nguyên
     * 
     * @param resource  Tài nguyên (có chứa giá cơ bản/giờ)
     * @param startTime Thời điểm bắt đầu thuê
     * @param endTime   Thời điểm kết thúc thuê
     * @return Tổng giá tiền đã tính (chưa bao gồm phụ phí, VAT)
     */
    @Override
    public BigDecimal calculatePrice(Resource resource, LocalDateTime startTime, LocalDateTime endTime) {
        // Bước 1: Validate input
        if (resource == null || startTime == null || endTime == null) {
            throw new IllegalArgumentException("Resource, startTime và endTime không được null");
        }

        if (endTime.isBefore(startTime) || endTime.isEqual(startTime)) {
            throw new IllegalArgumentException("Thời gian kết thúc phải sau thời gian bắt đầu");
        }

        if (resource.getBasePrice() == null || resource.getBasePrice().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Giá cơ bản phải lớn hơn 0");
        }

        // Bước 2: Tính khoảng thời gian (duration) bằng phút
        Duration duration = Duration.between(startTime, endTime);
        long totalMinutes = duration.toMinutes();

        // Bước 3: Chuyển đổi sang giờ và làm tròn LÊN
        // VD: 90 phút = 1.5 giờ -> làm tròn lên = 2 giờ
        BigDecimal hours = BigDecimal.valueOf(totalMinutes)
                .divide(BigDecimal.valueOf(60), 2, RoundingMode.CEILING);

        // Làm tròn lên đến số giờ nguyên
        hours = hours.setScale(0, RoundingMode.CEILING);

        // Bước 4: Tính tổng giá = Giá cơ bản × Số giờ
        BigDecimal totalPrice = resource.getBasePrice()
                .multiply(hours)
                .setScale(2, RoundingMode.HALF_UP); // Làm tròn đến 2 chữ số thập phân

        return totalPrice;
    }

    @Override
    public String getStrategyName() {
        return STRATEGY_NAME;
    }

    /**
     * Phương thức hỗ trợ: Tính số giờ (có thể dùng cho mục đích khác)
     * 
     * @param startTime Thời gian bắt đầu
     * @param endTime   Thời gian kết thúc
     * @return Số giờ (làm tròn lên)
     */
    public long calculateHours(LocalDateTime startTime, LocalDateTime endTime) {
        Duration duration = Duration.between(startTime, endTime);
        long totalMinutes = duration.toMinutes();
        return (long) Math.ceil(totalMinutes / 60.0);
    }
}
