package com.booking.service;

import com.booking.entity.Combo;
import com.booking.entity.Resource;
import com.booking.repository.ComboRepository;
import com.booking.repository.ResourceRepository;
import com.booking.service.composite.ComboComponent;
import com.booking.service.composite.ServiceComponent;
import com.booking.service.composite.ServiceItem;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Service xử lý business logic cho Combo - Composite Pattern
 *
 * Chuyển đổi Combo entity (JSONB items) thành cấu trúc cây Composite
 * để tính giá đệ quy và quản lý gói dịch vụ lồng nhau.
 *
 * Luồng xử lý:
 * 1. Frontend gửi Combo data (items dạng JSONB)
 * 2. ComboService build Composite tree từ items
 * 3. Tính giá đệ quy qua ServiceComponent.calculatePrice()
 * 4. Cập nhật totalPrice, finalPrice vào Combo entity
 * 5. Lưu vào database
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Service
@Transactional
public class ComboService {

    private static final Logger logger = LoggerFactory.getLogger(ComboService.class);

    private final ComboRepository comboRepository;
    private final ResourceRepository resourceRepository;
    private final OwnerScopeService ownerScopeService;

    @Autowired
    public ComboService(ComboRepository comboRepository, ResourceRepository resourceRepository,
            OwnerScopeService ownerScopeService) {
        this.comboRepository = comboRepository;
        this.resourceRepository = resourceRepository;
        this.ownerScopeService = ownerScopeService;
    }

    // ===================================================================
    // CRUD Operations
    // ===================================================================

    /**
     * Lấy tất cả combo của user hiện tại
     */
    public List<Combo> getAllCombos() {
        return comboRepository.findByOwner_IdOrderByCreatedAtDesc(ownerScopeService.getScopedOwnerId());
    }

    /**
     * Lấy combo theo ID
     */
    public Optional<Combo> getComboById(UUID id) {
        return comboRepository.findById(id);
    }

    /**
     * Tạo combo mới - Sử dụng Composite Pattern để tính giá
     */
    public Combo createCombo(Combo combo) {
        ownerScopeService.requireAdmin();
        combo.setOwner(ownerScopeService.getScopedOwner());
        normalizeComboRule(combo);

        // Build Composite tree và tính giá đệ quy
        recalculateComboPrice(combo);

        Combo saved = comboRepository.save(combo);
        logger.info("✅ Đã tạo combo '{}' | Giá gốc: {} | Giảm: {}% | Giá cuối: {}",
                saved.getName(), saved.getTotalPrice(), saved.getDiscountPercent(), saved.getFinalPrice());
        return saved;
    }

    /**
     * Cập nhật combo - Tính lại giá khi items thay đổi
     */
    public Optional<Combo> updateCombo(UUID id, Combo comboData) {
        ownerScopeService.requireAdmin();
        return comboRepository.findById(id).map(existing -> {
            existing.setName(comboData.getName());
            existing.setDescription(comboData.getDescription());
            existing.setItems(comboData.getItems());
            existing.setDiscountPercent(comboData.getDiscountPercent());
            existing.setStatus(comboData.getStatus());
            if (comboData.getApplicableResourceTypes() != null) {
                existing.setApplicableResourceTypes(comboData.getApplicableResourceTypes());
            }
            existing.setMinBookingAmount(comboData.getMinBookingAmount());
            existing.setMaxDiscountAmount(comboData.getMaxDiscountAmount());

            normalizeComboRule(existing);

            // Tính lại giá bằng Composite Pattern
            recalculateComboPrice(existing);

            return comboRepository.save(existing);
        });
    }

