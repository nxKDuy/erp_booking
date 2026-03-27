package com.booking.service.factory;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Map;

/**
 * Provider chọn BookingFactory phù hợp dựa trên pricing strategy
 *
 * Đóng vai trò trung gian giữa BookingService và các Concrete Factory.
 * Spring tự động inject tất cả bean implements BookingFactory vào Map,
 * với key = tên bean (VD: "HOURLY_FACTORY", "DAILY_FACTORY").
 *
 * Khi cần thêm loại booking mới (VD: WEEKLY), chỉ cần:
 * 1. Tạo class WeeklyBookingFactory implements BookingFactory
 * 2. Đánh @Component("WEEKLY_FACTORY")
 * → Provider tự động nhận diện, không cần sửa code cũ (Open/Closed)
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Service
public class BookingFactoryProvider {

    private static final Logger logger = LoggerFactory.getLogger(BookingFactoryProvider.class);

    /**
     * Map chứa tất cả các BookingFactory đã đăng ký
     * Key: Tên bean ("HOURLY_FACTORY", "DAILY_FACTORY"...)
     * Value: Instance của factory
     */
    private final Map<String, BookingFactory> factories;

    @Autowired
    public BookingFactoryProvider(Map<String, BookingFactory> factories) {
        this.factories = factories;
        logger.info("📦 BookingFactoryProvider: Đã đăng ký {} factory: {}",
                factories.size(), factories.keySet());
    }

    /**
     * Lấy factory phù hợp dựa trên mã chiến lược giá
     *
     * @param pricingStrategy Mã chiến lược (HOURLY, DAILY...)
     * @return BookingFactory tương ứng
     * @throws IllegalArgumentException Nếu không tìm thấy factory
     */
    public BookingFactory getFactory(String pricingStrategy) {
        if (pricingStrategy == null || pricingStrategy.trim().isEmpty()) {
            pricingStrategy = "HOURLY"; // Mặc định
        }

        String factoryKey = pricingStrategy.toUpperCase() + "_FACTORY";
        BookingFactory factory = factories.get(factoryKey);

        if (factory == null) {
            throw new IllegalArgumentException(
                    "Không tìm thấy BookingFactory cho chiến lược: " + pricingStrategy +
                            ". Các factory khả dụng: " + factories.keySet());
        }

        logger.info("📦 Đã chọn factory: {} cho strategy: {}", factoryKey, pricingStrategy);
        return factory;
    }

    /**
     * Kiểm tra xem một factory có tồn tại không
     *
     * @param pricingStrategy Mã chiến lược
     * @return true nếu tồn tại
     */
    public boolean hasFactory(String pricingStrategy) {
        if (pricingStrategy == null) return false;
        return factories.containsKey(pricingStrategy.toUpperCase() + "_FACTORY");
    }
}
