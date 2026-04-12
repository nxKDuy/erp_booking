package com.booking.repository;

import com.booking.entity.Material;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

/**
 * Repository cho Material entity
 */
@Repository
public interface MaterialRepository extends JpaRepository<Material, UUID> {

    /**
     * Tìm vật tư theo loại tài nguyên và chủ sở hữu
     */
    List<Material> findByResourceType_IdAndOwner_Id(UUID resourceTypeId, UUID ownerId);

    /**
     * Tìm tất cả vật tư của một chủ sở hữu
     */
    List<Material> findByOwner_IdOrderByCreatedAtDesc(UUID ownerId);

    /**
     * Tìm vật tư ACTIVE theo loại tài nguyên và chủ sở hữu
     */
    List<Material> findByResourceType_IdAndStatusAndOwner_Id(UUID resourceTypeId, String status, UUID ownerId);

    java.util.Optional<Material> findByIdAndOwner_Id(UUID id, UUID ownerId);
}
