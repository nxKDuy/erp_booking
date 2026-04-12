package com.booking.service;

import com.booking.entity.SystemLog;
import com.booking.repository.SystemLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.util.UUID;

/**
 * Service gửi email thực sự
 */
@Service
public class EmailService {

    private static final Logger logger = LoggerFactory.getLogger(EmailService.class);

    @Autowired
    private JavaMailSender mailSender;

    @Autowired
    private SystemLogRepository logRepository;

    @Value("${spring.mail.username}")
    private String fromEmail;

    @Value("${spring.mail.password}")
    private String mailPassword;

    /**
     * Gửi email đơn giản
     */
    public void sendSimpleEmail(String to, String subject, String text) {
        if (!isMailConfigured()) {
            logEmail("FAILED", to, subject, null);
            throw new IllegalStateException("SMTP chưa cấu hình (MAIL_USERNAME/MAIL_PASSWORD)");
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(to);
            message.setSubject(subject);
            message.setText(text);
            mailSender.send(message);

            // Log thành công
            logEmail("SUCCESS", to, subject, null);
            logger.info("Đã gửi email đến: {}", to);

        } catch (Exception e) {
            // Log thất bại
            logEmail("FAILED", to, subject, null);
            logger.error("Lỗi gửi email đến {}: {}", to, e.getMessage());
            throw new RuntimeException("Gửi email thất bại", e);
        }
    }

    /**
     * Gửi email HTML
     */
    public void sendHtmlEmail(String to, String subject, String htmlContent) {
        if (!isMailConfigured()) {
            logEmail("FAILED", to, subject, null);
            throw new IllegalStateException("SMTP chưa cấu hình (MAIL_USERNAME/MAIL_PASSWORD)");
        }
        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setFrom(fromEmail);
            helper.setTo(to);
            helper.setSubject(subject);
            helper.setText(htmlContent, true);

            mailSender.send(message);

            logEmail("SUCCESS", to, subject, null);
            logger.info("Đã gửi email HTML đến: {}", to);

        } catch (MessagingException | MailException e) {
            logEmail("FAILED", to, subject, null);
            logger.error("Lỗi gửi email HTML đến {}: {}", to, e.getMessage());
            throw new RuntimeException("Gửi email HTML thất bại", e);
        } catch (Exception e) {
            logEmail("FAILED", to, subject, null);
            logger.error("Lỗi không xác định khi gửi email HTML đến {}: {}", to, e.getMessage());
            throw new RuntimeException("Gửi email HTML thất bại", e);
        }
    }

    /**
     * Gửi email xác nhận đặt lịch
     */
    public void sendBookingConfirmation(String customerEmail, String customerName,
            String resourceName, String timeSlot,
            double totalPrice, UUID bookingId) {
        String subject = "XAC NHAN DAT LICH - " + resourceName;
        String content = String.format("""
                Kinh chao %s,

                Cam on ban da dat lich tai he thong cua chung toi.

                === THONG TIN DAT LICH ===

                Ma dat lich: %s
                Dich vu: %s
                Thoi gian: %s
                Tong tien: %,.0f VND
                Trang thai: DA XAC NHAN

                === LUU Y ===
                - Vui long den dung gio
                - Mang theo ma dat lich de xac nhan
                - Neu can ho tro, lien he hotline

                Tran trong,
                He thong Dat lich Dich vu
                """,
                customerName,
                bookingId.toString(),
                resourceName,
                timeSlot,
                totalPrice);

        sendSimpleEmail(customerEmail, subject, content);
        logEmail("SUCCESS", customerEmail, subject, bookingId);
    }

    /**
     * Ghi log email
     */
    private void logEmail(String status, String recipient, String subject, UUID bookingId) {
        SystemLog log = new SystemLog();
        log.setType("EMAIL");
        log.setObserver("EmailNotificationObserver");
        log.setEvent("EmailSent");
        log.setBookingId(bookingId);
        log.setMessage("Gửi email đến " + recipient + ": " + subject);
        log.setStatus(status);
        logRepository.save(log);
    }

    private boolean isMailConfigured() {
        if (fromEmail == null || fromEmail.isBlank() || "your-email@gmail.com".equalsIgnoreCase(fromEmail.trim())) {
            logger.warn("[EmailService] MAIL_USERNAME chưa cấu hình, bỏ qua gửi email");
            return false;
        }
        if (mailPassword == null || mailPassword.isBlank()
                || "your-app-password".equalsIgnoreCase(mailPassword.trim())) {
            logger.warn("[EmailService] MAIL_PASSWORD chưa cấu hình, bỏ qua gửi email");
            return false;
        }
        return true;
    }
}
