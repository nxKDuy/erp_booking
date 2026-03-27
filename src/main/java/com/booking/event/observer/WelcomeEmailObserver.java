package com.booking.event.observer;

import com.booking.event.UserRegisteredEvent;
import com.booking.entity.User;
import com.booking.service.EmailService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Concrete Observer — Gửi email chào mừng khi user đăng ký mới
 *
 * Áp dụng Observer Pattern: tự động gửi email chào mừng
 * mà RegistrationService không cần biết chi tiết gửi email.
 */
@Component
public class WelcomeEmailObserver implements RegistrationObserver {

    private static final Logger logger = LoggerFactory.getLogger(WelcomeEmailObserver.class);

    @Autowired
    private EmailService emailService;

    @Override
    public void onUserRegistered(UserRegisteredEvent event) {
        User user = event.getUser();
        logger.info("[WelcomeEmailObserver] Gửi email chào mừng cho user: {}", user.getUsername());

        if (user.getEmail() != null && !user.getEmail().isBlank()) {
            String subject = "Chào mừng bạn đến với Hệ thống Đặt lịch Dịch vụ!";
            String htmlContent = buildWelcomeEmail(user);
            emailService.sendHtmlEmail(user.getEmail(), subject, htmlContent);
        } else {
            logger.warn("[WelcomeEmailObserver] User {} không có email, bỏ qua gửi mail", user.getUsername());
        }
    }

    @Override
    public String getObserverName() {
        return "WelcomeEmailObserver";
    }

    private String buildWelcomeEmail(User user) {
        String name = user.getFullName() != null ? user.getFullName() : user.getUsername();
        return "<div style='font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;'>"
                + "<div style='background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 8px 8px 0 0;'>"
                + "<h1 style='color: white; margin: 0;'>Chào mừng " + name + "!</h1>"
                + "</div>"
                + "<div style='padding: 30px; background: #f8f9fa; border-radius: 0 0 8px 8px;'>"
                + "<p>Cảm ơn bạn đã đăng ký tài khoản tại <strong>Hệ thống Đặt lịch Dịch vụ</strong>.</p>"
                + "<p>Tài khoản của bạn:</p>"
                + "<ul>"
                + "<li><strong>Tên đăng nhập:</strong> " + user.getUsername() + "</li>"
                + "<li><strong>Email:</strong> " + user.getEmail() + "</li>"
                + "</ul>"
                + "<p>Khi đăng nhập lần đầu, hệ thống sẽ hướng dẫn bạn sử dụng các chức năng cơ bản.</p>"
                + "<p style='color: #666; font-size: 12px; margin-top: 20px;'>Đây là email tự động, vui lòng không trả lời.</p>"
                + "</div>"
                + "</div>";
    }
}
