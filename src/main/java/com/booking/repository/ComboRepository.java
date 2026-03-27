package com.booking.repository;

import com.booking.entity.Combo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ComboRepository extends JpaRepository<Combo, UUID> {

    List<Combo> findByStatus(String status);

    List<Combo> findAllByOrderByCreatedAtDesc();

    // === Owner-scoped queries ===
    List<Combo> findByOwner_IdOrderByCreatedAtDesc(UUID ownerId);

    List<Combo> findByStatusAndOwner_Id(String status, UUID ownerId);

    Optional<Combo> findByIdAndOwner_Id(UUID id, UUID ownerId);
}
