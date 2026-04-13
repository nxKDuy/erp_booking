package com.booking.controller;

import com.booking.entity.ResourceTypeTemplate;
import com.booking.repository.ResourceTypeTemplateRepository;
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
 * API quan ly template loai tai nguyen.
 *
 * GET /api/type-templates - lay tat ca (global + ca nhan cua user hien tai)
 * POST /api/type-templates - tao template ca nhan moi
 * PUT /api/type-templates/{id} - chinh sua template ca nhan (chi owner)
 * DELETE /api/type-templates/{id} - xoa template ca nhan (chi owner)
 */
@RestController
@RequestMapping("/api/type-templates")
public class ResourceTypeTemplateController {

    @Autowired
    private ResourceTypeTemplateRepository templateRepository;

    @Autowired
    private OwnerScopeService ownerScopeService;

    @GetMapping
    public ResponseEntity<List<ResourceTypeTemplate>> getAll() {
        UUID ownerId = ownerScopeService.getScopedOwnerId();
        List<ResourceTypeTemplate> list = templateRepository.findVisibleToOwner(ownerId);
        return ResponseEntity.ok(list);
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody ResourceTypeTemplate template) {
        template.setGlobal(false);
        template.setOwner(ownerScopeService.getScopedOwner());
        ResourceTypeTemplate saved = templateRepository.save(template);
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable UUID id, @RequestBody ResourceTypeTemplate body) {
        return templateRepository.findById(id)
                .map(existing -> {
                    UUID ownerId = ownerScopeService.getScopedOwnerId();
                    if (existing.isGlobal() || !existing.getOwner().getId().equals(ownerId)) {
                        Map<String, String> err = new HashMap<>();
                        err.put("message", "Khong co quyen chinh sua template nay");
                        return ResponseEntity.status(403).body((Object) err);
                    }
                    existing.setName(body.getName());
                    existing.setDescription(body.getDescription());
                    existing.setModuleCode(body.getModuleCode());
                    existing.setDomainGroup(body.getDomainGroup());
                    existing.setIcon(body.getIcon());
                    existing.setColor(body.getColor());
                    existing.setDefaultPricingStrategy(body.getDefaultPricingStrategy());
                    existing.setAttributeSchema(body.getAttributeSchema());
                    return ResponseEntity.ok((Object) templateRepository.save(existing));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable UUID id) {
        return templateRepository.findById(id)
                .map(existing -> {
                    UUID ownerId = ownerScopeService.getScopedOwnerId();
                    Map<String, String> response = new HashMap<>();
                    if (existing.isGlobal() || !existing.getOwner().getId().equals(ownerId)) {
                        response.put("message", "Khong co quyen xoa template nay");
                        return ResponseEntity.status(403).body(response);
                    }
                    templateRepository.delete(existing);
                    response.put("message", "Da xoa template");
                    return ResponseEntity.ok(response);
                })
                .orElse(ResponseEntity.notFound().build());
    }
}