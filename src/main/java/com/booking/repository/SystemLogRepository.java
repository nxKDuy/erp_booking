package com.booking.repository;

import com.booking.entity.SystemLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface SystemLogRepository extends JpaRepository<SystemLog, UUID> {

    List<SystemLog> findByType(String type);

    List<SystemLog> findByEvent(String event);

    List<SystemLog> findByBookingId(UUID bookingId);

    List<SystemLog> findAllByOrderByCreatedAtDesc();

    List<SystemLog> findByTypeOrderByCreatedAtDesc(String type);

    // === Owner-scoped queries ===
    List<SystemLog> findByOwner_IdOrderByCreatedAtDesc(UUID ownerId);

    List<SystemLog> findByTypeAndOwner_IdOrderByCreatedAtDesc(String type, UUID ownerId);
}
