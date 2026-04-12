package com.booking.controller;

import com.booking.dto.UserProfileDTO;
import com.booking.entity.Role;
import com.booking.entity.User;
import com.booking.repository.RoleRepository;
import com.booking.repository.UserRepository;
import com.booking.security.TenantContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Controller quản lý thông tin người dùng
 */
@RestController
@RequestMapping("/api/users")
public class UserController {

    @Value("${app.upload.dir:uploads/resources}")
    private String uploadDir;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private RoleRepository roleRepository;

    /**
     * Danh sách tài khoản (chỉ admin)
     */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getAllUsers() {
        List<Map<String, Object>> users = userRepository.findAll().stream()
                .sorted((a, b) -> {
                    if (a.getCreatedAt() == null && b.getCreatedAt() == null) {
                        return String.valueOf(a.getUsername()).compareToIgnoreCase(String.valueOf(b.getUsername()));
                    }
                    if (a.getCreatedAt() == null)
                        return 1;
                    if (b.getCreatedAt() == null)
                        return -1;
                    return b.getCreatedAt().compareTo(a.getCreatedAt());
                })
                .map(user -> {
                    Map<String, Object> item = new HashMap<>();
                    item.put("id", user.getId());
                    item.put("username", user.getUsername());
                    item.put("email", user.getEmail());
                    item.put("fullName", user.getFullName());
                    item.put("phone", user.getPhone());
                    item.put("avatar", user.getAvatar());
                    item.put("enabled", user.getEnabled());
                    item.put("createdAt", user.getCreatedAt());
                    item.put("updatedAt", user.getUpdatedAt());
                    item.put("roles", user.getRoles().stream().map(Role::getName).collect(Collectors.toList()));
                    return item;
                })
                .collect(Collectors.toList());

        return ResponseEntity.ok(users);
    }

    /**
     * Admin tạo tài khoản nhân viên trực tiếp (không cần mã mời).
     * Staff được tạo sẽ dùng chung tenantId với admin đang login,
     * đảm bảo cùng bộ dữ liệu trong một tenant.
     */
    @PostMapping("/staff")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createStaff(@RequestBody Map<String, String> body) {
        String username = String.valueOf(body.getOrDefault("username", "")).trim();
        String password = String.valueOf(body.getOrDefault("password", "")).trim();
        String fullName = String.valueOf(body.getOrDefault("fullName", "")).trim();
        String email = String.valueOf(body.getOrDefault("email", "")).trim();
        String phone = String.valueOf(body.getOrDefault("phone", "")).trim();

        if (username.length() < 3 || username.length() > 50) {
            return ResponseEntity.badRequest().body(Map.of("message", "Tên đăng nhập phải từ 3-50 ký tự"));
        }
        if (password.length() < 6) {
            return ResponseEntity.badRequest().body(Map.of("message", "Mật khẩu phải ít nhất 6 ký tự"));
        }
        // Username là globally unique (dùng để login toàn hệ thống)
        if (userRepository.existsByUsernameIgnoreCase(username)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Tên đăng nhập đã tồn tại"));
        }
        // Email chỉ phải unique trong cùng tenant — các tenant khác nhau được phép dùng
        // cùng email
        String currentTenantId = TenantContext.getTenantId();
        if (currentTenantId == null || currentTenantId.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Không xác định được tenant hiện tại"));
        }
        if (!email.isBlank() && userRepository.existsByEmailIgnoreCaseAndTenantId(email, currentTenantId)) {
            return ResponseEntity.badRequest().body(Map.of("message", "Email đã được sử dụng trong tổ chức này"));
        }

        Role staffRole = roleRepository.findByName("ROLE_STAFF")
                .orElseThrow(() -> new IllegalStateException("Không tìm thấy vai trò ROLE_STAFF"));

        User user = new User();
        user.setUsername(username);
        user.setPassword(passwordEncoder.encode(password));
        user.setFullName(fullName.isBlank() ? username : fullName);
        user.setEmail(email.isBlank() ? null : email);
        user.setPhone(phone.isBlank() ? null : phone);
        user.setEnabled(true);
        user.setTutorialCompleted(false);
        // Gán tenantId của admin hiện tại — staff dùng chung dữ liệu với admin cha
        user.setTenantId(currentTenantId);
        user.addRole(staffRole);

        User saved = userRepository.save(user);

        Map<String, Object> response = new HashMap<>();
        response.put("id", saved.getId());
        response.put("username", saved.getUsername());
        response.put("fullName", saved.getFullName());
        response.put("email", saved.getEmail());
        response.put("phone", saved.getPhone());
        response.put("roles", saved.getRoles().stream().map(Role::getName).collect(Collectors.toList()));
        response.put("message", "Tạo tài khoản nhân viên thành công");
        return ResponseEntity.ok(response);
    }

