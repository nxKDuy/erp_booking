package com.booking.controller;

import com.booking.entity.Material;
import com.booking.entity.MaterialUsageLog;
import com.booking.service.MaterialService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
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
     * GET /api/materials - Lấy tất cả vật tư
     */
    @GetMapping
    public ResponseEntity<List<Material>> getAllMaterials() {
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
     * GET /api/materials/preview/resource/{resourceId} - Xem trước vật tư áp dụng theo resource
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
     * POST /api/materials - Tạo vật tư mới
     *
     * Body: { name, unit, quantityPerBooking, stockQuantity, unitPrice,
     * deductionMode, resourceTypeId }
     */
    @PostMapping
    public ResponseEntity<?> createMaterial(@RequestBody Map<String, Object> body) {
        try {
            String resourceTypeId = (String) body.get("resourceTypeId");
            if (resourceTypeId == null || resourceTypeId.isEmpty()) {
                return ResponseEntity.badRequest().body(error("resourceTypeId là bắt buộc"));
            }

            Material material = new Material();
            material.setName((String) body.get("name"));
            material.setUnit((String) body.get("unit"));

            if (body.get("quantityPerBooking") != null) {
                material.setQuantityPerBooking(((Number) body.get("quantityPerBooking")).intValue());
            }
            if (body.get("stockQuantity") != null) {
                material.setStockQuantity(((Number) body.get("stockQuantity")).intValue());
            }
            if (body.get("unitPrice") != null) {
                material.setUnitPrice(new java.math.BigDecimal(body.get("unitPrice").toString()));
            }
            if (body.get("imageUrl") != null) {
                material.setImageUrl((String) body.get("imageUrl"));
            }
            if (body.get("deductionMode") != null) {
                material.setDeductionMode((String) body.get("deductionMode"));
            }
            if (body.get("status") != null) {
                material.setStatus((String) body.get("status"));
            }

            Material saved = materialService.createMaterial(material, UUID.fromString(resourceTypeId));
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
    public ResponseEntity<?> updateMaterial(@PathVariable String id, @RequestBody Map<String, Object> body) {
        try {
            UUID uuid = UUID.fromString(id);

            Material materialData = new Material();
            if (body.get("name") != null)
                materialData.setName((String) body.get("name"));
            if (body.get("unit") != null)
                materialData.setUnit((String) body.get("unit"));
            if (body.get("quantityPerBooking") != null) {
                materialData.setQuantityPerBooking(((Number) body.get("quantityPerBooking")).intValue());
            }
            if (body.get("stockQuantity") != null) {
                materialData.setStockQuantity(((Number) body.get("stockQuantity")).intValue());
            }
            if (body.get("unitPrice") != null) {
                materialData.setUnitPrice(new java.math.BigDecimal(body.get("unitPrice").toString()));
            }
            if (body.get("imageUrl") != null) {
                materialData.setImageUrl((String) body.get("imageUrl"));
            }
            if (body.get("deductionMode") != null) {
                materialData.setDeductionMode((String) body.get("deductionMode"));
            }
            if (body.get("status") != null) {
                materialData.setStatus((String) body.get("status"));
            }

            Material updated = materialService.updateMaterial(uuid, materialData);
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
     * PUT /api/materials/usage/{logId}/confirm - Xác nhận trừ vật tư
     */
    @PutMapping("/usage/{logId}/confirm")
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

    private ErrorResponse error(String message) {
        return new ErrorResponse(message);
    }
}
