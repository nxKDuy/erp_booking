package com.booking.service;

import com.booking.entity.User;
import com.booking.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.util.Optional;

/**
 * Lấy user đang đăng nhập từ SecurityContext (JWT) — dùng ghi audit (ai tạo đặt lịch / xử lý hóa đơn).
 */
@Service
public class CurrentUserService {

    @Autowired
    private UserRepository userRepository;

    public Optional<User> getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return Optional.empty();
        }
        Object principal = auth.getPrincipal();
        if (principal == null || "anonymousUser".equals(String.valueOf(principal))) {
            return Optional.empty();
        }
        String username = auth.getName();
        if (username == null || username.isBlank()) {
            return Optional.empty();
        }
        return userRepository.findByUsername(username);
    }

    /** Tên hiển thị: họ tên nếu có, không thì username */
    public static String displayName(User u) {
        if (u == null) {
            return null;
        }
        if (u.getFullName() != null && !u.getFullName().isBlank()) {
            return u.getFullName().trim();
        }
        return u.getUsername();
    }
}
