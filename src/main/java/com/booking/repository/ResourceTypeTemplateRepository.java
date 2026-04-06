package com.booking.repository;

import com.booking.entity.ResourceTypeTemplate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface ResourceTypeTemplateRepository extends JpaRepository<ResourceTypeTemplate, UUID> {

    /** Global templates + personal templates cua owner */
    @Query("SELECT t FROM ResourceTypeTemplate t WHERE t.isGlobal = true OR t.owner.id = :ownerId ORDER BY t.isGlobal DESC, t.name ASC")
    List<ResourceTypeTemplate> findVisibleToOwner(@Param("ownerId") UUID ownerId);

    /** Chi lay global templates */
    List<ResourceTypeTemplate> findByIsGlobalTrue();

    /** Template ca nhan cua mot owner */
    List<ResourceTypeTemplate> findByOwner_IdAndIsGlobalFalse(UUID ownerId);

    /** Kiem tra global template da ton tai theo ten */
    boolean existsByNameAndIsGlobalTrue(String name);
}