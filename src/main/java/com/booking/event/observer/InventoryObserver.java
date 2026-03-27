package com.booking.event.observer;

import com.booking.entity.Booking;
import com.booking.entity.Resource;
import com.booking.entity.SystemLog;
import com.booking.event.BookingCancelledEvent;
import com.booking.event.BookingSuccessEvent;
import com.booking.repository.BookingRepository;
import com.booking.repository.ResourceRepository;
import com.booking.repository.SystemLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

/**
 * Observer cập nhật kho (inventory) THỰC TẾ khi booking thành công hoặc bị hủy
 *
 * === LOGIC TRỪ KHO (onBookingSuccess) ===
 * 1. Đếm số booking đang trùng thời gian (overlapping) cho resource
 * 2. So sánh với maxCapacity (từ dynamic_attributes, mặc định = 1)
 * 3. Nếu overlapping >= maxCapacity → đánh dấu resource là BOOKED (hết chỗ)
 * 4. Cập nhật thống kê: totalBookings, totalRevenue, currentLoad
 * 5. Ghi SystemLog chi tiết
 *
 * === LOGIC PHỤC HỒI KHO (onBookingCancelled) ===
 * 1. Đếm lại số booking active sau khi cancel
 * 2. Nếu overlapping < maxCapacity → khôi phục resource về AVAILABLE
 * 3. Cập nhật thống kê: cancelledBookings, currentLoad
 * 4. Ghi SystemLog chi tiết
 *
 * @author Dynamic Booking Team
 * @version 2.0
 */
@Component
@Transactional
public class InventoryObserver implements BookingObserver {

    private static final Logger logger = LoggerFactory.getLogger(InventoryObserver.class);

    /** Capacity mặc định nếu resource không khai báo maxCapacity */
    private static final int DEFAULT_MAX_CAPACITY = 1;

    private final ResourceRepository resourceRepository;
    private final BookingRepository bookingRepository;
    private final SystemLogRepository systemLogRepository;

    @Autowired
    public InventoryObserver(ResourceRepository resourceRepository,
                             BookingRepository bookingRepository,
                             SystemLogRepository systemLogRepository) {
        this.resourceRepository = resourceRepository;
        this.bookingRepository = bookingRepository;
        this.systemLogRepository = systemLogRepository;
    }

    // ===================================================================
    // BOOKING SUCCESS → TRỪ KHO
    // ===================================================================

