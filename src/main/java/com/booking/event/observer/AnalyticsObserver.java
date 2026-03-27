package com.booking.event.observer;

import com.booking.entity.Booking;
import com.booking.event.BookingSuccessEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Observer ghi log analytics khi booking thành công
 * 
 * Thu thập dữ liệu để phân tích, báo cáo
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component
public class AnalyticsObserver implements BookingObserver {

    private static final Logger logger = LoggerFactory.getLogger(AnalyticsObserver.class);

    @Override
    public void onBookingSuccess(BookingSuccessEvent event) {
        Booking booking = event.getBooking();

        logger.info("=== GHI LOG ANALYTICS ===");
        logger.info("Event: Booking Created");
        logger.info("Resource Type: {}", booking.getResource().getType());
        logger.info("Pricing Strategy: {}", booking.getPricingStrategy());
        logger.info("Revenue: {} VNĐ", booking.getTotalPrice());
        logger.info("Duration: {} -> {}", booking.getStartTime(), booking.getEndTime());

        // TODO: Gửi dữ liệu đến analytics service (Google Analytics, Mixpanel...)
        // analyticsService.track("booking_created", analyticsData);

        logger.info("✅ Đã ghi log analytics");
    }

    @Override
    public String getObserverName() {
        return "AnalyticsObserver";
    }
}
