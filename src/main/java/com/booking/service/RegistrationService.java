package com.booking.service;

import com.booking.dto.RegisterRequest;
import com.booking.entity.Role;
import com.booking.entity.User;
import com.booking.event.UserRegisteredEvent;
import com.booking.event.observer.RegistrationObserver;
import com.booking.repository.RoleRepository;
import com.booking.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/**
 * Service xử lý đăng ký người dùng — Subject trong Observer Pattern
 *
 * Khi đăng ký thành công, thông báo cho tất cả RegistrationObserver
 * (gửi email chào mừng, ghi log hệ thống, ...)
 * mà không cần biết chi tiết từng observer.
 */
@Service
public class RegistrationService {

    private static final Logger logger = LoggerFactory.getLogger(RegistrationService.class);

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RoleRepository roleRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    /** Spring tự inject tất cả RegistrationObserver beans */
    @Autowired
    private List<RegistrationObserver> observers;

    /**
     * Đăng ký tài khoản mới
     * Validate → Tạo User → Gán Role → Thông báo Observers
     */
    @Transactional
    public User register(RegisterRequest request) {
        // 1. Validate
        validateRequest(request);

        // 2. Tạo User
        User user = new User();
        user.setUsername(request.getUsername().trim());
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setEmail(request.getEmail() != null ? request.getEmail().trim() : null);
        user.setFullName(request.getFullName() != null ? request.getFullName().trim() : null);
        user.setPhone(request.getPhone() != null ? request.getPhone().trim() : null);
        user.setEnabled(true);
        user.setTutorialCompleted(false);
        String newTenantId = com.booking.security.TenantContext.getTenantId();
        if (newTenantId == null || "DEFAULT_TENANT".equals(newTenantId)) {
            newTenantId = UUID.randomUUID().toString();
            com.booking.security.TenantContext.setTenantId(newTenantId);
        }
        user.setTenantId(newTenantId); // Sử dụng Tenant ID vừa tạo

        // 3. Gán role ROLE_ADMIN mặc định
        Role defaultRole = roleRepository.findByName("ROLE_ADMIN")
            .orElseThrow(() -> new RuntimeException("Không tìm thấy vai trò ROLE_ADMIN"));
        user.addRole(defaultRole);

        User savedUser = userRepository.save(user);
        logger.info("Đăng ký thành công user: {}", savedUser.getUsername());

        // 4. Thông báo observers (Observer Pattern)
        notifyObservers(savedUser);

        return savedUser;
    }

    /**
     * Validate dữ liệu đầu vào
     */
    private void validateRequest(RegisterRequest request) {
        if (request.getUsername() == null || request.getUsername().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên đăng nhập không được để trống");
        }
        if (request.getUsername().trim().length() < 3 || request.getUsername().trim().length() > 50) {
            throw new IllegalArgumentException("Tên đăng nhập phải từ 3-50 ký tự");
        }
        if (request.getPassword() == null || request.getPassword().length() < 6) {
            throw new IllegalArgumentException("Mật khẩu phải ít nhất 6 ký tự");
        }
        if (!request.getPassword().equals(request.getConfirmPassword())) {
            throw new IllegalArgumentException("Xác nhận mật khẩu không khớp");
        }
        if (userRepository.existsByUsername(request.getUsername().trim())) {
            throw new IllegalArgumentException("Tên đăng nhập đã tồn tại");
        }
        // Email chỉ phải duy nhất trong cùng tenant (mỗi doanh nghiệp có không gian riêng)
        // Tại thời điểm đăng ký mới, tenantId sẽ là UUID mới nên email không thể trùng.
        // Nhưng kiểm tra này vẫn hữu ích để tránh đăng ký lại cùng email nếu user cố ý.
        // Vì đây là đăng ký lần đầu (tạo tenant mới), không có tenant nào trùng nên skip check email global.
    }

    /**
     * Observer Pattern — Thông báo tất cả observers khi đăng ký thành công
     */
    private void notifyObservers(User user) {
        UserRegisteredEvent event = new UserRegisteredEvent(user);
        for (RegistrationObserver observer : observers) {
            try {
                logger.info("Thông báo observer: {}", observer.getObserverName());
                observer.onUserRegistered(event);
            } catch (Exception e) {
                logger.error("Lỗi observer {}: {}", observer.getObserverName(), e.getMessage());
            }
        }
    }
}