    @Override
    public void onBookingSuccess(BookingSuccessEvent event) {
        Booking booking = event.getBooking();
        Resource resource = booking.getResource();

        logger.info("📦 [INVENTORY] Bắt đầu trừ kho cho resource '{}' (ID: {})",
                resource.getName(), resource.getId());

        String previousStatus = resource.getStatus();

        try {
            int maxCapacity = getMaxCapacity(resource);

            // Bước 1: Đếm booking trùng thời gian (bao gồm booking vừa tạo)
            long overlappingCount = bookingRepository.countOverlappingBookings(
                    resource.getId(), booking.getStartTime(), booking.getEndTime());

            logger.info("📊 Tải hiện tại: {}/{} slot (time: {} → {})",
                    overlappingCount, maxCapacity, booking.getStartTime(), booking.getEndTime());

            // Bước 2: Cập nhật trạng thái resource dựa trên capacity
            if (overlappingCount >= maxCapacity) {
                resource.setStatus("BOOKED");
                logger.info("🔒 Resource '{}': {} → BOOKED (đã đầy {}/{} slot)",
                        resource.getName(), previousStatus, overlappingCount, maxCapacity);
            } else {
                // Vẫn còn slot trống → giữ AVAILABLE
                logger.info("✅ Resource '{}': vẫn AVAILABLE ({}/{} slot đã dùng)",
                        resource.getName(), overlappingCount, maxCapacity);
            }

            // Bước 3: Cập nhật thống kê inventory trong dynamic_attributes
            Map<String, Object> attrs = resource.getDynamicAttributes();
            if (attrs == null) {
                attrs = new HashMap<>();
            }

            // Thống kê booking
            int totalBookings = extractInt(attrs, "totalBookings", 0) + 1;
            attrs.put("totalBookings", totalBookings);

            // Thống kê doanh thu
            BigDecimal totalRevenue = extractBigDecimal(attrs, "totalRevenue", BigDecimal.ZERO);
            totalRevenue = totalRevenue.add(booking.getTotalPrice());
            attrs.put("totalRevenue", totalRevenue.doubleValue());

            // Tải hiện tại
            attrs.put("currentLoad", overlappingCount);
            attrs.put("maxCapacity", maxCapacity);

            // Thông tin booking gần nhất
            attrs.put("lastBookingId", booking.getId() != null ? booking.getId().toString() : "N/A");
            attrs.put("lastBookedAt", LocalDateTime.now().toString());
            attrs.put("lastBookedBy", booking.getCustomerName());
            attrs.put("bookedTimeSlot", booking.getStartTime() + " → " + booking.getEndTime());

            resource.setDynamicAttributes(attrs);

            // Bước 4: Lưu resource đã cập nhật
            resourceRepository.save(resource);

            // Bước 5: Ghi log thành công
            SystemLog log = new SystemLog(
                    "INVENTORY",
                    getObserverName(),
                    "InventoryDeducted",
                    String.format("Trừ kho: Resource '%s' [%s→%s]. Load: %d/%d. Khách: %s. Giá: %s VNĐ",
                            resource.getName(), previousStatus, resource.getStatus(),
                            overlappingCount, maxCapacity,
                            booking.getCustomerName(), booking.getTotalPrice()),
                    "SUCCESS"
            );
            log.setBookingId(booking.getId());
            if (booking.getOwner() != null) {
                log.setOwner(booking.getOwner());
            }

            Map<String, Object> details = new HashMap<>();
            details.put("action", "DEDUCT");
            details.put("resourceId", resource.getId().toString());
            details.put("resourceName", resource.getName());
            details.put("previousStatus", previousStatus);
            details.put("newStatus", resource.getStatus());
            details.put("overlappingBookings", overlappingCount);
            details.put("maxCapacity", maxCapacity);
            details.put("totalBookings", totalBookings);
            details.put("totalRevenue", totalRevenue.doubleValue());
            details.put("customerName", booking.getCustomerName());
            details.put("bookingPrice", booking.getTotalPrice().doubleValue());
            details.put("timeSlot", booking.getStartTime() + " → " + booking.getEndTime());
            log.setDetails(details);

            systemLogRepository.save(log);

            logger.info("✅ [INVENTORY] Trừ kho thành công: '{}' | Booking #{} | Load: {}/{}",
                    resource.getName(), booking.getId(), overlappingCount, maxCapacity);

        } catch (Exception e) {
            logger.error("❌ [INVENTORY] Lỗi trừ kho cho resource {}: {}", resource.getId(), e.getMessage(), e);
            saveErrorLog(booking, "InventoryDeductFailed", e.getMessage());
        }
    }

    // ===================================================================
    // BOOKING CANCELLED → PHỤC HỒI KHO
    // ===================================================================