    /**
     * Lấy danh sách combo có thể áp dụng cho 1 booking cụ thể
     */
    @Transactional(readOnly = true)
    public List<Combo> getApplicableCombos(
            String resourceType,
            BigDecimal bookingBaseAmount,
            Integer durationMinutes,
            Integer quantity) {
        UUID ownerId = ownerScopeService.getScopedOwnerId();
        List<Combo> activeCombos = comboRepository.findByStatusAndOwner_Id("ACTIVE", ownerId);
        BigDecimal safeAmount = bookingBaseAmount != null ? bookingBaseAmount : BigDecimal.ZERO;
        Integer safeDuration = durationMinutes != null && durationMinutes > 0 ? durationMinutes : null;
        Integer safeQuantity = quantity != null && quantity > 0 ? quantity : null;

        return activeCombos.stream()
                .filter(c -> isComboApplicable(c, resourceType, safeAmount, safeDuration, safeQuantity,
                        LocalDateTime.now()))
                .sorted(Comparator.comparingInt(c -> Optional.ofNullable(c.getDiscountPercent()).orElse(0)))
                .toList();
    }

    /**
     * Tính giá sau khi áp combo vào một booking amount cụ thể.
     * Không dùng combo.finalPrice để tránh việc ghi đè giá booking một cách phi lý.
     */
    @Transactional(readOnly = true)
    public BigDecimal applyComboDiscount(
            UUID comboId,
            String resourceType,
            BigDecimal bookingBaseAmount,
            Integer durationMinutes,
            Integer quantity) {
        UUID ownerId = ownerScopeService.getScopedOwnerId();
        Combo combo = comboRepository.findByIdAndOwner_Id(comboId, ownerId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy combo: " + comboId));

        BigDecimal safeAmount = bookingBaseAmount != null ? bookingBaseAmount : BigDecimal.ZERO;
        Integer safeDuration = durationMinutes != null && durationMinutes > 0 ? durationMinutes : null;
        Integer safeQuantity = quantity != null && quantity > 0 ? quantity : null;
        if (!isComboApplicable(combo, resourceType, safeAmount, safeDuration, safeQuantity, LocalDateTime.now())) {
            throw new IllegalArgumentException(
                    "Combo không áp dụng cho dịch vụ hoặc không đạt điều kiện giá trị tối thiểu");
        }

        BigDecimal discountAmount = safeAmount
                .multiply(BigDecimal.valueOf(Optional.ofNullable(combo.getDiscountPercent()).orElse(0)))
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);

        if (combo.getMaxDiscountAmount() != null && combo.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0) {
            discountAmount = discountAmount.min(combo.getMaxDiscountAmount());
        }

        BigDecimal finalAmount = safeAmount.subtract(discountAmount);
        return finalAmount.max(BigDecimal.ZERO).setScale(0, RoundingMode.HALF_UP);
    }

    /**
     * Xóa combo
     */
    public boolean deleteCombo(UUID id) {
        ownerScopeService.requireAdmin();
        return comboRepository.findById(id).map(combo -> {
            comboRepository.delete(combo);
            return true;
        }).orElse(false);
    }

    // ===================================================================
    // Composite Pattern - Core Logic
    // ===================================================================

    /**
     * Build cấu trúc Composite tree từ Combo entity
     *
     * Chuyển đổi JSONB items thành cây ServiceComponent:
     * - itemType = "RESOURCE" → tạo ServiceItem (Leaf) với giá từ Resource entity
     * - itemType = "SERVICE" → tạo ServiceItem (Leaf) với giá từ JSONB
     * - itemType = "COMBO" → tạo ComboComponent (Composite) đệ quy
     *
     * @param combo Combo entity
     * @return ComboComponent (root của cây)
     */
    public ComboComponent buildCompositeTree(Combo combo) {
        ComboComponent root = new ComboComponent(
                combo.getName(),
                combo.getDescription(),
                combo.getDiscountPercent() != null ? combo.getDiscountPercent() : 0);

        if (combo.getItems() != null) {
            for (Map<String, Object> item : combo.getItems()) {
                ServiceComponent component = buildComponentFromMap(item);
                root.add(component);
            }
        }

        return root;
    }

