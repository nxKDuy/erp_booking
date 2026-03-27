package com.booking.service.factory;

import com.booking.dto.BookingRequest;
import com.booking.entity.Booking;
import com.booking.entity.Resource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.List;

/**
 * Concrete Factory - Tạo Booking cho dịch vụ tính giá theo NGÀY
 *
 * Áp dụng cho: Phòng khách sạn, Thuê xe, Thuê văn phòng...
 *
 * Quy tắc riêng:
 * - Thời gian đặt tối thiểu 1 ngày (24 giờ)
 * - Thời gian đặt tối đa 30 ngày
 * - Ghi chú thêm thông tin số ngày vào booking
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component("DAILY_FACTORY")
public class DailyBookingFactory implements BookingFactory {

    private static final Logger logger = LoggerFactory.getLogger(DailyBookingFactory.class);

    private static final long MIN_DAYS = 1;
    private static final long MAX_DAYS = 30;
    private static final int HOURS_PER_DAY = 24;

    /**
     * Tạo Booking cho dịch vụ theo ngày
     *
     * Bước xử lý:
     * 1. Validate thời gian đặt (1-30 ngày)
     * 2. Tạo Booking với strategy = DAILY
     * 3. Tính số ngày và ghi vào notes
     */
    @Override
    public Booking createBooking(BookingRequest request, Resource resource,
            BigDecimal calculatedPrice, List<String> appliedDecorators) {
        // Validate trước khi tạo
        validate(request, resource);

        // Tính số ngày
        long totalHours = Duration.between(request.getStartTime(), request.getEndTime()).toHours();
        long days = Math.max((long) Math.ceil(totalHours / (double) HOURS_PER_DAY), 1);

        // Tạo Booking entity
        Booking booking = new Booking();
        booking.setResource(resource);
        booking.setStartTime(request.getStartTime());
        booking.setEndTime(request.getEndTime());
        booking.setCustomerName(request.getCustomerName());
        booking.setCustomerEmail(request.getCustomerEmail());
        booking.setCustomerPhone(request.getCustomerPhone());
        booking.setPricingStrategy("DAILY");
        booking.setTotalPrice(calculatedPrice);
        booking.setAppliedDecorators(appliedDecorators);
        booking.setStatus("CONFIRMED");
        booking.setPaymentMethod("NONE");
        booking.setPaymentStatus("UNPAID");

        // Ghi chú thêm thông tin số ngày
        String baseNotes = request.getNotes() != null ? request.getNotes() : "";
        String dayInfo = String.format("[Đặt theo ngày: %d ngày | Giá/ngày: %s VNĐ]",
                days, resource.getBasePrice().toPlainString());
        booking.setNotes(baseNotes.isEmpty() ? dayInfo : baseNotes + " " + dayInfo);

        logger.info("📦 DailyBookingFactory: Tạo booking {} ngày cho tài nguyên '{}'",
                days, resource.getName());

        return booking;
    }

    /**
     * Validate theo quy tắc booking theo ngày
     */
    @Override
    public void validate(BookingRequest request, Resource resource) {
        if (request.getStartTime() == null || request.getEndTime() == null) {
            throw new IllegalArgumentException("Thời gian bắt đầu và kết thúc không được null");
        }

        if (request.getEndTime().isBefore(request.getStartTime()) ||
                request.getEndTime().isEqual(request.getStartTime())) {
            throw new IllegalArgumentException("Thời gian kết thúc phải sau thời gian bắt đầu");
        }

        long totalHours = Duration.between(request.getStartTime(), request.getEndTime()).toHours();
        long days = Math.max((long) Math.ceil(totalHours / (double) HOURS_PER_DAY), 1);

        if (days > MAX_DAYS) {
            throw new IllegalArgumentException(
                    String.format("Thời gian đặt theo ngày tối đa là %d ngày. Vui lòng liên hệ để đặt dài hạn.",
                            MAX_DAYS));
        }

        if (request.getCustomerName() == null || request.getCustomerName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên khách hàng không được để trống");
        }
    }

    @Override
    public String getType() {
        return "DAILY";
    }
}