    @Override
    public void onBookingCancelled(BookingCancelledEvent event) {
        Booking booking = event.getBooking();
        Resource resource = booking.getResource();

        logger.info("📦 [INVENTORY] Bắt đầu phục hồi kho cho resource '{}' (booking #{} bị hủy)",
                resource.getName(), booking.getId());

        String previousStatus = resource.getStatus();

        try {
            int maxCapacity = getMaxCapacity(resource);

            // Bước 1: Đếm lại booking trùng thời gian (sau khi cancel)
            long overlappingCount = bookingRepository.countOverlappingBookings(
                    resource.getId(), booking.getStartTime(), booking.getEndTime());

            logger.info("📊 Tải sau cancel: {}/{} slot", overlappingCount, maxCapacity);

            // Bước 2: Nếu có chỗ trống → khôi phục AVAILABLE
            if (overlappingCount < maxCapacity && "BOOKED".equalsIgnoreCase(resource.getStatus())) {
                resource.setStatus("AVAILABLE");
                logger.info("🔓 Resource '{}': BOOKED → AVAILABLE (còn trống {}/{} slot)",
                        resource.getName(), maxCapacity - overlappingCount, maxCapacity);
            }

            // Bước 3: Cập nhật thống kê
            Map<String, Object> attrs = resource.getDynamicAttributes();
            if (attrs == null) {
                attrs = new HashMap<>();
            }

            int cancelledBookings = extractInt(attrs, "cancelledBookings", 0) + 1;
            attrs.put("cancelledBookings", cancelledBookings);
            attrs.put("currentLoad", overlappingCount);
            attrs.put("lastCancelledAt", LocalDateTime.now().toString());
            attrs.put("lastCancelReason", event.getReason());

            resource.setDynamicAttributes(attrs);

            // Bước 4: Lưu resource
            resourceRepository.save(resource);

            // Bước 5: Ghi log phục hồi
            SystemLog log = new SystemLog(
                    "INVENTORY",
                    getObserverName(),
                    "InventoryRestored",
                    String.format("Phục hồi kho: Resource '%s' [%s→%s]. Load: %d/%d. Lý do hủy: %s",
                            resource.getName(), previousStatus, resource.getStatus(),
                            overlappingCount, maxCapacity, event.getReason()),
                    "SUCCESS"
            );
            log.setBookingId(booking.getId());
            if (booking.getOwner() != null) {
                log.setOwner(booking.getOwner());
            }

            Map<String, Object> details = new HashMap<>();
            details.put("action", "RESTORE");
            details.put("resourceId", resource.getId().toString());
            details.put("resourceName", resource.getName());
            details.put("previousStatus", previousStatus);
            details.put("newStatus", resource.getStatus());
            details.put("overlappingBookings", overlappingCount);
            details.put("maxCapacity", maxCapacity);
            details.put("cancelledBookings", cancelledBookings);
            details.put("cancelReason", event.getReason());
            log.setDetails(details);

            systemLogRepository.save(log);

            logger.info("✅ [INVENTORY] Phục hồi kho thành công: '{}' | Load: {}/{}",
                    resource.getName(), overlappingCount, maxCapacity);

        } catch (Exception e) {
            logger.error("❌ [INVENTORY] Lỗi phục hồi kho cho resource {}: {}", resource.getId(), e.getMessage(), e);
            saveErrorLog(booking, "InventoryRestoreFailed", e.getMessage());
        }
    }

    // ===================================================================
    // Helper Methods
    // ===================================================================

    @Override
    public String getObserverName() {
        return "InventoryObserver";
    }

    /**
     * Lấy maxCapacity từ dynamic_attributes, mặc định = 1
     * Resource có thể khai báo maxCapacity để cho phép nhiều booking đồng thời
     * VD: Phòng khách sạn loại "Deluxe" có 5 phòng → maxCapacity = 5
     */
    private int getMaxCapacity(Resource resource) {
        Map<String, Object> attrs = resource.getDynamicAttributes();
        if (attrs == null) return DEFAULT_MAX_CAPACITY;

        Object capacityObj = attrs.get("maxCapacity");
        if (capacityObj instanceof Number number) {
            return Math.max(1, number.intValue());
        }
        return DEFAULT_MAX_CAPACITY;
    }

    private int extractInt(Map<String, Object> map, String key, int defaultValue) {
        Object obj = map.get(key);
        if (obj instanceof Number number) return number.intValue();
        return defaultValue;
    }

    private BigDecimal extractBigDecimal(Map<String, Object> map, String key, BigDecimal defaultValue) {
        Object obj = map.get(key);
        if (obj instanceof Number number) return BigDecimal.valueOf(number.doubleValue());
        return defaultValue;
    }

    private void saveErrorLog(Booking booking, String event, String errorMessage) {
        try {
            SystemLog errorLog = new SystemLog(
                    "INVENTORY",
                    getObserverName(),
                    event,
                    "Lỗi: " + errorMessage,
                    "FAILED"
            );
            if (booking.getId() != null) {
                errorLog.setBookingId(booking.getId());
            }
            systemLogRepository.save(errorLog);
        } catch (Exception logEx) {
            logger.error("Không thể ghi error log: {}", logEx.getMessage());
        }
    }
}