    /**
     * Build ServiceComponent từ Map (đệ quy)
     *
     * @param itemMap Map chứa thông tin item
     * @return ServiceComponent (Leaf hoặc Composite)
     */
    private ServiceComponent buildComponentFromMap(Map<String, Object> itemMap) {
        String itemType = resolveItemType(itemMap);
        String name = (String) itemMap.getOrDefault("name", "Unknown");
        BigDecimal price = extractPrice(itemMap);

        switch (itemType) {
            case "RESOURCE" -> {
                // Leaf - Tài nguyên: thử lấy giá thực từ database
                String itemId = extractItemId(itemMap);
                BigDecimal resourcePrice = price;
                if (itemId != null) {
                    try {
                        UUID resourceUUID = UUID.fromString(itemId);
                        Resource resource = resourceRepository.findById(resourceUUID).orElse(null);
                        if (resource != null) {
                            resourcePrice = resource.getBasePrice();
                            name = resource.getName(); // Cập nhật tên mới nhất
                        }
                    } catch (IllegalArgumentException e) {
                        // itemId không phải UUID hợp lệ, giữ giá từ JSONB
                    }
                }
                return new ServiceItem(name, "", resourcePrice, "RESOURCE", itemId);
            }
            case "COMBO" -> {
                // Composite - Combo con: build đệ quy
                int childDiscount = extractInt(itemMap, "discountPercent", 0);
                ComboComponent childCombo = new ComboComponent(name, "", childDiscount);

                @SuppressWarnings("unchecked")
                List<Map<String, Object>> children = (List<Map<String, Object>>) itemMap.get("children");
                if (children != null) {
                    for (Map<String, Object> child : children) {
                        childCombo.add(buildComponentFromMap(child));
                    }
                }
                return childCombo;
            }
            default -> {
                // Leaf - Dịch vụ bổ sung
                return new ServiceItem(name, "", price, "SERVICE", null);
            }
        }
    }

    /**
     * Tính lại giá combo bằng Composite Pattern
     *
     * Build cây → tính đệ quy → cập nhật totalPrice và finalPrice
     */
    public void recalculateComboPrice(Combo combo) {
        ComboComponent tree = buildCompositeTree(combo);

        BigDecimal originalPrice = tree.calculateOriginalPrice();
        BigDecimal finalPrice = tree.calculatePrice();

        combo.setTotalPrice(originalPrice);
        combo.setFinalPrice(finalPrice);

        // Log cấu trúc cây
        logger.info("🌳 Cấu trúc Composite tree cho combo '{}':\n{}", combo.getName(), tree.printTree("  "));
        logger.info("💰 Giá gốc: {} VNĐ | Giảm: {}% | Giá cuối: {} VNĐ",
                originalPrice, combo.getDiscountPercent(), finalPrice);
    }

    /**
     * API: Tính giá combo (preview, không lưu database)
     *
     * @param combo Combo data từ frontend
     * @return Map chứa thông tin giá
     */
    public Map<String, Object> previewComboPrice(Combo combo) {
        ComboComponent tree = buildCompositeTree(combo);

        Map<String, Object> result = new HashMap<>();
        result.put("originalPrice", tree.calculateOriginalPrice());
        result.put("finalPrice", tree.calculatePrice());
        result.put("discountPercent", combo.getDiscountPercent());
        result.put("itemCount", combo.getItems() != null ? combo.getItems().size() : 0);
        result.put("tree", tree.toMap());
        result.put("treeView", tree.printTree(""));

        return result;
    }

    // ===================================================================
    // Composite Pattern - API Methods (cho ComboController)
    // ===================================================================

