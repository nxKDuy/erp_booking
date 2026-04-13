package com.booking.controller;

import com.booking.entity.ResourceType;
import com.booking.repository.ResourceTypeRepository;
import com.booking.service.OwnerScopeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Controller quản lý loại tài nguyên (Metadata-driven)
 * Tất cả dữ liệu được scope theo owner
 */
@RestController
@RequestMapping("/api/resource-types")
public class ResourceTypeController {

    @Autowired
    private ResourceTypeRepository resourceTypeRepository;

    @Autowired
    private OwnerScopeService ownerScopeService;

    /**
     * Lấy danh sách loại tài nguyên của user hiện tại
     */
    @GetMapping
    public ResponseEntity<List<ResourceType>> getAll() {
        List<ResourceType> types = resourceTypeRepository.findByStatusAndOwner_Id("ACTIVE",
                ownerScopeService.getScopedOwnerId());
        return ResponseEntity.ok(types);
    }

    /**
     * Lấy loại tài nguyên theo ID
     */
    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable UUID id) {
        return resourceTypeRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Lấy loại tài nguyên theo code (scope theo owner)
     */
    @GetMapping("/code/{code}")
    public ResponseEntity<?> getByCode(@PathVariable String code) {
        return resourceTypeRepository.findByCodeAndOwner_Id(code, ownerScopeService.getScopedOwnerId())
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Tạo loại tài nguyên mới (gán owner)
     */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody ResourceType resourceType) {
        if (resourceTypeRepository.existsByCodeAndOwner_Id(resourceType.getCode(),
                ownerScopeService.getScopedOwnerId())) {
            Map<String, String> error = new HashMap<>();
            error.put("message", "Mã loại tài nguyên đã tồn tại");
            return ResponseEntity.badRequest().body(error);
        }

        resourceType.setOwner(ownerScopeService.getScopedOwner());
        ResourceType saved = resourceTypeRepository.save(resourceType);
        return ResponseEntity.ok(saved);
    }

    /**
     * Cập nhật loại tài nguyên
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable UUID id, @RequestBody ResourceType resourceType) {
        return resourceTypeRepository.findById(id)
                .map(existing -> {
                    existing.setName(resourceType.getName());
                    existing.setDescription(resourceType.getDescription());
                    existing.setDomainGroup(resourceType.getDomainGroup());
                    existing.setModuleCode(resourceType.getModuleCode());
                    existing.setIcon(resourceType.getIcon());
                    existing.setColor(resourceType.getColor());
                    existing.setAttributeSchema(resourceType.getAttributeSchema());
                    existing.setCustomUnitPresets(resourceType.getCustomUnitPresets());
                    existing.setDefaultPricingStrategy(resourceType.getDefaultPricingStrategy());
                    existing.setStatus(resourceType.getStatus());
                    return ResponseEntity.ok(resourceTypeRepository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Xóa loại tài nguyên (soft delete)
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable UUID id) {
        return resourceTypeRepository.findById(id)
                .map(existing -> {
                    existing.setStatus("INACTIVE");
                    resourceTypeRepository.save(existing);
                    Map<String, String> response = new HashMap<>();
                    response.put("message", "Đã xóa loại tài nguyên");
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }
}
