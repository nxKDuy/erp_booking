package com.booking.service;

import com.booking.entity.Role;
import com.booking.entity.User;
import com.booking.repository.UserRepository;
import org.springframework.stereotype.Service;

import org.springframework.security.core.context.SecurityContextHolder;
import java.util.UUID;

@Service
public class OwnerScopeService {

    private final UserRepository userRepository;

    public OwnerScopeService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public User getCurrentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng: " + username));
    }

    /**
     * Trả về "owner" có phạm vi dữ liệu phù hợp:
     * - Nếu là ADMIN → chính user đó làm owner.
     * - Nếu chỉ là STAFF → tìm admin đầu tiên cùng tenantId để làm owner chung.
     *
     * Lưu ý: KHÔNG hardcode username "admin" — phải tìm theo tenantId
     * để đảm bảo đúng phân tách dữ liệu đa tenant.
     */
    public User getScopedOwner() {
        User currentUser = getCurrentUser();

        boolean isStaffOnly = currentUser.getRoles().stream()
                .map(Role::getName)
                .anyMatch("ROLE_STAFF"::equals)
                && currentUser.getRoles().stream()
                        .map(Role::getName)
                        .noneMatch("ROLE_ADMIN"::equals);

        if (isStaffOnly) {
            String tenantId = currentUser.getTenantId();
            if (tenantId != null) {
                return userRepository.findFirstAdminByTenantId(tenantId)
                        .orElse(currentUser);
            }
            // Fallback nếu staff không có tenantId (dữ liệu cũ)
            return currentUser;
        }

        return currentUser;
    }

    public UUID getScopedOwnerId() {
        return getScopedOwner().getId();
    }

    public boolean isAdmin(User user) {
        if (user == null || user.getRoles() == null) {
            return false;
        }
        return user.getRoles().stream()
                .map(Role::getName)
                .anyMatch("ROLE_ADMIN"::equals);
    }

    public boolean isStaff(User user) {
        if (user == null || user.getRoles() == null) {
            return false;
        }
        return user.getRoles().stream()
                .map(Role::getName)
                .anyMatch("ROLE_STAFF"::equals);
    }

    public void requireAdmin() {
        User currentUser = getCurrentUser();
        if (!isAdmin(currentUser)) {
            throw new RuntimeException("Bạn không có quyền thực hiện thao tác quản trị");
        }
    }

    public void requireOperator() {
        User currentUser = getCurrentUser();
        if (!(isAdmin(currentUser) || isStaff(currentUser))) {
            throw new RuntimeException("Bạn không có quyền thực hiện thao tác vận hành");
        }
    }
}
