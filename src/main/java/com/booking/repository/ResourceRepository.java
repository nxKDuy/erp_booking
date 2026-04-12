package com.booking.repository;

import com.booking.entity.Resource;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository để truy vấn dữ liệu Resource từ database
 * 
 * Spring Data JPA tự động implement các method CRUD cơ bản:
 * - save(), findById(), findAll(), delete()...
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Repository
public interface ResourceRepository extends JpaRepository<Resource, UUID> {

    /**
     * Tìm tất cả tài nguyên theo loại
     * 
     * @param type Loại tài nguyên (FOOTBALL_FIELD, HOTEL_ROOM...)
     * @return Danh sách tài nguyên
     */
    List<Resource> findByType(String type);

    /**
     * Tìm tài nguyên theo trạng thái
     * 
     * @param status Trạng thái (ACTIVE, INACTIVE, MAINTENANCE)
     * @return Danh sách tài nguyên
     */
    List<Resource> findByStatus(String status);

    /**
     * Tìm tài nguyên theo loại và trạng thái
     * 
     * @param type   Loại tài nguyên
     * @param status Trạng thái
     * @return Danh sách tài nguyên
     */
    List<Resource> findByTypeAndStatus(String type, String status);

    /**
     * Tìm tài nguyên có tên chứa keyword (không phân biệt hoa thường)
     * 
     * @param keyword Từ khóa tìm kiếm
     * @return Danh sách tài nguyên
     */
    @Query("SELECT r FROM Resource r WHERE LOWER(r.name) LIKE LOWER(CONCAT('%', :keyword, '%'))")
    List<Resource> searchByName(@Param("keyword") String keyword);

    /**
     * Đếm số lượng tài nguyên theo loại
     * 
     * @param type Loại tài nguyên
     * @return Số lượng
     */
    long countByType(String type);

    // === Owner-scoped queries ===
    List<Resource> findByOwner_Id(UUID ownerId);

    List<Resource> findByTypeAndOwner_Id(String type, UUID ownerId);

    @Query("SELECT r FROM Resource r WHERE LOWER(r.name) LIKE LOWER(CONCAT('%', :keyword, '%')) AND r.owner.id = :ownerId")
    List<Resource> searchByNameAndOwner(@Param("keyword") String keyword, @Param("ownerId") UUID ownerId);

    /**
     * Khóa ghi trên 1 resource để serialize các thao tác nhạy cảm
     * (booking/payment).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM Resource r WHERE r.id = :id")
    java.util.Optional<Resource> findByIdForUpdate(@Param("id") UUID id);
}
