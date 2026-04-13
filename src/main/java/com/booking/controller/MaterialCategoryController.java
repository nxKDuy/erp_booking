package com.booking.controller;

import com.booking.entity.MaterialCategory;
import com.booking.repository.MaterialCategoryRepository;
import com.booking.service.OwnerScopeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * REST Controller cho Loại vật tư (MaterialCategory).
 * Base URL: /api/material-categories
 */
@RestController
@RequestMapping("/api/material-categories")
@CrossOrigin(origins = "*")
public class MaterialCategoryController {

    private final MaterialCategoryRepository repo;
    private final OwnerScopeService ownerScopeService;

    @Autowired
    public MaterialCategoryController(MaterialCategoryRepository repo, OwnerScopeService ownerScopeService) {
        this.repo = repo;
        this.ownerScopeService = ownerScopeService;
    }

    @GetMapping
    public ResponseEntity<List<MaterialCategory>> getAll() {
        UUID ownerId = ownerScopeService.getScopedOwnerId();
        return ResponseEntity.ok(repo.findByOwner_IdOrderBySortOrderAscNameAsc(ownerId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable String id) {
        try {
            MaterialCategory category = requireOwnedCategory(UUID.fromString(id));
            return ResponseEntity.ok(category);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody MaterialCategory body) {
        try {
            body.setOwner(ownerScopeService.getScopedOwner());
            if (body.getColor() == null || body.getColor().isBlank())
                body.setColor("#1677ff");
            MaterialCategory saved = repo.save(body);
            return ResponseEntity.ok(saved);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable String id, @RequestBody MaterialCategory body) {
        try {
            MaterialCategory existing = requireOwnedCategory(UUID.fromString(id));
            existing.setName(body.getName());
            existing.setDescription(body.getDescription());
            existing.setColor(body.getColor() != null ? body.getColor() : "#1677ff");
            existing.setIcon(body.getIcon() != null ? body.getIcon() : "");
            existing.setSortOrder(body.getSortOrder());
            return ResponseEntity.ok(repo.save(existing));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable String id) {
        try {
            MaterialCategory existing = requireOwnedCategory(UUID.fromString(id));
            repo.delete(existing);
            return ResponseEntity.ok().build();
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    private MaterialCategory requireOwnedCategory(UUID categoryId) {
        MaterialCategory category = repo.findById(categoryId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy loại vật tư: " + categoryId));
        UUID ownerId = category.getOwner() != null ? category.getOwner().getId() : null;
        if (ownerId == null || !ownerId.equals(ownerScopeService.getScopedOwnerId())) {
            throw new RuntimeException("Bạn không có quyền truy cập loại vật tư này");
        }
        return category;
    }
}
