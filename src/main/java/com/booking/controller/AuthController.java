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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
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

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Logger logger = LoggerFactory.getLogger(AuthController.class);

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

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest loginRequest) {
        try {
            String normalizedUsername = loginRequest.getUsername() == null
                ? "" : loginRequest.getUsername().trim();

            Authentication authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(normalizedUsername, loginRequest.getPassword()));

            SecurityContextHolder.getContext().setAuthentication(authentication);
            String jwt = tokenProvider.generateToken(authentication);

            User user = userRepository.findByUsername(normalizedUsername)
                .orElseThrow(() -> new RuntimeException("User not found"));

            user.setLastLogin(LocalDateTime.now());
            userRepository.save(user);

            LoginResponse response = new LoginResponse(
                    jwt, user.getId(), user.getUsername(), user.getFullName(), user.getEmail(),
                    user.getRoles().stream().map(r -> r.getName()).collect(Collectors.toSet()),
                    user.getTutorialCompleted(), user.getPhone(), user.getAvatar());

            return ResponseEntity.ok(response);

        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("message", "Ten dang nhap hoac mat khau khong dung");
            return ResponseEntity.badRequest().body(error);
        }
    }

    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody RegisterRequest request) {
        String newTenantId = java.util.UUID.randomUUID().toString();
        try {
            com.booking.security.TenantContext.setTenantId(newTenantId);
            User user = registrationService.register(request);

            Map<String, Object> response = new HashMap<>();
            response.put("message", "Dang ky thanh cong! Vui long dang nhap.");
            response.put("username", user.getUsername());
            return ResponseEntity.ok(response);

        } catch (IllegalArgumentException e) {
            Map<String, String> error = new HashMap<>();
            error.put("message", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        } catch (Exception e) {
            logger.error("[AuthController] Loi dang ky: {}", e.getMessage(), e);
            Map<String, String> error = new HashMap<>();
            error.put("message", "Dang ky that bai. Vui long thu lai.");
            return ResponseEntity.badRequest().body(error);
        }
    }

    @GetMapping("/registration-settings")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getRegistrationSettings() {
        RegistrationPolicy policy = registrationPolicyService.getPolicy();
        Map<String, Object> response = new HashMap<>();
        response.put("publicEnabled", Boolean.TRUE.equals(policy.getPublicEnabled()));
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

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        String updatedBy = authentication == null ? "system" : authentication.getName();

        RegistrationPolicy updated = registrationPolicyService.updatePolicy(publicEnabled, "", updatedBy);

        Map<String, Object> response = new HashMap<>();
        response.put("message", "Cap nhat cau hinh dang ky thanh cong");
        response.put("publicEnabled", Boolean.TRUE.equals(updated.getPublicEnabled()));
        response.put("updatedBy", updated.getUpdatedBy());
        response.put("updatedAt", updated.getUpdatedAt());
        return ResponseEntity.ok(response);
    }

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