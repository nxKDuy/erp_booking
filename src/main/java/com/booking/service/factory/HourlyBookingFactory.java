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
import java.util.Map;

/**
 * Concrete Factory - Tạo Booking cho dịch vụ tính giá theo GIỜ
 *
 * Áp dụng cho: Sân bóng, Phòng họp, Spa, Phòng khám...
 *
 * Quy tắc riêng:
 * - Thời gian đặt tối thiểu 1 giờ
 * - Thời gian đặt tối đa theo cấu hình resource.dynamicAttributes.maxHours (nếu
 * có)
 * - Nếu không cấu hình maxHours => không giới hạn cứng
 * - Ghi chú thêm thông tin số giờ vào booking
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component("HOURLY_FACTORY")
public class HourlyBookingFactory implements BookingFactory {

    private static final Logger logger = LoggerFactory.getLogger(HourlyBookingFactory.class);

    private static final long DEFAULT_MIN_HOURS = 1;
    private static final long DEFAULT_MAX_HOURS = Long.MAX_VALUE;

    /**
     * Tạo Booking cho dịch vụ theo giờ
     *
     * Bước xử lý:
     * 1. Validate thời gian đặt (>= 1 giờ, giới hạn maxHours nếu có)
     * 2. Tạo Booking với strategy = HOURLY
     * 3. Tính số giờ và ghi vào notes
     */
    @Override
    public Booking createBooking(BookingRequest request, Resource resource,
            BigDecimal calculatedPrice, List<String> appliedDecorators) {
        // Validate trước khi tạo
        validate(request, resource);

        // Tính số giờ
        long totalMinutes = Duration.between(request.getStartTime(), request.getEndTime()).toMinutes();
        long hours = (long) Math.ceil(totalMinutes / 60.0);
        long maxHours = resolveMaxHours(resource);
        boolean enforceMaxHours = isEnforceMaxHours(resource);

        // Tạo Booking entity bằng Builder Pattern
        String baseNotes = request.getNotes() != null ? request.getNotes() : "";
        String maxInfo = maxHours == Long.MAX_VALUE ? "không giới hạn" : String.valueOf(maxHours);
        String hourInfo = String.format("[Đặt theo giờ: %d giờ (tối đa: %s%s) | Giá/giờ: %s VNĐ]",
                hours,
                maxInfo,
                enforceMaxHours ? " - giới hạn cứng" : " - khuyến nghị",
                resource.getBasePrice().toPlainString());

        if (!enforceMaxHours && maxHours != Long.MAX_VALUE && hours > maxHours) {
            hourInfo += " [Vượt thời lượng khuyến nghị theo giờ - cân nhắc dùng gói theo ngày/booking dài]";
            logger.warn("Booking theo giờ vượt ngưỡng khuyến nghị: {}h > {}h cho tài nguyên {}",
                    hours, maxHours, resource != null ? resource.getName() : "unknown");
        }

        String finalNotes = baseNotes.isEmpty() ? hourInfo : baseNotes + " " + hourInfo;

        Booking booking = new Booking.BookingBuilder()
                .resource(resource)
                .timeFrame(request.getStartTime(), request.getEndTime())
                .customerInfo(request.getCustomerName(), request.getCustomerEmail(), request.getCustomerPhone())
                .priceAndStrategy(calculatedPrice, "HOURLY")
                .applyDecorators(appliedDecorators)
                .status("CONFIRMED")
                .paymentInfo("NONE", "UNPAID", null)
                .moduleContext(request.getModuleContext()) // nếu cần lấy
                .notes(finalNotes)
                .build();

        logger.info("📦 HourlyBookingFactory: Tạo booking {} giờ cho tài nguyên '{}'",
                hours, resource.getName());

        return booking;
    }

    /**
     * Validate theo quy tắc booking theo giờ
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

        long totalMinutes = Duration.between(request.getStartTime(), request.getEndTime()).toMinutes();
        long hours = (long) Math.ceil(totalMinutes / 60.0);
        long minHours = resolveMinHours(resource);
        long maxHours = resolveMaxHours(resource);
        boolean enforceMaxHours = isEnforceMaxHours(resource);

        if (hours < minHours) {
            throw new IllegalArgumentException(
                    String.format("Thời gian đặt theo giờ tối thiểu là %d giờ", minHours));
        }

        if (maxHours != Long.MAX_VALUE && hours > maxHours) {
            logger.warn(
                    "Booking theo giờ vượt maxHours cấu hình (soft-check): {}h > {}h cho tài nguyên {}",
                    hours,
                    maxHours,
                    resource != null ? resource.getName() : "unknown");
        }

        if (request.getCustomerName() == null || request.getCustomerName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên khách hàng không được để trống");
        }
    }

    @Override
    public String getType() {
        return "HOURLY";
    }

    private long resolveMinHours(Resource resource) {
        Map<String, Object> attrs = resource != null ? resource.getDynamicAttributes() : null;
        if (attrs == null)
            return DEFAULT_MIN_HOURS;
        Object value = attrs.get("minHours");
        if (value instanceof Number n) {
            return Math.max(1, n.longValue());
        }
        return DEFAULT_MIN_HOURS;
    }

    private long resolveMaxHours(Resource resource) {
        Map<String, Object> attrs = resource != null ? resource.getDynamicAttributes() : null;
        if (attrs == null)
            return DEFAULT_MAX_HOURS;
        Object value = attrs.get("maxHours");
        if (value instanceof Number n) {
            return Math.max(1, n.longValue());
        }
        return DEFAULT_MAX_HOURS;
    }

    private boolean isEnforceMaxHours(Resource resource) {
        Map<String, Object> attrs = resource != null ? resource.getDynamicAttributes() : null;
        if (attrs == null) {
            return false;
        }
        Object value = attrs.get("enforceMaxHours");
        if (value instanceof Boolean b) {
            return b;
        }
        if (value instanceof String s) {
            return "true".equalsIgnoreCase(s.trim()) || "1".equals(s.trim());
        }
        if (value instanceof Number n) {
            return n.intValue() == 1;
        }
        return false;
    }
}
