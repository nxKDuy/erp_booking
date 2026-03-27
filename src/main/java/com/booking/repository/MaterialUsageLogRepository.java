package com.booking.repository;

import com.booking.entity.MaterialUsageLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository cho MaterialUsageLog entity
 */
@Repository
public interface MaterialUsageLogRepository extends JpaRepository<MaterialUsageLog, UUID> {

    /**
     * Tìm log trừ vật tư theo booking
     */
    List<MaterialUsageLog> findByBooking_Id(UUID bookingId);

    /**
     * Tìm log theo booking và trạng thái
     */
    List<MaterialUsageLog> findByBooking_IdAndStatus(UUID bookingId, String status);

    /**
     * Tìm tất cả log PENDING_CONFIRM của một owner
     */
    List<MaterialUsageLog> findByOwner_IdAndStatusOrderByCreatedAtDesc(UUID ownerId, String status);

    /**
     * Tìm tất cả log của một owner
     */
    List<MaterialUsageLog> findByOwner_IdOrderByCreatedAtDesc(UUID ownerId);
}
