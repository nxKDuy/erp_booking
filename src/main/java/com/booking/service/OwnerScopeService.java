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

    public User getScopedOwner() {
        User currentUser = getCurrentUser();
        boolean isStaffOnly = currentUser.getRoles().stream()
                .map(Role::getName)
                .anyMatch("ROLE_STAFF"::equals)
                && currentUser.getRoles().stream()
                        .map(Role::getName)
                        .noneMatch("ROLE_ADMIN"::equals);

        if (isStaffOnly) {
            return userRepository.findByUsername("admin").orElse(currentUser);
        }

        return currentUser;
    }

    public UUID getScopedOwnerId() {
        return getScopedOwner().getId();
    }
}