    /**
     * Tính giá combo đệ quy theo Composite Pattern
     *
     * @param comboId ID của combo
     * @return Giá cuối cùng sau giảm giá
     */
    public BigDecimal calculateComboPrice(UUID comboId) {
        Combo combo = comboRepository.findById(comboId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy combo: " + comboId));
        ComboComponent tree = buildCompositeTree(combo);
        return tree.calculatePrice();
    }

    /**
     * Hiển thị cấu trúc cây composite dạng text
     *
     * @param comboId ID của combo
     * @return String mô tả cây
     */
    public String displayComboTree(UUID comboId) {
        Combo combo = comboRepository.findById(comboId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy combo: " + comboId));
        ComboComponent tree = buildCompositeTree(combo);
        return tree.printTree("");
    }

    /**
     * Lấy chi tiết combo dạng JSON tree (đệ quy)
     *
     * @param comboId ID của combo
     * @return Map chứa toàn bộ cấu trúc cây, giá gốc, giá cuối
     */
    public Map<String, Object> getComboDetail(UUID comboId) {
        Combo combo = comboRepository.findById(comboId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy combo: " + comboId));
        ComboComponent tree = buildCompositeTree(combo);

        Map<String, Object> detail = new HashMap<>();
        detail.put("comboId", comboId);
        detail.put("name", combo.getName());
        detail.put("description", combo.getDescription());
        detail.put("status", combo.getStatus());
        detail.put("originalPrice", tree.calculateOriginalPrice());
        detail.put("discountPercent", combo.getDiscountPercent());
        detail.put("finalPrice", tree.calculatePrice());
        detail.put("tree", tree.toMap());
        detail.put("treeView", tree.printTree(""));
        detail.put("applicableResourceTypes", combo.getApplicableResourceTypes());
        return detail;
    }

    // ===================================================================
    // Helper Methods
    // ===================================================================

    private BigDecimal extractPrice(Map<String, Object> map) {
        Object priceObj = map.get("price");
        if (priceObj instanceof Number number) {
            return BigDecimal.valueOf(number.doubleValue()).setScale(2, RoundingMode.HALF_UP);
        }
        if (priceObj instanceof String str) {
            try {
                return new BigDecimal(str).setScale(2, RoundingMode.HALF_UP);
            } catch (NumberFormatException e) {
                return BigDecimal.ZERO;
            }
        }
        return BigDecimal.ZERO;
    }

    private int extractInt(Map<String, Object> map, String key, int defaultValue) {
        Object obj = map.get(key);
        if (obj instanceof Number number) {
            return number.intValue();
        }
        return defaultValue;
    }

    private String extractItemId(Map<String, Object> itemMap) {
        Object itemId = itemMap.get("itemId");
        if (itemId == null) {
            itemId = itemMap.get("id");
        }
        return itemId != null ? String.valueOf(itemId) : null;
    }

    private String resolveItemType(Map<String, Object> itemMap) {
        Object typeObj = itemMap.get("itemType");
        if (typeObj != null) {
            return String.valueOf(typeObj).toUpperCase();
        }

        Object legacyType = itemMap.get("type");
        if (legacyType != null) {
            String t = String.valueOf(legacyType).toUpperCase();
            if ("COMPOSITE".equals(t))
                return "COMBO";
            if ("LEAF".equals(t))
                return "RESOURCE";
            return t;
        }

        Object isCombo = itemMap.get("isCombo");
        if (isCombo instanceof Boolean b) {
            return b ? "COMBO" : "RESOURCE";
        }

        return "SERVICE";
    }

    private void normalizeComboRule(Combo combo) {
        if (combo.getDiscountPercent() == null) {
            combo.setDiscountPercent(0);
        }
        if (combo.getDiscountPercent() < 0) {
            combo.setDiscountPercent(0);
        }
        if (combo.getDiscountPercent() > 100) {
            combo.setDiscountPercent(100);
        }
        if (combo.getMinBookingAmount() == null || combo.getMinBookingAmount().compareTo(BigDecimal.ZERO) < 0) {
            combo.setMinBookingAmount(BigDecimal.ZERO);
        }
        if (combo.getApplicableResourceTypes() == null) {
            combo.setApplicableResourceTypes(new ArrayList<>());
        }
    }

    private boolean isComboApplicable(
            Combo combo,
            String resourceType,
            BigDecimal bookingBaseAmount,
            Integer durationMinutes,
            Integer quantity,
            LocalDateTime now) {
        if (combo == null || !"ACTIVE".equalsIgnoreCase(combo.getStatus())) {
            return false;
        }

        List<String> applicableTypes = combo.getApplicableResourceTypes();
        boolean typeOk = applicableTypes == null
                || applicableTypes.isEmpty()
                || (resourceType != null && applicableTypes.stream().anyMatch(t -> t.equalsIgnoreCase(resourceType)));

        if (!typeOk) {
            return false;
        }

        BigDecimal minAmount = combo.getMinBookingAmount() != null ? combo.getMinBookingAmount() : BigDecimal.ZERO;
        if (bookingBaseAmount.compareTo(minAmount) < 0) {
            return false;
        }

        Map<String, Object> rule = extractComboRule(combo);
        if (rule.isEmpty()) {
            return true;
        }

        Integer minDuration = parseInteger(rule.get("minDurationMinutes"));
        Integer maxDuration = parseInteger(rule.get("maxDurationMinutes"));
        if (minDuration != null || maxDuration != null) {
            if (durationMinutes == null || durationMinutes <= 0) {
                return false;
            }
            if (minDuration != null && durationMinutes < minDuration) {
                return false;
            }
            if (maxDuration != null && durationMinutes > maxDuration) {
                return false;
            }
        }

        Integer minQty = parseInteger(rule.get("minQuantity"));
        Integer maxQty = parseInteger(rule.get("maxQuantity"));
        if (minQty != null || maxQty != null) {
            if (quantity == null || quantity <= 0) {
                return false;
            }
            if (minQty != null && quantity < minQty) {
                return false;
            }
            if (maxQty != null && quantity > maxQty) {
                return false;
            }
        }

        LocalDate validFrom = parseDate(rule.get("validFrom"));
        LocalDate validTo = parseDate(rule.get("validTo"));
        LocalDate today = (now != null ? now : LocalDateTime.now()).toLocalDate();
        if (validFrom != null && today.isBefore(validFrom)) {
            return false;
        }
        if (validTo != null && today.isAfter(validTo)) {
            return false;
        }

        return true;
    }

    private Map<String, Object> extractComboRule(Combo combo) {
        if (combo == null || combo.getItems() == null || combo.getItems().isEmpty()) {
            return Collections.emptyMap();
        }

        Map<String, Object> merged = new HashMap<>();
        for (Map<String, Object> item : combo.getItems()) {
            if (item == null || item.isEmpty()) {
                continue;
            }
            String itemType = resolveItemType(item);
            if (!"RULE".equalsIgnoreCase(itemType) && !"CONDITION".equalsIgnoreCase(itemType)) {
                continue;
            }
            for (Map.Entry<String, Object> entry : item.entrySet()) {
                String key = entry.getKey();
                if (key == null) {
                    continue;
                }
                if ("itemType".equalsIgnoreCase(key) || "name".equalsIgnoreCase(key)
                        || "description".equalsIgnoreCase(key)) {
                    continue;
                }
                merged.put(key, entry.getValue());
            }
        }

        return merged;
    }

    private Integer parseInteger(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number n) {
            return n.intValue();
        }
        if (value instanceof String s) {
            try {
                return Integer.parseInt(s.trim());
            } catch (NumberFormatException ignore) {
                return null;
            }
        }
        return null;
    }

    private LocalDate parseDate(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof LocalDate d) {
            return d;
        }
        if (value instanceof LocalDateTime dt) {
            return dt.toLocalDate();
        }
        if (value instanceof String s) {
            String text = s.trim();
            if (text.isEmpty()) {
                return null;
            }
            try {
                return LocalDate.parse(text);
            } catch (Exception ignored) {
                try {
                    return LocalDateTime.parse(text).toLocalDate();
                } catch (Exception ignored2) {
                    return null;
                }
            }
        }
        return null;
    }
}
