package com.booking.repository;

import com.booking.entity.ResourceType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface ResourceTypeRepository extends JpaRepository<ResourceType, UUID> {

    Optional<ResourceType> findByCode(String code);

    List<ResourceType> findByStatus(String status);

    boolean existsByCode(String code);

    // === Owner-scoped queries ===
    List<ResourceType> findByStatusAndOwner_Id(String status, UUID ownerId);

    Optional<ResourceType> findByCodeAndOwner_Id(String code, UUID ownerId);

    boolean existsByCodeAndOwner_Id(String code, UUID ownerId);
}
