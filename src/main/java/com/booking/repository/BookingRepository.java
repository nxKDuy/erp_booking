package com.booking.repository;

import com.booking.entity.Booking;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Repository để truy vấn dữ liệu Booking từ database
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Repository
public interface BookingRepository extends JpaRepository<Booking, UUID> {

        /**
         * Tìm tất cả booking theo resource ID
         * 
         * @param resourceId ID của tài nguyên
         * @return Danh sách booking
         */
        List<Booking> findByResource_Id(UUID resourceId);

        /**
         * Tìm booking theo trạng thái
         * 
         * @param status Trạng thái booking
         * @return Danh sách booking
         */
        List<Booking> findByStatus(String status);

        /**
         * Tìm booking theo email khách hàng
         * 
         * @param email Email khách hàng
         * @return Danh sách booking
         */
        List<Booking> findByCustomerEmail(String email);

        /**
         * Tìm booking theo mã giao dịch thanh toán merchant
         */
        Optional<Booking> findByPaymentTxnRef(String paymentTxnRef);

        /**
         * Kiểm tra xem một tài nguyên có bị trùng lịch không
         * 
         * @param resourceId ID tài nguyên
         * @param startTime  Thời gian bắt đầu
         * @param endTime    Thời gian kết thúc
         * @return Danh sách booking bị trùng
         */
        @Query("SELECT b FROM Booking b WHERE b.resource.id = :resourceId " +
                        "AND b.status != 'CANCELLED' " +
                        "AND ((b.startTime < :endTime AND b.endTime > :startTime))")
        List<Booking> findConflictingBookings(
                        @Param("resourceId") UUID resourceId,
                        @Param("startTime") LocalDateTime startTime,
                        @Param("endTime") LocalDateTime endTime);

        // === Owner-scoped queries ===
        List<Booking> findByOwner_IdOrderByCreatedAtDesc(UUID ownerId);

        List<Booking> findByOwner_IdAndCustomerEmail(UUID ownerId, String email);

        List<Booking> findByResource_IdAndOwner_Id(UUID resourceId, UUID ownerId);

        /**
         * Đếm số booking đang active (PENDING hoặc CONFIRMED) cho một resource
         * Dùng cho InventoryObserver để xác định tải hiện tại của resource
         *
         * @param resourceId ID tài nguyên
         * @return Số booking active
         */
        @Query("SELECT COUNT(b) FROM Booking b WHERE b.resource.id = :resourceId " +
                        "AND b.status NOT IN ('CANCELLED', 'COMPLETED')")
        long countActiveBookings(@Param("resourceId") UUID resourceId);

        /**
         * Đếm số booking trùng thời gian (active) cho một resource
         * Dùng để xác định resource có đang bị chiếm dụng trong khoảng thời gian
         *
         * @param resourceId ID tài nguyên
         * @param startTime  Thời gian bắt đầu
         * @param endTime    Thời gian kết thúc
         * @return Số booking trùng thời gian
         */
        @Query("SELECT COUNT(b) FROM Booking b WHERE b.resource.id = :resourceId " +
                        "AND b.status NOT IN ('CANCELLED', 'COMPLETED') " +
                        "AND b.startTime < :endTime AND b.endTime > :startTime")
        long countOverlappingBookings(
                        @Param("resourceId") UUID resourceId,
                        @Param("startTime") LocalDateTime startTime,
                        @Param("endTime") LocalDateTime endTime);

        /**
         * Tìm booking trong khoảng thời gian
         * 
         * @param startDate Ngày bắt đầu
         * @param endDate   Ngày kết thúc
         * @return Danh sách booking
         */
        @Query("SELECT b FROM Booking b WHERE b.startTime >= :startDate AND b.endTime <= :endDate")
        List<Booking> findBookingsBetween(
                        @Param("startDate") LocalDateTime startDate,
                        @Param("endDate") LocalDateTime endDate);

        /**
         * Khóa booking khi xử lý thanh toán để tránh cập nhật đồng thời gây cộng tiền 2
         * lần.
         */
        @Lock(LockModeType.PESSIMISTIC_WRITE)
        @Query("SELECT b FROM Booking b WHERE b.id = :id")
        Optional<Booking> findByIdForUpdate(@Param("id") UUID id);
}
