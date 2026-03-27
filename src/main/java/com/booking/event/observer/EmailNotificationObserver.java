package com.booking.event.observer;

import com.booking.entity.Booking;
import com.booking.event.BookingSuccessEvent;
import com.booking.service.EmailService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.format.DateTimeFormatter;

/**
 * Observer gửi email thông báo khi booking thành công
 * 
 * Trong thực tế, class này sẽ tích hợp với dịch vụ email
 * như SendGrid, AWS SES, hoặc SMTP
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component
public class EmailNotificationObserver implements BookingObserver {

    private static final Logger logger = LoggerFactory.getLogger(EmailNotificationObserver.class);
    private static final DateTimeFormatter DATE_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    @Autowired
    private EmailService emailService;

    @Override
    public void onBookingSuccess(BookingSuccessEvent event) {
        Booking booking = event.getBooking();

        logger.info("=== GỬI EMAIL THÔNG BÁO ===");
        logger.info("Gửi đến: {}", booking.getCustomerEmail());
        logger.info("Tiêu đề: Xác nhận đặt lịch #{}", booking.getId());

        try {
            // Gửi email thật qua EmailService
            String timeSlot = String.format("%s - %s",
                    booking.getStartTime().format(DATE_FORMATTER),
                    booking.getEndTime().format(DATE_FORMATTER));

            emailService.sendBookingConfirmation(
                    booking.getCustomerEmail(),
                    booking.getCustomerName(),
                    booking.getResource().getName(),
                    timeSlot,
                    booking.getTotalPrice().doubleValue(),
                    booking.getId());

            logger.info("Email đã được gửi thành công!");
        } catch (Exception e) {
            logger.error("Lỗi khi gửi email: {}", e.getMessage(), e);
        }
    }

    @Override
    public String getObserverName() {
        return "EmailNotificationObserver";
    }
}
