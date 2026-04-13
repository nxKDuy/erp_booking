package com.booking.controller;

import com.booking.entity.Material;
import com.booking.entity.SystemLog;
import com.booking.entity.MaterialUsageLog;
import com.booking.service.MaterialService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * REST Controller xử lý các API liên quan đến Vật tư (Material)
 *
 * Base URL: /api/materials
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@RestController
@RequestMapping("/api/materials")
@CrossOrigin(origins = "*")
public class MaterialController {

    private static final Logger logger = LoggerFactory.getLogger(MaterialController.class);

    private final MaterialService materialService;

    @Autowired
    public MaterialController(MaterialService materialService) {
        this.materialService = materialService;
    }

    // ===================================================================
    // CRUD Vật tư
    // ===================================================================

    /**
     * GET /api/materials - Lấy tất cả vật tư (có thể lọc theo categoryId)
     */
    @GetMapping
    public ResponseEntity<List<Material>> getAllMaterials(
            @RequestParam(value = "categoryId", required = false) String categoryId) {
        if (categoryId != null && !categoryId.isBlank()) {
            return ResponseEntity.ok(materialService.getMaterialsByCategory(UUID.fromString(categoryId)));
        }
        return ResponseEntity.ok(materialService.getAllMaterials());
    }

    /**
     * GET /api/materials/{id} - Lấy chi tiết vật tư
     */
    @GetMapping("/{id}")
    public ResponseEntity<?> getMaterialById(@PathVariable String id) {
        try {
            UUID uuid = UUID.fromString(id);
            Material material = materialService.getMaterialById(uuid);
            return ResponseEntity.ok(material);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error("ID không hợp lệ"));
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * GET /api/materials/resource-type/{typeId} - Lấy vật tư theo loại tài nguyên
     */
    @GetMapping("/resource-type/{typeId}")
    public ResponseEntity<?> getMaterialsByResourceType(@PathVariable String typeId) {
        try {
            UUID uuid = UUID.fromString(typeId);
            return ResponseEntity.ok(materialService.getMaterialsByResourceType(uuid));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error("ID không hợp lệ"));
        }
    }

    /**
     * GET /api/materials/preview/resource/{resourceId} - Xem trước vật tư áp dụng
     * theo resource
     */
    @GetMapping("/preview/resource/{resourceId}")
    public ResponseEntity<?> getMaterialPreviewByResource(@PathVariable String resourceId) {
        try {
            UUID uuid = UUID.fromString(resourceId);
            return ResponseEntity.ok(materialService.getMaterialPreviewByResource(uuid));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error("ID không hợp lệ"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(error(e.getMessage()));
        }
    }

    /**
     * POST /api/materials - Tạo vật tư mới.
     * resourceTypeId là tùy chọn: nếu bỏ trống, vật tư là "độc lập" (không gắn với
     * loại tài nguyên nào).
     */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createMaterial(@RequestBody Map<String, Object> body) {
        try {
            Material material = buildMaterialFromBody(body);

            String resourceTypeId = (String) body.get("resourceTypeId");
            UUID rtId = (resourceTypeId != null && !resourceTypeId.isBlank())
                    ? UUID.fromString(resourceTypeId)
                    : null;

            String catId = (String) body.get("materialCategoryId");
            UUID categoryId = (catId != null && !catId.isBlank()) ? UUID.fromString(catId) : null;

            Material saved = materialService.createMaterial(material, rtId, categoryId);
            return ResponseEntity.status(HttpStatus.CREATED).body(saved);
        } catch (Exception e) {
            logger.error("Lỗi tạo vật tư: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().body(error(e.getMessage()));
        }
    }

    /**
     * PUT /api/materials/{id} - Cập nhật vật tư
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateMaterial(@PathVariable String id, @RequestBody Map<String, Object> body) {
        try {
            UUID uuid = UUID.fromString(id);
            Material materialData = buildMaterialFromBody(body);

            boolean hasResourceTypeId = body.containsKey("resourceTypeId");
            String resourceTypeId = (String) body.get("resourceTypeId");
            UUID rtId = (hasResourceTypeId && resourceTypeId != null && !resourceTypeId.isBlank())
                    ? UUID.fromString(resourceTypeId)
                    : null;

            boolean hasCategoryId = body.containsKey("materialCategoryId");
            String catId = (String) body.get("materialCategoryId");
            UUID categoryId = (hasCategoryId && catId != null && !catId.isBlank()) ? UUID.fromString(catId) : null;

            Material updated = materialService.updateMaterial(
                    uuid,
                    materialData,
                    rtId,
                    hasResourceTypeId,
                    categoryId,
                    hasCategoryId);
            return ResponseEntity.ok(updated);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error("ID không hợp lệ"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(error(e.getMessage()));
        }
    }

    /**
     * DELETE /api/materials/{id} - Xóa vật tư
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteMaterial(@PathVariable String id) {
        try {
            UUID uuid = UUID.fromString(id);
            materialService.deleteMaterial(uuid);
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * POST /api/materials/{id}/image - Upload ảnh vật tư
     */
    @PostMapping(path = "/{id}/image", consumes = { "multipart/form-data" })
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> uploadMaterialImage(
            @PathVariable String id,
            @RequestParam("file") MultipartFile file) {
        try {
            UUID uuid = UUID.fromString(id);
            Material material = materialService.uploadMaterialImage(uuid, file);
            return ResponseEntity.ok(material);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error("ID không hợp lệ"));
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(error(e.getMessage()));
        }
    }

    // ===================================================================
    // Material Usage / Confirmation
    // ===================================================================

    /**
     * GET /api/materials/usage/{bookingId} - Log trừ vật tư theo booking
     */
    @GetMapping("/usage/{bookingId}")
    public ResponseEntity<?> getUsageLogsByBooking(@PathVariable String bookingId) {
        try {
            UUID uuid = UUID.fromString(bookingId);
            return ResponseEntity.ok(materialService.getUsageLogsByBooking(uuid));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error("ID không hợp lệ"));
        }
    }

