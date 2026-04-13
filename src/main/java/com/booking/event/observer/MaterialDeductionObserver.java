package com.booking.event.observer;

import com.booking.entity.*;
import com.booking.event.BookingCompletedEvent;
import com.booking.event.BookingSuccessEvent;
import com.booking.repository.MaterialRepository;
import com.booking.repository.MaterialUsageLogRepository;
import com.booking.repository.SystemLogRepository;
import com.booking.service.MaterialService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Observer xử lý trừ vật tư tiêu hao khi booking COMPLETED.
 *
 * === LOGIC TRỪ VẬT TƯ (onBookingCompleted) ===
 * 1. Tìm ResourceType của resource trong booking
 * 2. Tìm tất cả Material ACTIVE thuộc ResourceType đó
 * 3. Với mỗi material:
 * - AUTO_DEDUCT → Trừ stock ngay, tạo MaterialUsageLog (status=DEDUCTED)
 * - CONFIRM_REQUIRED → Tạo MaterialUsageLog (status=PENDING_CONFIRM), KHÔNG trừ
 * stock
 * 4. Ghi SystemLog chi tiết
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Component
@Transactional
public class MaterialDeductionObserver implements BookingObserver {

    private static final Logger logger = LoggerFactory.getLogger(MaterialDeductionObserver.class);

    private final MaterialRepository materialRepository;
    private final MaterialUsageLogRepository usageLogRepository;
    private final SystemLogRepository systemLogRepository;
    private final MaterialService materialService;

    @Autowired
    public MaterialDeductionObserver(MaterialRepository materialRepository,
            MaterialUsageLogRepository usageLogRepository,
            SystemLogRepository systemLogRepository,
            MaterialService materialService) {
        this.materialRepository = materialRepository;
        this.usageLogRepository = usageLogRepository;
        this.systemLogRepository = systemLogRepository;
        this.materialService = materialService;
    }

    // ===================================================================
    // BOOKING SUCCESS → Không xử lý vật tư (chỉ trừ khi COMPLETED)
    // ===================================================================

    @Override
    public void onBookingSuccess(BookingSuccessEvent event) {
        // Không xử lý vật tư khi booking mới tạo
        // Vật tư chỉ trừ khi booking COMPLETED
        logger.debug("📦 [MATERIAL] Booking tạo thành công - chưa trừ vật tư (chờ COMPLETED)");
    }

    // ===================================================================
    // BOOKING COMPLETED → TRỪ VẬT TƯ
    // ===================================================================

