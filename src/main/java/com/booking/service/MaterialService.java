package com.booking.service;

import com.booking.entity.*;
import com.booking.repository.MaterialCategoryRepository;
import com.booking.repository.MaterialRepository;
import com.booking.repository.MaterialUsageLogRepository;
import com.booking.repository.ResourceRepository;
import com.booking.repository.ResourceTypeRepository;
import com.booking.repository.SystemLogRepository;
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
import java.util.LinkedHashMap;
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
    private final MaterialCategoryRepository materialCategoryRepository;
    private final SystemLogRepository systemLogRepository;

    @Value("${app.upload.dir:uploads/resources}")
    private String uploadDir;

    @Autowired
    public MaterialService(MaterialRepository materialRepository,
            MaterialUsageLogRepository usageLogRepository,
            ResourceTypeRepository resourceTypeRepository,
            ResourceRepository resourceRepository,
            OwnerScopeService ownerScopeService,
            MaterialCategoryRepository materialCategoryRepository,
            SystemLogRepository systemLogRepository) {
        this.materialRepository = materialRepository;
        this.usageLogRepository = usageLogRepository;
        this.resourceTypeRepository = resourceTypeRepository;
        this.resourceRepository = resourceRepository;
        this.ownerScopeService = ownerScopeService;
        this.materialCategoryRepository = materialCategoryRepository;
        this.systemLogRepository = systemLogRepository;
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
     * Tính tổng chi phí vật tư cho booking dựa trên unitPrice và số lượng thực tế.
     * Tất cả vật tư có unitPrice > 0 đều được tính vào bill.
     *
     * @param resource      Tài nguyên booking
     * @param moduleContext Context chứa materialAdjustments (số lượng điều chỉnh)
     * @return Tổng chi phí vật tư (BigDecimal)
     */
    @Transactional(readOnly = true)
    public BigDecimal calculateMaterialFee(Resource resource, Map<String, Object> moduleContext) {
        if (resource == null || resource.getType() == null || resource.getType().isBlank()) {
            return BigDecimal.ZERO;
        }
        List<Material> materials = findActiveMaterialsForResourceType(resource.getType());
        Map<UUID, Integer> quantityOverrides = extractMaterialQuantityOverrides(moduleContext);
        BigDecimal total = BigDecimal.ZERO;

        for (Material material : materials) {
            BigDecimal unitPrice = material.getUnitPrice();
            if (unitPrice == null || unitPrice.compareTo(BigDecimal.ZERO) <= 0) {
                continue;
            }
            int qty = resolveRequiredQuantity(material, quantityOverrides);
            if (qty <= 0)
                continue;
            total = total.add(unitPrice.multiply(BigDecimal.valueOf(qty)));
        }
        return total.setScale(0, java.math.RoundingMode.HALF_UP);
    }

    /**
     * Trả về danh sách chi tiết vật tư kèm số lượng và đơn giá để ghi vào bill.
     */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getMaterialBillLines(Resource resource, Map<String, Object> moduleContext) {
        if (resource == null || resource.getType() == null || resource.getType().isBlank()) {
            return List.of();
        }
        List<Material> materials = findActiveMaterialsForResourceType(resource.getType());
        Map<UUID, Integer> quantityOverrides = extractMaterialQuantityOverrides(moduleContext);
        List<Map<String, Object>> lines = new ArrayList<>();

        for (Material material : materials) {
            int qty = resolveRequiredQuantity(material, quantityOverrides);
            if (qty <= 0)
                continue;
            BigDecimal unitPrice = material.getUnitPrice() != null ? material.getUnitPrice() : BigDecimal.ZERO;
            BigDecimal subtotal = unitPrice.multiply(BigDecimal.valueOf(qty)).setScale(0,
                    java.math.RoundingMode.HALF_UP);
            Map<String, Object> line = new HashMap<>();
            line.put("materialId", material.getId().toString());
            line.put("name", material.getName());
            line.put("unit", material.getUnit());
            line.put("quantity", qty);
            line.put("unitPrice", unitPrice);
            line.put("subtotal", subtotal);
            lines.add(line);
        }
        return lines;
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
            throw new RuntimeException(
                    "Không đủ vật tư AUTO_DEDUCT cho booking: " + String.join("; ", insufficientItems));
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
     * Lấy vật tư theo danh mục (MaterialCategory)
     */
    public List<Material> getMaterialsByCategory(UUID categoryId) {
        return materialRepository.findByOwner_IdOrderByCreatedAtDesc(ownerScopeService.getScopedOwnerId())
                .stream()
                .filter(m -> m.getMaterialCategory() != null
                        && m.getMaterialCategory().getId().equals(categoryId))
                .toList();
    }

    /**
     * Lấy vật tư theo ID
     */
    public Material getMaterialById(UUID id) {
        Material material = materialRepository.findById(Objects.requireNonNull(id))
                .orElseThrow(() -> new RuntimeException("Không tìm thấy vật tư với ID: " + id));
        UUID ownerId = material.getOwner() != null ? material.getOwner().getId() : null;
        if (ownerId == null || !ownerId.equals(ownerScopeService.getScopedOwnerId())) {
            throw new RuntimeException("Bạn không có quyền truy cập vật tư này");
        }
        return material;
    }

    /**
     * Tạo vật tư mới.
     *
     * @param material       thông tin vật tư
     * @param resourceTypeId ID loại tài nguyên, có thể null (vật tư độc lập)
     * @param categoryId     ID danh mục vật tư, có thể null
     */
    public Material createMaterial(Material material, UUID resourceTypeId, UUID categoryId) {
        ownerScopeService.requireAdmin();
        // Gán loại tài nguyên (tùy chọn)
        if (resourceTypeId != null) {
            ResourceType resourceType = resourceTypeRepository.findById(resourceTypeId)
                    .orElseThrow(() -> new RuntimeException(
                            "Không tìm thấy loại tài nguyên với ID: " + resourceTypeId));
            material.setResourceType(resourceType);
        } else {
            material.setResourceType(null);
        }

        // Gán danh mục (tùy chọn)
        if (categoryId != null) {
            materialCategoryRepository.findById(categoryId)
                    .ifPresent(material::setMaterialCategory);
        } else {
            material.setMaterialCategory(null);
        }

        material.setOwner(ownerScopeService.getScopedOwner());

        if (material.getDeductionMode() == null ||
                (!material.getDeductionMode().equals("AUTO_DEDUCT")
                        && !material.getDeductionMode().equals("CONFIRM_REQUIRED"))) {
            material.setDeductionMode("AUTO_DEDUCT");
        }

        Material saved = materialRepository.save(material);
        String rtName = saved.getResourceType() != null ? saved.getResourceType().getName() : "Độc lập";
        logger.info("Tạo vật tư '{}' — loại tài nguyên: {} (mode: {})",
                saved.getName(), rtName, saved.getDeductionMode());

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("action", "MATERIAL_CREATED");
        details.put("materialId", saved.getId());
        details.put("materialName", saved.getName());
        details.put("stockBefore", 0);
        details.put("stockAfter", saved.getStockQuantity());
        details.put("quantityPerBooking", saved.getQuantityPerBooking());
        details.put("deductionMode", saved.getDeductionMode());
        details.put("resourceType", saved.getResourceTypeName());
        details.put("materialCategory", saved.getMaterialCategoryName());
        logMaterialHistory("MaterialCreated", "Tạo mới vật tư", saved, details, "SUCCESS");
        return saved;
    }

    /** Backward-compatible overload: không truyền categoryId */
    public Material createMaterial(Material material, UUID resourceTypeId) {
        return createMaterial(material, resourceTypeId, null);
    }

    /**
     * Cập nhật vật tư (bao gồm resourceType và category tùy chọn)
     */
    public Material updateMaterial(UUID id, Material materialData,
            UUID resourceTypeId, boolean hasResourceTypeId,
            UUID categoryId, boolean hasCategoryId) {
        ownerScopeService.requireAdmin();
        Material existing = getMaterialById(id);
        int stockBefore = Math.max(0, existing.getStockQuantity());
        String nameBefore = existing.getName();
        String modeBefore = existing.getDeductionMode();
        Integer quantityBefore = existing.getQuantityPerBooking();
        BigDecimal priceBefore = existing.getUnitPrice();
        String categoryBefore = existing.getMaterialCategoryName();
        String resourceTypeBefore = existing.getResourceTypeName();
        String statusBefore = existing.getStatus();
        // Cập nhật loại tài nguyên: chỉ xử lý khi request có truyền resourceTypeId
        if (hasResourceTypeId) {
            if (resourceTypeId != null) {
                resourceTypeRepository.findById(resourceTypeId).ifPresent(existing::setResourceType);
            } else {
                existing.setResourceType(null);
            }
        }
        // Cập nhật category: chỉ xử lý khi request có truyền materialCategoryId
        if (hasCategoryId) {
            if (categoryId != null) {
                materialCategoryRepository.findById(categoryId).ifPresent(existing::setMaterialCategory);
            } else {
                existing.setMaterialCategory(null);
            }
        }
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
        Material saved = materialRepository.save(existing);

        int stockAfter = Math.max(0, saved.getStockQuantity());
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("action", "MATERIAL_UPDATED");
        details.put("materialId", saved.getId());
        details.put("materialName", saved.getName());
        details.put("stockBefore", stockBefore);
        details.put("stockAfter", stockAfter);
        details.put("stockDelta", stockAfter - stockBefore);
        details.put("quantityPerBookingBefore", quantityBefore);
        details.put("quantityPerBookingAfter", saved.getQuantityPerBooking());
        details.put("deductionModeBefore", modeBefore);
        details.put("deductionModeAfter", saved.getDeductionMode());
        details.put("unitPriceBefore", priceBefore);
        details.put("unitPriceAfter", saved.getUnitPrice());
        details.put("nameBefore", nameBefore);
        details.put("nameAfter", saved.getName());
        details.put("statusBefore", statusBefore);
        details.put("statusAfter", saved.getStatus());
        details.put("resourceTypeBefore", resourceTypeBefore);
        details.put("resourceTypeAfter", saved.getResourceTypeName());
        details.put("materialCategoryBefore", categoryBefore);
        details.put("materialCategoryAfter", saved.getMaterialCategoryName());

        logMaterialHistory("MaterialUpdated", "Cập nhật vật tư", saved, details, "SUCCESS");
        return saved;
    }

    /** Backward-compatible overload */
    public Material updateMaterial(UUID id, Material materialData, UUID resourceTypeId, UUID categoryId) {
        return updateMaterial(id, materialData, resourceTypeId, true, categoryId, true);
    }

    /**
     * Cập nhật vật tư (overload cũ)
     */
    public Material updateMaterial(UUID id, Material materialData) {
        ownerScopeService.requireAdmin();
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
        // Cập nhật MaterialCategory
        if (materialData.getMaterialCategory() != null && materialData.getMaterialCategory().getId() != null) {
            materialCategoryRepository.findById(materialData.getMaterialCategory().getId())
                    .ifPresent(existing::setMaterialCategory);
        } else if (materialData.getMaterialCategory() == null) {
            existing.setMaterialCategory(null);
        }

        return materialRepository.save(existing);
    }

    /**
     * Xóa vật tư
     */
    public void deleteMaterial(UUID id) {
        ownerScopeService.requireAdmin();
        Material material = getMaterialById(id);

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("action", "MATERIAL_DELETED");
        details.put("materialId", material.getId());
        details.put("materialName", material.getName());
        details.put("stockBefore", material.getStockQuantity());
        details.put("stockAfter", 0);
        details.put("quantityPerBooking", material.getQuantityPerBooking());
        details.put("deductionMode", material.getDeductionMode());
        details.put("resourceType", material.getResourceTypeName());
        details.put("materialCategory", material.getMaterialCategoryName());
        logMaterialHistory("MaterialDeleted", "Xóa vật tư", material, details, "SUCCESS");

        materialRepository.delete(material);
        logger.info("Deleted material: {}", id);
    }

    @Transactional(readOnly = true)
    public List<SystemLog> getMaterialHistory(int limit) {
        int safeLimit = Math.max(1, Math.min(limit <= 0 ? 200 : limit, 1000));
        return systemLogRepository
                .findByTypeAndOwner_IdOrderByCreatedAtDesc("MATERIAL", ownerScopeService.getScopedOwnerId())
                .stream()
                .limit(safeLimit)
                .toList();
    }

    // ===================================================================
    // Material Usage / Confirmation
    // ===================================================================

    /**
     * Lấy log trừ vật tư theo booking
     */
    public List<MaterialUsageLog> getUsageLogsByBooking(UUID bookingId) {
        return usageLogRepository.findByBooking_Id(bookingId)
                .stream()
                .filter(log -> log.getOwner() != null
                        && ownerScopeService.getScopedOwnerId().equals(log.getOwner().getId()))
                .toList();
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
        ownerScopeService.requireOperator();
        MaterialUsageLog log = usageLogRepository.findById(logId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy log vật tư: " + logId));

        if (log.getOwner() == null || !ownerScopeService.getScopedOwnerId().equals(log.getOwner().getId())) {
            throw new RuntimeException("Bạn không có quyền xác nhận log vật tư này");
        }

        if (!"PENDING_CONFIRM".equals(log.getStatus())) {
            throw new RuntimeException("Log vật tư không ở trạng thái chờ xác nhận");
        }

        Material material = log.getMaterial();
        int stockBefore = Math.max(0, material.getStockQuantity());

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

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("action", "MATERIAL_USAGE_CONFIRMED");
        details.put("logId", saved.getId());
        details.put("bookingId", saved.getBooking() != null ? saved.getBooking().getId() : null);
        details.put("materialId", material.getId());
        details.put("materialName", material.getName());
        details.put("quantityUsed", saved.getQuantityUsed());
        details.put("stockBefore", stockBefore);
        details.put("stockAfter", material.getStockQuantity());
        details.put("stockDelta", material.getStockQuantity() - stockBefore);
        details.put("deductionMode", saved.getDeductionMode());
        details.put("statusAfter", saved.getStatus());
        logMaterialHistory("MaterialUsageConfirmed", "Xác nhận trừ vật tư", material, details, "SUCCESS");

        return saved;
    }

    /**
     * Bỏ qua vật tư (PENDING_CONFIRM → SKIPPED)
     * Khách không sử dụng → không trừ stock
     */
    public MaterialUsageLog skipUsage(UUID logId) {
        ownerScopeService.requireOperator();
        MaterialUsageLog log = usageLogRepository.findById(logId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy log vật tư: " + logId));

        if (log.getOwner() == null || !ownerScopeService.getScopedOwnerId().equals(log.getOwner().getId())) {
            throw new RuntimeException("Bạn không có quyền bỏ qua log vật tư này");
        }

        if (!"PENDING_CONFIRM".equals(log.getStatus())) {
            throw new RuntimeException("Log vật tư không ở trạng thái chờ xác nhận");
        }

        log.setStatus("SKIPPED");
        log.setConfirmedBy(ownerScopeService.getCurrentUser().getUsername());
        log.setConfirmedAt(LocalDateTime.now());

        MaterialUsageLog saved = usageLogRepository.save(log);
        logger.info("⏭️ Bỏ qua vật tư '{}' (khách không sử dụng) - booking {}",
                log.getMaterial().getName(), log.getBooking().getId());

        Material material = log.getMaterial();
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("action", "MATERIAL_USAGE_SKIPPED");
        details.put("logId", saved.getId());
        details.put("bookingId", saved.getBooking() != null ? saved.getBooking().getId() : null);
        details.put("materialId", material != null ? material.getId() : null);
        details.put("materialName", material != null ? material.getName() : null);
        details.put("quantityUsed", saved.getQuantityUsed());
        details.put("stockBefore", material != null ? material.getStockQuantity() : null);
        details.put("stockAfter", material != null ? material.getStockQuantity() : null);
        details.put("stockDelta", 0);
        details.put("deductionMode", saved.getDeductionMode());
        details.put("statusAfter", saved.getStatus());
        logMaterialHistory("MaterialUsageSkipped", "Bỏ qua trừ vật tư", material, details, "SUCCESS");

        return saved;
    }

    private void logMaterialHistory(String event, String message, Material material, Map<String, Object> details,
            String status) {
        try {
            SystemLog log = new SystemLog("MATERIAL", "MaterialService", event, message, status);
            log.setOwner(ownerScopeService.getScopedOwner());

            Map<String, Object> mergedDetails = details != null ? new LinkedHashMap<>(details) : new LinkedHashMap<>();
            User actor = ownerScopeService.getCurrentUser();
            if (actor != null) {
                mergedDetails.put("actorUsername", actor.getUsername());
                mergedDetails.put("actorRole",
                        actor.getRoles().stream().findFirst().map(Role::getName).orElse("UNKNOWN"));
            }
            if (material != null) {
                mergedDetails.putIfAbsent("materialId", material.getId());
                mergedDetails.putIfAbsent("materialName", material.getName());
            }

            log.setDetails(mergedDetails);
            systemLogRepository.save(log);
        } catch (Exception ex) {
            logger.warn("Không thể ghi material history log: {}", ex.getMessage());
        }
    }

    /**
     * Upload ảnh đại diện vật tư.
     */
    public Material uploadMaterialImage(UUID id, MultipartFile file) {
        ownerScopeService.requireAdmin();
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