    /**
     * GET /api/materials/pending - Danh sách vật tư chờ xác nhận
     */
    @GetMapping("/pending")
    public ResponseEntity<List<MaterialUsageLog>> getPendingConfirmations() {
        return ResponseEntity.ok(materialService.getPendingConfirmations());
    }

    /**
     * GET /api/materials/history - Lịch sử thay đổi vật tư
     */
    @GetMapping("/history")
    public ResponseEntity<List<SystemLog>> getMaterialHistory(
            @RequestParam(value = "limit", required = false, defaultValue = "200") int limit) {
        return ResponseEntity.ok(materialService.getMaterialHistory(limit));
    }

    /**
     * PUT /api/materials/usage/{logId}/confirm - Xác nhận trừ vật tư
     */
    @PutMapping("/usage/{logId}/confirm")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> confirmUsage(@PathVariable String logId) {
        try {
            UUID uuid = UUID.fromString(logId);
            MaterialUsageLog log = materialService.confirmUsage(uuid);
            return ResponseEntity.ok(log);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error("ID không hợp lệ"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(error(e.getMessage()));
        }
    }

    /**
     * PUT /api/materials/usage/{logId}/skip - Bỏ qua vật tư (khách không sử dụng)
     */
    @PutMapping("/usage/{logId}/skip")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> skipUsage(@PathVariable String logId) {
        try {
            UUID uuid = UUID.fromString(logId);
            MaterialUsageLog log = materialService.skipUsage(uuid);
            return ResponseEntity.ok(log);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(error("ID không hợp lệ"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(error(e.getMessage()));
        }
    }

    // ===================================================================
    // Helper
    // ===================================================================

    private record ErrorResponse(String message) {
    }

    /**
     * Chuyển request body thành đối tượng Material (không bao gồm quan hệ
     * resourceType/category)
     */
    private Material buildMaterialFromBody(Map<String, Object> body) {
        Material m = new Material();
        if (body.get("name") != null)
            m.setName((String) body.get("name"));
        if (body.get("unit") != null)
            m.setUnit((String) body.get("unit"));
        if (body.get("quantityPerBooking") != null)
            m.setQuantityPerBooking(((Number) body.get("quantityPerBooking")).intValue());
        if (body.get("stockQuantity") != null)
            m.setStockQuantity(((Number) body.get("stockQuantity")).intValue());
        if (body.get("unitPrice") != null)
            m.setUnitPrice(new java.math.BigDecimal(body.get("unitPrice").toString()));
        if (body.get("imageUrl") != null)
            m.setImageUrl((String) body.get("imageUrl"));
        if (body.get("deductionMode") != null)
            m.setDeductionMode((String) body.get("deductionMode"));
        if (body.get("status") != null)
            m.setStatus((String) body.get("status"));
        return m;
    }

    private ErrorResponse error(String message) {
        return new ErrorResponse(message);
    }
}
