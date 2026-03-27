package com.booking.service;

import com.booking.entity.*;
import com.booking.repository.MaterialRepository;
import com.booking.repository.MaterialUsageLogRepository;
import com.booking.repository.ResourceRepository;
import com.booking.repository.ResourceTypeRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;

/**
 * Service xử lý business logic cho Vật tư (Material)
 *
 * Chức năng:
 * - CRUD vật tư gắn với ResourceType
 * - Xác nhận / bỏ qua vật tư CONFIRM_REQUIRED
 * - Xem log trừ vật tư theo booking
 * - Xem danh sách chờ xác nhận
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Service
@Transactional
public class MaterialService {

    private static final Logger logger = LoggerFactory.getLogger(MaterialService.class);

    private final MaterialRepository materialRepository;
    private final MaterialUsageLogRepository usageLogRepository;
    private final ResourceTypeRepository resourceTypeRepository;
    private final ResourceRepository resourceRepository;
    private final OwnerScopeService ownerScopeService;

    @Value("${app.upload.dir:uploads/resources}")
    private String uploadDir;

    @Autowired
    public MaterialService(MaterialRepository materialRepository,
            MaterialUsageLogRepository usageLogRepository,
            ResourceTypeRepository resourceTypeRepository,
            ResourceRepository resourceRepository,
            OwnerScopeService ownerScopeService) {
        this.materialRepository = materialRepository;
        this.usageLogRepository = usageLogRepository;
        this.resourceTypeRepository = resourceTypeRepository;
        this.resourceRepository = resourceRepository;
        this.ownerScopeService = ownerScopeService;
    }

    /**
     * Xem trước vật tư sẽ dùng cho 1 resource trong booking.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getMaterialPreviewByResource(UUID resourceId) {
        Resource resource = getOwnedResource(resourceId);
        List<Material> materials = findActiveMaterialsForResourceType(resource.getType());

        List<Map<String, Object>> result = new ArrayList<>();
        for (Material material : materials) {
            int requiredQty = Math.max(1, material.getQuantityPerBooking());
            int stockQty = Math.max(0, material.getStockQuantity());
            BigDecimal estimatedCost = material.getUnitPrice() == null
                    ? BigDecimal.ZERO
                    : material.getUnitPrice().multiply(BigDecimal.valueOf(requiredQty));

            Map<String, Object> item = new HashMap<>();
            item.put("materialId", material.getId());
            item.put("name", material.getName());
            item.put("unit", material.getUnit());
            item.put("quantityPerBooking", requiredQty);
            item.put("stockQuantity", stockQty);
            item.put("deductionMode", material.getDeductionMode());
            item.put("status", material.getStatus());
            item.put("sufficientStock", stockQty >= requiredQty);
            item.put("estimatedCost", estimatedCost);
            result.add(item);
        }
        return result;
    }

    /**
     * Validate tồn kho vật tư AUTO_DEDUCT trước khi tạo booking.
     */
    @Transactional(readOnly = true)
    public void validateMaterialStockForBooking(Resource resource) {
        validateMaterialStockForBooking(resource, null);
    }

    @Transactional(readOnly = true)
    public void validateMaterialStockForBooking(Resource resource, Map<String, Object> moduleContext) {
        if (resource == null || resource.getType() == null || resource.getType().isBlank()) {
            return;
        }

        List<Material> materials = findActiveMaterialsForResourceType(resource.getType());
        Map<UUID, Integer> quantityOverrides = extractMaterialQuantityOverrides(moduleContext);
        List<String> insufficientItems = new ArrayList<>();

        for (Material material : materials) {
            if (!"AUTO_DEDUCT".equals(material.getDeductionMode())) {
                continue;
            }
            int requiredQty = resolveRequiredQuantity(material, quantityOverrides);
            if (requiredQty <= 0) {
                continue;
            }
            int stockQty = Math.max(0, material.getStockQuantity());
            if (stockQty < requiredQty) {
                insufficientItems.add(String.format("%s (cần %d %s, còn %d %s)",
                        material.getName(),
                        requiredQty,
                        material.getUnit(),
                        stockQty,
                        material.getUnit()));
            }
        }

        if (!insufficientItems.isEmpty()) {
            throw new RuntimeException("Không đủ vật tư AUTO_DEDUCT cho booking: " + String.join("; ", insufficientItems));
        }
    }

    @Transactional(readOnly = true)
    public Map<UUID, Integer> extractMaterialQuantityOverrides(Map<String, Object> moduleContext) {
        Map<UUID, Integer> overrides = new HashMap<>();
        if (moduleContext == null || moduleContext.isEmpty()) {
            return overrides;
        }

        Object adjustments = moduleContext.get("materialAdjustments");
        if (!(adjustments instanceof List<?> list)) {
            return overrides;
        }

        for (Object item : list) {
            if (!(item instanceof Map<?, ?> adjustment)) {
                continue;
            }

            UUID materialId = parseUuid(adjustment.get("materialId"));
            if (materialId == null) {
                continue;
            }

            Integer quantity = parseInt(
                    adjustment.get("quantityPerBooking") != null
                            ? adjustment.get("quantityPerBooking")
                            : adjustment.get("quantity"));
            if (quantity == null) {
                continue;
            }

            overrides.put(materialId, Math.max(0, quantity));
        }

        return overrides;
    }

    public int resolveRequiredQuantity(Material material, Map<UUID, Integer> quantityOverrides) {
        if (material == null) {
            return 0;
        }
        Integer overrideQty = quantityOverrides == null ? null : quantityOverrides.get(material.getId());
        int defaultQty = Math.max(1, material.getQuantityPerBooking());
        return overrideQty == null ? defaultQty : Math.max(0, overrideQty);
    }

    private UUID parseUuid(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return UUID.fromString(String.valueOf(value).trim());
        } catch (Exception ex) {
            return null;
        }
    }

    private Integer parseInt(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number number) {
            return number.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(value).trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private List<Material> findActiveMaterialsForResourceType(String resourceTypeCode) {
        return materialRepository.findByOwner_IdOrderByCreatedAtDesc(ownerScopeService.getScopedOwnerId())
                .stream()
                .filter(material -> "ACTIVE".equals(material.getStatus()))
                .filter(material -> material.getResourceType() != null
                        && resourceTypeCode.equals(material.getResourceType().getCode()))
                .toList();
    }

    private Resource getOwnedResource(UUID resourceId) {
        Resource resource = resourceRepository.findById(resourceId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài nguyên: " + resourceId));

        UUID ownerId = resource.getOwner() != null ? resource.getOwner().getId() : null;
        if (ownerId == null || !ownerId.equals(ownerScopeService.getScopedOwnerId())) {
            throw new RuntimeException("Bạn không có quyền truy cập tài nguyên này");
        }
        return resource;
    }

    // ===================================================================
    // CRUD Material
    // ===================================================================

    /**
     * Lấy tất cả vật tư của user hiện tại
     */
    public List<Material> getAllMaterials() {
        return materialRepository.findByOwner_IdOrderByCreatedAtDesc(ownerScopeService.getScopedOwnerId());
    }

    /**
     * Lấy vật tư theo loại tài nguyên
     */
    public List<Material> getMaterialsByResourceType(UUID resourceTypeId) {
        return materialRepository.findByResourceType_IdAndOwner_Id(
                resourceTypeId, ownerScopeService.getScopedOwnerId());
    }

    /**
     * Lấy vật tư theo ID
     */
    public Material getMaterialById(UUID id) {
        return materialRepository.findById(Objects.requireNonNull(id))
                .orElseThrow(() -> new RuntimeException("Không tìm thấy vật tư với ID: " + id));
    }

    /**
     * Tạo vật tư mới
     */
    public Material createMaterial(Material material, UUID resourceTypeId) {
        ResourceType resourceType = resourceTypeRepository.findById(resourceTypeId)
                .orElseThrow(() -> new RuntimeException(
                        "Không tìm thấy loại tài nguyên với ID: " + resourceTypeId));

        material.setResourceType(resourceType);
        material.setOwner(ownerScopeService.getScopedOwner());
        material.setImageUrl(material.getImageUrl());

        // Validate deduction mode
        if (material.getDeductionMode() == null ||
                (!material.getDeductionMode().equals("AUTO_DEDUCT")
                        && !material.getDeductionMode().equals("CONFIRM_REQUIRED"))) {
            material.setDeductionMode("AUTO_DEDUCT");
        }

        Material saved = materialRepository.save(material);
        logger.info("✅ Đã tạo vật tư '{}' cho resource type '{}' (mode: {})",
                saved.getName(), resourceType.getName(), saved.getDeductionMode());
        return saved;
    }

    /**
     * Cập nhật vật tư
     */
    public Material updateMaterial(UUID id, Material materialData) {
        Material existing = getMaterialById(id);

        if (materialData.getName() != null)
            existing.setName(materialData.getName());
        if (materialData.getUnit() != null)
            existing.setUnit(materialData.getUnit());
        if (materialData.getQuantityPerBooking() > 0)
            existing.setQuantityPerBooking(materialData.getQuantityPerBooking());
        if (materialData.getStockQuantity() >= 0)
            existing.setStockQuantity(materialData.getStockQuantity());
        if (materialData.getUnitPrice() != null)
            existing.setUnitPrice(materialData.getUnitPrice());
        if (materialData.getImageUrl() != null)
            existing.setImageUrl(materialData.getImageUrl());
        if (materialData.getDeductionMode() != null)
            existing.setDeductionMode(materialData.getDeductionMode());
        if (materialData.getStatus() != null)
            existing.setStatus(materialData.getStatus());

        return materialRepository.save(existing);
    }

    /**
     * Xóa vật tư
     */
    public void deleteMaterial(UUID id) {
        Material material = getMaterialById(id);
        materialRepository.delete(material);
        logger.info("Deleted material: {}", id);
    }

    // ===================================================================
    // Material Usage / Confirmation
    // ===================================================================

    /**
     * Lấy log trừ vật tư theo booking
     */
    public List<MaterialUsageLog> getUsageLogsByBooking(UUID bookingId) {
        return usageLogRepository.findByBooking_Id(bookingId);
    }

    /**
     * Lấy danh sách vật tư chờ xác nhận
     */
    public List<MaterialUsageLog> getPendingConfirmations() {
        return usageLogRepository.findByOwner_IdAndStatusOrderByCreatedAtDesc(
                ownerScopeService.getScopedOwnerId(), "PENDING_CONFIRM");
    }

    /**
     * Xác nhận trừ vật tư (CONFIRM_REQUIRED → CONFIRMED)
     * Trừ stock thực tế khi admin xác nhận khách đã sử dụng
     */
    public MaterialUsageLog confirmUsage(UUID logId) {
        MaterialUsageLog log = usageLogRepository.findById(logId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy log vật tư: " + logId));

        if (!"PENDING_CONFIRM".equals(log.getStatus())) {
            throw new RuntimeException("Log vật tư không ở trạng thái chờ xác nhận");
        }

        Material material = log.getMaterial();

        int requiredQty = Math.max(0, log.getQuantityUsed());
        int currentStock = Math.max(0, material.getStockQuantity());
        if (requiredQty > 0) {
            if (currentStock < requiredQty) {
                logger.warn("⚠️ Vật tư '{}' không đủ stock khi xác nhận (cần {}, có {})",
                        material.getName(), requiredQty, currentStock);
            }
            material.setStockQuantity(Math.max(0, currentStock - requiredQty));
            materialRepository.save(material);
        }

        // Cập nhật log
        log.setStatus("CONFIRMED");
        log.setConfirmedBy(ownerScopeService.getCurrentUser().getUsername());
        log.setConfirmedAt(LocalDateTime.now());

        MaterialUsageLog saved = usageLogRepository.save(log);
        logger.info("✅ Đã xác nhận trừ vật tư '{}' -{} {} (booking {})",
                material.getName(), log.getQuantityUsed(), material.getUnit(),
                log.getBooking().getId());

        return saved;
    }

    /**
     * Bỏ qua vật tư (PENDING_CONFIRM → SKIPPED)
     * Khách không sử dụng → không trừ stock
     */
    public MaterialUsageLog skipUsage(UUID logId) {
        MaterialUsageLog log = usageLogRepository.findById(logId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy log vật tư: " + logId));

        if (!"PENDING_CONFIRM".equals(log.getStatus())) {
            throw new RuntimeException("Log vật tư không ở trạng thái chờ xác nhận");
        }

        log.setStatus("SKIPPED");
        log.setConfirmedBy(ownerScopeService.getCurrentUser().getUsername());
        log.setConfirmedAt(LocalDateTime.now());

        MaterialUsageLog saved = usageLogRepository.save(log);
        logger.info("⏭️ Bỏ qua vật tư '{}' (khách không sử dụng) - booking {}",
                log.getMaterial().getName(), log.getBooking().getId());

        return saved;
    }

    /**
     * Upload ảnh đại diện vật tư.
     */
    public Material uploadMaterialImage(UUID id, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new RuntimeException("File ảnh không hợp lệ");
        }

        String contentType = file.getContentType();
        if (contentType == null || !contentType.startsWith("image/")) {
            throw new RuntimeException("Chỉ hỗ trợ file ảnh");
        }

        Material material = getMaterialById(id);

        try {
            String imageUrl = saveMaterialImageFile(id, file);
            material.setImageUrl(imageUrl);
            return materialRepository.save(material);
        } catch (IOException e) {
            throw new RuntimeException("Không thể lưu ảnh vật tư", e);
        }
    }

    private String saveMaterialImageFile(UUID id, MultipartFile file) throws IOException {
        Path baseUploadPath = Paths.get(uploadDir).toAbsolutePath().normalize();
        Path targetDir = baseUploadPath.getParent() != null
                ? baseUploadPath.getParent().resolve("materials")
                : Paths.get("uploads/materials").toAbsolutePath().normalize();

        Files.createDirectories(targetDir);

        String originalName = file.getOriginalFilename() == null ? "image" : file.getOriginalFilename();
        String extension = "";
        int dotIndex = originalName.lastIndexOf('.');
        if (dotIndex >= 0 && dotIndex < originalName.length() - 1) {
            extension = originalName.substring(dotIndex);
        }

        String safeFileName = "material-" + id + "-" + System.currentTimeMillis() + "-" + Math.abs(file.hashCode())
                + extension;
        Path targetPath = targetDir.resolve(safeFileName).normalize();
        Files.copy(file.getInputStream(), targetPath, StandardCopyOption.REPLACE_EXISTING);
        return "/uploads/materials/" + safeFileName;
    }
}
