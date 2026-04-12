package com.booking.repository;

import com.booking.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface UserRepository extends JpaRepository<User, UUID> {

    /**
     * Tìm user theo username — GLOBAL (bypass tenant filter).
     * Username là unique toàn hệ thống, dùng cho login và JWT validation.
     */
    @Query(value = "SELECT * FROM users WHERE username = :username", nativeQuery = true)
    Optional<User> findByUsername(@Param("username") String username);

    /**
     * Tìm user theo username, không phân biệt hoa/thường.
     */
    @Query(value = "SELECT * FROM users WHERE LOWER(username) = LOWER(:username) LIMIT 1", nativeQuery = true)
    Optional<User> findByUsernameIgnoreCase(@Param("username") String username);

    /**
     * Kiểm tra username đã tồn tại chưa — GLOBAL.
     * Username không được trùng dù khác tenant.
     */
    @Query(value = "SELECT CASE WHEN COUNT(*) > 0 THEN true ELSE false END FROM users WHERE username = :username", nativeQuery = true)
    boolean existsByUsername(@Param("username") String username);

    /**
     * Username unique toàn hệ thống, không phân biệt hoa/thường.
     */
    @Query(value = "SELECT CASE WHEN COUNT(*) > 0 THEN true ELSE false END FROM users WHERE LOWER(username) = LOWER(:username)", nativeQuery = true)
    boolean existsByUsernameIgnoreCase(@Param("username") String username);

    /**
     * Kiểm tra email đã tồn tại trong cùng tenant chưa — PER-TENANT.
     * Các tenant khác nhau được phép dùng cùng email.
     */
    @Query(value = "SELECT CASE WHEN COUNT(*) > 0 THEN true ELSE false END FROM users WHERE email = :email AND tenant_id = :tenantId", nativeQuery = true)
    boolean existsByEmailAndTenantId(@Param("email") String email, @Param("tenantId") String tenantId);

    /**
     * Kiểm tra email trong tenant, không phân biệt hoa/thường.
     */
    @Query(value = "SELECT CASE WHEN COUNT(*) > 0 THEN true ELSE false END FROM users WHERE LOWER(email) = LOWER(:email) AND tenant_id = :tenantId", nativeQuery = true)
    boolean existsByEmailIgnoreCaseAndTenantId(@Param("email") String email, @Param("tenantId") String tenantId);

    /**
     * Kiểm tra email toàn hệ thống, không phân biệt hoa/thường.
     */
    @Query(value = "SELECT CASE WHEN COUNT(*) > 0 THEN true ELSE false END FROM users WHERE LOWER(email) = LOWER(:email)", nativeQuery = true)
    boolean existsByEmailIgnoreCase(@Param("email") String email);

    /**
     * Tìm tài khoản Admin đầu tiên thuộc tenantId — dùng để Staff xác định owner
     * cha.
     * Trả về admin của cùng tenant khi Staff thực hiện các thao tác có scope.
     */
    @Query(value = "SELECT u.* FROM users u " +
            "JOIN user_roles ur ON u.id = ur.user_id " +
            "JOIN roles r ON ur.role_id = r.id " +
            "WHERE u.tenant_id = :tenantId AND r.name = 'ROLE_ADMIN' " +
            "ORDER BY u.created_at ASC LIMIT 1", nativeQuery = true)
    Optional<User> findFirstAdminByTenantId(@Param("tenantId") String tenantId);
}
