package com.booking.service.pricing;

import com.booking.entity.Resource;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDateTime;

/**
 * Chiến lược tính giá theo NGÀY (Daily Pricing Strategy)
 * 
 * Áp dụng cho các dịch vụ tính giá theo ngày như:
 * - Phòng khách sạn
 * - Cho thuê xe theo ngày
 * - Cho thuê văn phòng theo ngày
 * 
 * Công thức: Tổng giá = Giá cơ bản × Số ngày
 * (Làm tròn lên nếu có phần lẻ, VD: 1.5 ngày = 2 ngày)
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component("DAILY")
public class DailyStrategy implements PricingStrategy {

    private static final String STRATEGY_NAME = "DAILY";
    private static final int HOURS_PER_DAY = 24;

    /**
     * Tính giá dựa trên số ngày đặt lịch
     * 
     * Logic chi tiết:
     * 1. Tính khoảng thời gian giữa startTime và endTime (bằng giờ)
     * 2. Chuyển đổi sang ngày (chia cho 24)
     * 3. Làm tròn LÊN (ceiling) để đảm bảo tính đủ ngày
     * VD: Đặt 1 ngày 6 giờ sẽ tính là 2 ngày
     * 4. Nhân với giá cơ bản của tài nguyên
     * 
     * Lưu ý: Nếu thời gian < 1 ngày (< 24 giờ) vẫn tính là 1 ngày
     * 
     * @param resource  Tài nguyên (có chứa giá cơ bản/ngày)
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

        // Bước 2: Tính khoảng thời gian bằng phút (chính xác hơn toHours)
        Duration duration = Duration.between(startTime, endTime);
        long totalMinutes = duration.toMinutes();

        // Bước 3: Chuyển sang ngày chính xác rồi làm tròn lên nguyên ngày
        // VD: 25h 30min = 1.0625 ngày -> ceiling -> 2 ngày
        BigDecimal days = BigDecimal.valueOf(totalMinutes)
                .divide(BigDecimal.valueOf(HOURS_PER_DAY * 60L), 4, RoundingMode.HALF_UP);

        days = days.setScale(0, RoundingMode.CEILING);

        // Tối thiểu 1 ngày
        if (days.compareTo(BigDecimal.ONE) < 0) {
            days = BigDecimal.ONE;
        }

        // Bước 4: Tính tổng giá = Giá cơ bản × Số ngày (làm tròn đến đơn vị đồng)
        BigDecimal totalPrice = resource.getBasePrice()
                .multiply(days)
                .setScale(0, RoundingMode.HALF_UP);

        return totalPrice;
    }

    @Override
    public String getStrategyName() {
        return STRATEGY_NAME;
    }

    /**
     * Phương thức hỗ trợ: Tính số ngày (có thể dùng cho mục đích khác)
     * 
     * @param startTime Thời gian bắt đầu
     * @param endTime   Thời gian kết thúc
     * @return Số ngày (làm tròn lên, tối thiểu 1)
     */
    public long calculateDays(LocalDateTime startTime, LocalDateTime endTime) {
        Duration duration = Duration.between(startTime, endTime);
        long totalHours = duration.toHours();
        long days = (long) Math.ceil(totalHours / (double) HOURS_PER_DAY);
        return Math.max(days, 1); // Tối thiểu 1 ngày
    }
}
