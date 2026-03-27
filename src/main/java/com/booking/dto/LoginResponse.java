package com.booking.dto;

import java.util.Set;
import java.util.UUID;

/**
 * DTO cho phản hồi đăng nhập
 */
public class LoginResponse {
    private String token;
    private String type = "Bearer";
    private UUID id;
    private String username;
    private String fullName;
    private String email;
    private Set<String> roles;
    private Boolean tutorialCompleted;
    private String phone;
    private String avatar;

    public LoginResponse() {
    }

    public LoginResponse(String token, UUID id, String username, String fullName, String email, Set<String> roles, Boolean tutorialCompleted, String phone, String avatar) {
        this.token = token;
        this.id = id;
        this.username = username;
        this.fullName = fullName;
        this.email = email;
        this.roles = roles;
        this.tutorialCompleted = tutorialCompleted;
        this.phone = phone;
        this.avatar = avatar;
    }

    // Getters and Setters
    public String getToken() {
        return token;
    }

    public void setToken(String token) {
        this.token = token;
    }

    public String getType() {
        return type;
    }

    public void setType(String type) {
        this.type = type;
    }

    public UUID getId() {
        return id;
    }

    public void setId(UUID id) {
        this.id = id;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public Set<String> getRoles() {
        return roles;
    }

    public void setRoles(Set<String> roles) {
        this.roles = roles;
    }

    public Boolean getTutorialCompleted() {
        return tutorialCompleted;
    }

    public void setTutorialCompleted(Boolean tutorialCompleted) {
        this.tutorialCompleted = tutorialCompleted;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getAvatar() {
        return avatar;
    }

    public void setAvatar(String avatar) {
        this.avatar = avatar;
    }
}