    @Override
    public void onBookingCompleted(BookingCompletedEvent event) {
        Booking booking = event.getBooking();
        Resource resource = booking.getResource();

        logger.info("📦 [MATERIAL] Bắt đầu xử lý vật tư cho booking #{} (resource: '{}')",
                booking.getId(), resource.getName());

        try {
            // Tìm ResourceType từ resource.type
            String resourceTypeCode = resource.getType();

            // Tìm tất cả Material ACTIVE thuộc ResourceType này (qua owner)
            List<Material> materials = findMaterialsByResourceType(resource, booking);

            if (materials.isEmpty()) {
                logger.info("📦 [MATERIAL] Resource type '{}' không có vật tư đi kèm → bỏ qua",
                        resourceTypeCode);
                return;
            }

            logger.info("📦 [MATERIAL] Tìm thấy {} vật tư cho resource type '{}'",
                    materials.size(), resourceTypeCode);

            int autoDeducted = 0;
            int pendingConfirm = 0;
            int insufficientStock = 0;
            int skippedByAdjustment = 0;
            Map<java.util.UUID, Integer> quantityOverrides = materialService
                    .extractMaterialQuantityOverrides(booking.getModuleContext());

            for (Material material : materials) {
                int requiredQty = materialService.resolveRequiredQuantity(material, quantityOverrides);
                if (requiredQty <= 0) {
                    skippedByAdjustment++;
                    logger.info("  ⏭️ Bỏ qua vật tư '{}' do số lượng cấu hình = 0", material.getName());
                    continue;
                }

                if ("AUTO_DEDUCT".equals(material.getDeductionMode())) {
                    // AUTO_DEDUCT → Trừ stock ngay
                    int stockQty = Math.max(0, material.getStockQuantity());
                    if (stockQty >= requiredQty) {
                        material.setStockQuantity(stockQty - requiredQty);
                        materialRepository.save(material);

                        MaterialUsageLog log = new MaterialUsageLog(
                                material, booking,
                                requiredQty,
                                "DEDUCTED", "AUTO_DEDUCT");
                        if (booking.getOwner() != null) {
                            log.setOwner(booking.getOwner());
                        }
                        usageLogRepository.save(log);

                        autoDeducted++;
                        saveMaterialActionLog(
                                booking,
                                material,
                                "MaterialAutoDeducted",
                                "Tự động trừ vật tư khi hoàn thành booking",
                                "SUCCESS",
                                Map.of(
                                        "action", "MATERIAL_AUTO_DEDUCTED",
                                        "bookingId", booking.getId(),
                                        "quantityUsed", requiredQty,
                                        "stockBefore", stockQty,
                                        "stockAfter", material.getStockQuantity(),
                                        "stockDelta", material.getStockQuantity() - stockQty,
                                        "deductionMode", material.getDeductionMode()));
                        logger.info("  ✅ AUTO_DEDUCT: '{}' -{} {} (còn {} {})",
                                material.getName(), requiredQty,
                                material.getUnit(), material.getStockQuantity(), material.getUnit());
                    } else {
                        insufficientStock++;
                        logger.warn("  ⚠️ AUTO_DEDUCT: '{}' KHÔNG ĐỦ TỒN KHO (cần {} {}, có {} {})",
                                material.getName(), requiredQty,
                                material.getUnit(), material.getStockQuantity(), material.getUnit());

                        // Vẫn tạo log với status WARNING
                        MaterialUsageLog log = new MaterialUsageLog(
                                material, booking,
                                requiredQty,
                                "INSUFFICIENT_STOCK", "AUTO_DEDUCT");
                        if (booking.getOwner() != null) {
                            log.setOwner(booking.getOwner());
                        }
                        usageLogRepository.save(log);

                        saveMaterialActionLog(
                                booking,
                                material,
                                "MaterialAutoDeductInsufficient",
                                "Không đủ tồn kho để tự động trừ vật tư",
                                "FAILED",
                                Map.of(
                                        "action", "MATERIAL_AUTO_DEDUCT_INSUFFICIENT",
                                        "bookingId", booking.getId(),
                                        "quantityRequired", requiredQty,
                                        "stockBefore", stockQty,
                                        "stockAfter", stockQty,
                                        "stockDelta", 0,
                                        "deductionMode", material.getDeductionMode()));
                    }

                } else if ("CONFIRM_REQUIRED".equals(material.getDeductionMode())) {
                    // CONFIRM_REQUIRED → Tạo log PENDING, chờ admin xác nhận
                    MaterialUsageLog log = new MaterialUsageLog(
                            material, booking,
                            requiredQty,
                            "PENDING_CONFIRM", "CONFIRM_REQUIRED");
                    if (booking.getOwner() != null) {
                        log.setOwner(booking.getOwner());
                    }
                    usageLogRepository.save(log);

                    pendingConfirm++;
                    saveMaterialActionLog(
                            booking,
                            material,
                            "MaterialPendingConfirm",
                            "Ghi nhận vật tư chờ xác nhận sử dụng",
                            "PENDING",
                            Map.of(
                                    "action", "MATERIAL_PENDING_CONFIRM",
                                    "bookingId", booking.getId(),
                                    "quantityUsed", requiredQty,
                                    "stockBefore", material.getStockQuantity(),
                                    "stockAfter", material.getStockQuantity(),
                                    "stockDelta", 0,
                                    "deductionMode", material.getDeductionMode()));
                    logger.info("  ⏳ CONFIRM_REQUIRED: '{}' {} {} → chờ xác nhận",
                            material.getName(), requiredQty, material.getUnit());
                }
            }

            // Ghi SystemLog
            saveSystemLog(booking, autoDeducted, pendingConfirm, insufficientStock, skippedByAdjustment,
                    materials.size());

            logger.info("✅ [MATERIAL] Hoàn tất: {} auto-deducted, {} pending-confirm, {} insufficient, {} skipped",
                    autoDeducted, pendingConfirm, insufficientStock, skippedByAdjustment);

        } catch (Exception e) {
            logger.error("❌ [MATERIAL] Lỗi xử lý vật tư cho booking {}: {}",
                    booking.getId(), e.getMessage(), e);
            saveErrorLog(booking, e.getMessage());
        }
    }

