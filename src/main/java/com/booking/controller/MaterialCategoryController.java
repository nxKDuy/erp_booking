package com.booking.controller;

import com.booking.entity.MaterialCategory;
import com.booking.entity.User;
import com.booking.repository.MaterialCategoryRepository;
import com.booking.service.OwnerScopeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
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
        return repo.findById(UUID.fromString(id))
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody MaterialCategory body) {
        try {
            body.setOwner(ownerScopeService.getScopedOwner());
            if (body.getColor() == null || body.getColor().isBlank()) body.setColor("#1677ff");
            MaterialCategory saved = repo.save(body);
            return ResponseEntity.ok(saved);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable String id, @RequestBody MaterialCategory body) {
        try {
            MaterialCategory existing = repo.findById(UUID.fromString(id))
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy loại vật tư: " + id));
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
    public ResponseEntity<?> delete(@PathVariable String id) {
        try {
            repo.deleteById(UUID.fromString(id));
            return ResponseEntity.ok().build();
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
