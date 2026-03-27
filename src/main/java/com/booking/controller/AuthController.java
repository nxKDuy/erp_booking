package com.booking.controller;

import com.booking.dto.LoginRequest;
import com.booking.dto.LoginResponse;
import com.booking.dto.RegisterRequest;
import com.booking.entity.RegistrationPolicy;
import com.booking.entity.User;
import com.booking.repository.UserRepository;
import com.booking.security.JwtTokenProvider;
import com.booking.service.RegistrationPolicyService;
import com.booking.service.RegistrationService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Controller xử lý xác thực người dùng
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private AuthenticationManager authenticationManager;

    @Autowired
    private JwtTokenProvider tokenProvider;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RegistrationService registrationService;

    @Autowired
    private RegistrationPolicyService registrationPolicyService;

    /**
     * Đăng nhập và nhận JWT token
     */
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest loginRequest) {
        try {
            String normalizedUsername = loginRequest.getUsername() == null
                ? ""
                : loginRequest.getUsername().trim();

            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(
                    normalizedUsername,
                            loginRequest.getPassword()));

            SecurityContextHolder.getContext().setAuthentication(authentication);
            String jwt = tokenProvider.generateToken(authentication);

                User user = userRepository.findByUsername(normalizedUsername)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng"));

            // Cập nhật thời gian đăng nhập
            user.setLastLogin(LocalDateTime.now());
            userRepository.save(user);

            LoginResponse response = new LoginResponse(
                    jwt,
                    user.getId(),
                    user.getUsername(),
                    user.getFullName(),
                    user.getEmail(),
                    user.getRoles().stream().map(r -> r.getName()).collect(Collectors.toSet()),
                    user.getTutorialCompleted(),
                    user.getPhone(),
                    user.getAvatar());

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("message", "Tên đăng nhập hoặc mật khẩu không đúng");
            return ResponseEntity.badRequest().body(error);
        }
    }

    /**
     * Đăng ký tài khoản mới — Observer Pattern thông báo observers
     */
    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest request) {
        try {
            RegistrationPolicy registrationPolicy = registrationPolicyService.getPolicy();
            boolean publicRegistrationEnabled = Boolean.TRUE.equals(registrationPolicy.getPublicEnabled());
            String registrationInviteCode = registrationPolicy.getInviteCode();

            if (!publicRegistrationEnabled) {
                String providedCode = request.getInviteCode() == null ? "" : request.getInviteCode().trim();
                String requiredCode = registrationInviteCode == null ? "" : registrationInviteCode.trim();

                if (requiredCode.isEmpty()) {
                    Map<String, String> forbidden = new HashMap<>();
                    forbidden.put("message",
                            "Đăng ký công khai đang tạm khóa. Vui lòng liên hệ quản trị viên để được cấp tài khoản.");
                    return ResponseEntity.status(HttpStatus.FORBIDDEN).body(forbidden);
                }

                if (!requiredCode.equals(providedCode)) {
                    Map<String, String> forbidden = new HashMap<>();
                    forbidden.put("message", "Mã mời đăng ký không hợp lệ.");
                    return ResponseEntity.status(HttpStatus.FORBIDDEN).body(forbidden);
                }
            }

            User user = registrationService.register(request);

            Map<String, Object> response = new HashMap<>();
            response.put("message", "Đăng ký thành công! Vui lòng đăng nhập.");
            response.put("username", user.getUsername());
            return ResponseEntity.ok(response);

        } catch (IllegalArgumentException e) {
            Map<String, String> error = new HashMap<>();
            error.put("message", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("message", "Đăng ký thất bại. Vui lòng thử lại.");
            return ResponseEntity.badRequest().body(error);
        }
    }

    @GetMapping("/registration-settings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getRegistrationSettings() {
        RegistrationPolicy policy = registrationPolicyService.getPolicy();
        Map<String, Object> response = new HashMap<>();
        response.put("publicEnabled", Boolean.TRUE.equals(policy.getPublicEnabled()));
        response.put("inviteCode", policy.getInviteCode() == null ? "" : policy.getInviteCode());
        response.put("updatedBy", policy.getUpdatedBy());
        response.put("updatedAt", policy.getUpdatedAt());
        return ResponseEntity.ok(response);
    }

    @GetMapping("/registration-mode")
    public ResponseEntity<?> getRegistrationMode() {
        RegistrationPolicy policy = registrationPolicyService.getPolicy();
        boolean publicEnabled = Boolean.TRUE.equals(policy.getPublicEnabled());

        Map<String, Object> response = new HashMap<>();
        response.put("publicEnabled", publicEnabled);
        response.put("inviteRequired", !publicEnabled);
        return ResponseEntity.ok(response);
    }

    @PutMapping("/registration-settings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateRegistrationSettings(@RequestBody Map<String, Object> body) {
        Object publicEnabledRaw = body.get("publicEnabled");
        boolean publicEnabled = publicEnabledRaw instanceof Boolean
                ? (Boolean) publicEnabledRaw
                : Boolean.parseBoolean(String.valueOf(publicEnabledRaw));

        String inviteCode = body.get("inviteCode") == null ? "" : String.valueOf(body.get("inviteCode"));

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String updatedBy = authentication == null ? "system" : authentication.getName();

        RegistrationPolicy updated = registrationPolicyService.updatePolicy(publicEnabled, inviteCode, updatedBy);

        Map<String, Object> response = new HashMap<>();
        response.put("message", "Cập nhật cấu hình đăng ký thành công");
        response.put("publicEnabled", Boolean.TRUE.equals(updated.getPublicEnabled()));
        response.put("inviteCode", updated.getInviteCode() == null ? "" : updated.getInviteCode());
        response.put("updatedBy", updated.getUpdatedBy());
        response.put("updatedAt", updated.getUpdatedAt());
        return ResponseEntity.ok(response);
    }

    /**
     * Kiểm tra trạng thái xác thực
     */
    @GetMapping("/check")
    public ResponseEntity<?> checkAuth() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            Map<String, Object> response = new HashMap<>();
            response.put("authenticated", true);
            response.put("username", auth.getName());
            return ResponseEntity.ok(response);
        }
        Map<String, Object> response = new HashMap<>();
        response.put("authenticated", false);
        return ResponseEntity.ok(response);
    }
}