    // ===================================================================
    // Helper Methods
    // ===================================================================

    @Override
    public String getObserverName() {
        return "MaterialDeductionObserver";
    }

    /**
     * Tìm Material theo ResourceType code từ resource.
     * Ưu tiên tìm theo owner của booking, fallback tìm theo resource type code.
     */
    private List<Material> findMaterialsByResourceType(Resource resource, Booking booking) {
        if (booking.getOwner() != null) {
            // Tìm tất cả material ACTIVE của owner, filter theo resource type
            List<Material> allMaterials = materialRepository.findByOwner_IdOrderByCreatedAtDesc(
                    booking.getOwner().getId());
            return allMaterials.stream()
                    .filter(m -> "ACTIVE".equals(m.getStatus()))
                    .filter(m -> m.getResourceType() != null
                            && m.getResourceType().getCode().equals(resource.getType()))
                    .toList();
        }
        return List.of();
    }

    private void saveSystemLog(Booking booking, int autoDeducted, int pendingConfirm,
            int insufficientStock, int skippedByAdjustment, int totalMaterials) {
        try {
            SystemLog log = new SystemLog(
                    "MATERIAL",
                    getObserverName(),
                    "MaterialProcessed",
                    String.format(
                            "Xử lý vật tư booking #%s: %d auto-deducted, %d pending-confirm, %d insufficient, %d skipped (tổng %d vật tư)",
                            booking.getId(), autoDeducted, pendingConfirm, insufficientStock, skippedByAdjustment,
                            totalMaterials),
                    "SUCCESS");
            log.setBookingId(booking.getId());
            if (booking.getOwner() != null) {
                log.setOwner(booking.getOwner());
            }

            Map<String, Object> details = new HashMap<>();
            details.put("action", "MATERIAL_PROCESS");
            details.put("autoDeducted", autoDeducted);
            details.put("pendingConfirm", pendingConfirm);
            details.put("insufficientStock", insufficientStock);
            details.put("skippedByAdjustment", skippedByAdjustment);
            details.put("totalMaterials", totalMaterials);
            details.put("resourceName", booking.getResource().getName());
            details.put("customerName", booking.getCustomerName());
            log.setDetails(details);

            systemLogRepository.save(log);
        } catch (Exception e) {
            logger.error("Không thể ghi system log: {}", e.getMessage());
        }
    }

    private void saveErrorLog(Booking booking, String errorMessage) {
        try {
            SystemLog errorLog = new SystemLog(
                    "MATERIAL",
                    getObserverName(),
                    "MaterialProcessFailed",
                    "Lỗi xử lý vật tư: " + errorMessage,
                    "FAILED");
            if (booking.getId() != null) {
                errorLog.setBookingId(booking.getId());
            }
            if (booking.getOwner() != null) {
                errorLog.setOwner(booking.getOwner());
            }
            systemLogRepository.save(errorLog);
        } catch (Exception logEx) {
            logger.error("Không thể ghi error log: {}", logEx.getMessage());
        }
    }

    private void saveMaterialActionLog(Booking booking, Material material, String event, String message,
            String status, Map<String, Object> details) {
        try {
            SystemLog log = new SystemLog("MATERIAL", getObserverName(), event, message, status);
            if (booking != null && booking.getId() != null) {
                log.setBookingId(booking.getId());
            }
            if (booking != null && booking.getOwner() != null) {
                log.setOwner(booking.getOwner());
            }

            Map<String, Object> merged = new HashMap<>();
            if (details != null) {
                merged.putAll(details);
            }
            if (material != null) {
                merged.putIfAbsent("materialId", material.getId());
                merged.putIfAbsent("materialName", material.getName());
                merged.putIfAbsent("materialUnit", material.getUnit());
            }
            if (booking != null) {
                merged.putIfAbsent("customerName", booking.getCustomerName());
                merged.putIfAbsent("resourceName",
                        booking.getResource() != null ? booking.getResource().getName() : null);
            }

            log.setDetails(merged);
            systemLogRepository.save(log);
        } catch (Exception e) {
            logger.warn("Không thể ghi material action log: {}", e.getMessage());
        }
    }
}
