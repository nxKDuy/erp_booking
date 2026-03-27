package com.booking.event.observer;

import com.booking.entity.SystemLog;
import com.booking.entity.User;
import com.booking.event.UserRegisteredEvent;
import com.booking.repository.SystemLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

/**
 * Concrete Observer — Ghi log hệ thống khi user đăng ký mới
 *
 * Áp dụng Observer Pattern: tự động ghi SystemLog
 * mà RegistrationService không cần biết chi tiết ghi log.
 */
@Component
public class RegistrationLogObserver implements RegistrationObserver {

    private static final Logger logger = LoggerFactory.getLogger(RegistrationLogObserver.class);

    @Autowired
    private SystemLogRepository systemLogRepository;

    @Override
    public void onUserRegistered(UserRegisteredEvent event) {
        User user = event.getUser();
        logger.info("[RegistrationLogObserver] Ghi log đăng ký cho user: {}", user.getUsername());

        try {
            SystemLog log = new SystemLog();
            log.setType("SYSTEM");
            log.setObserver("RegistrationLogObserver");
            log.setEvent("USER_REGISTERED");
            log.setMessage("Người dùng mới đăng ký: " + user.getUsername()
                    + " (Email: " + (user.getEmail() != null ? user.getEmail() : "N/A") + ")");
            log.setStatus("SUCCESS");
            log.setOwner(user);
            systemLogRepository.save(log);
        } catch (Exception e) {
            logger.error("[RegistrationLogObserver] Lỗi ghi log đăng ký: {}", e.getMessage());
        }
    }

    @Override
    public String getObserverName() {
        return "RegistrationLogObserver";
    }
}