    /**
     * Lấy thông tin profile của user hiện tại
     */
    @GetMapping("/profile")
    public ResponseEntity<?> getProfile() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String username = auth.getName();

        return userRepository.findByUsername(username)
                .map(user -> {
                    UserProfileDTO dto = new UserProfileDTO();
                    dto.setId(user.getId());
                    dto.setUsername(user.getUsername());
                    dto.setEmail(user.getEmail());
                    dto.setFullName(user.getFullName());
                    dto.setPhone(user.getPhone());
                    dto.setAvatar(user.getAvatar());
                    return ResponseEntity.ok(dto);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Cập nhật thông tin profile
     */
    @PutMapping("/profile")
    public ResponseEntity<?> updateProfile(@RequestBody UserProfileDTO profileDTO) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String username = auth.getName();

        return userRepository.findByUsername(username)
                .map(user -> {
                    user.setFullName(profileDTO.getFullName());
                    user.setEmail(profileDTO.getEmail());
                    user.setPhone(profileDTO.getPhone());
                    user.setAvatar(profileDTO.getAvatar());
                    userRepository.save(user);

                    Map<String, String> response = new HashMap<>();
                    response.put("message", "Cập nhật thông tin thành công");
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Upload avatar cho user hiện tại
     */
    @PostMapping(path = "/profile/avatar", consumes = { "multipart/form-data" })
    public ResponseEntity<?> uploadAvatar(@RequestParam("file") MultipartFile file) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String username = auth.getName();

        if (file == null || file.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "Vui lòng chọn ảnh avatar"));
        }

        return userRepository.findByUsername(username)
                .map(user -> {
                    try {
                        String avatarUrl = saveAvatarFile(user.getUsername(), file);
                        user.setAvatar(avatarUrl);
                        userRepository.save(user);

                        Map<String, Object> response = new HashMap<>();
                        response.put("message", "Cập nhật avatar thành công");
                        response.put("avatar", avatarUrl);
                        return ResponseEntity.ok(response);
                    } catch (IOException e) {
                        return ResponseEntity.internalServerError()
                                .body(Map.of("message", "Không thể lưu ảnh avatar"));
                    }
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Đổi mật khẩu
     */
    @PostMapping("/change-password")
    public ResponseEntity<?> changePassword(@RequestBody Map<String, String> request) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String username = auth.getName();

        String currentPassword = request.get("currentPassword");
        String newPassword = request.get("newPassword");

        return userRepository.findByUsername(username)
                .map(user -> {
                    // Kiểm tra mật khẩu hiện tại
                    if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
                        Map<String, String> error = new HashMap<>();
                        error.put("message", "Mật khẩu hiện tại không đúng");
                        return ResponseEntity.badRequest().body(error);
                    }

                    // Cập nhật mật khẩu mới
                    user.setPassword(passwordEncoder.encode(newPassword));
                    userRepository.save(user);

                    Map<String, String> response = new HashMap<>();
                    response.put("message", "Đổi mật khẩu thành công");
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Đánh dấu hoàn thành tutorial (lần đầu đăng nhập)
     */
    @PostMapping("/complete-tutorial")
    public ResponseEntity<?> completeTutorial() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        String username = auth.getName();

        return userRepository.findByUsername(username)
                .map(user -> {
                    user.setTutorialCompleted(true);
                    userRepository.save(user);

                    Map<String, Object> response = new HashMap<>();
                    response.put("message", "Tutorial đã hoàn thành");
                    response.put("tutorialCompleted", true);
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }

    private String saveAvatarFile(String username, MultipartFile file) throws IOException {
        String originalName = file.getOriginalFilename() == null ? "avatar" : file.getOriginalFilename();
        String safeName = originalName.replaceAll("[^a-zA-Z0-9._-]", "_");

        String extension = "";
        int dotIndex = safeName.lastIndexOf('.');
        if (dotIndex >= 0) {
            extension = safeName.substring(dotIndex);
        }

        Path baseUploadPath = Paths.get(uploadDir).toAbsolutePath().normalize();
        Path targetDir = baseUploadPath.getParent() != null
                ? baseUploadPath.getParent().resolve("avatars")
                : Paths.get("uploads/avatars").toAbsolutePath().normalize();
        Files.createDirectories(targetDir);

        String finalName = username + "_" + System.currentTimeMillis() + extension;
        Path targetPath = targetDir.resolve(finalName).normalize();
        Files.copy(file.getInputStream(), targetPath, StandardCopyOption.REPLACE_EXISTING);

        return "/uploads/avatars/" + finalName;
    }
}
