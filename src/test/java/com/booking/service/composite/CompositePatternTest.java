package com.booking.service.composite;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit tests cho Composite Pattern
 * Test ServiceComponent, ServiceItem (Leaf), và ComboComponent (Composite)
 */
class CompositePatternTest {

    // ===================================================================
    // ServiceItem (Leaf) Tests
    // ===================================================================

    @Test
    @DisplayName("ServiceItem - Tính giá đơn lẻ")
    void serviceItem_shouldReturnCorrectPrice() {
        ServiceItem item = new ServiceItem("Phòng họp A", "Phòng họp 10 người",
                new BigDecimal("200000"), "RESOURCE", "res-001");

        assertEquals(new BigDecimal("200000"), item.calculatePrice());
    }

    @Test
    @DisplayName("ServiceItem - Không phải Composite")
    void serviceItem_isNotComposite() {
        ServiceItem item = new ServiceItem("Wifi", "Wifi tốc độ cao",
                new BigDecimal("50000"), "SERVICE", null);

        assertFalse(item.isComposite());
    }

    @Test
    @DisplayName("ServiceItem - toMap chứa đầy đủ thông tin")
    void serviceItem_toMap_shouldContainAllFields() {
        ServiceItem item = new ServiceItem("Máy chiếu", "Epson HD",
                new BigDecimal("100000"), "RESOURCE", "proj-001");

        Map<String, Object> map = item.toMap();
        assertEquals("Máy chiếu", map.get("name"));
        assertEquals("RESOURCE", map.get("itemType"));
        assertEquals(0, new BigDecimal("100000").compareTo(BigDecimal.valueOf((Double) map.get("price"))));
        assertEquals("proj-001", map.get("itemId"));
    }

    @Test
    @DisplayName("ServiceItem - printTree hiển thị đúng format")
    void serviceItem_printTree_shouldShowLeaf() {
        ServiceItem item = new ServiceItem("Spa", "Massage toàn thân",
                new BigDecimal("500000"), "SERVICE", null);

        String tree = item.printTree("  ");
        assertTrue(tree.contains("Spa"));
        assertTrue(tree.contains("500000"));
    }

    // ===================================================================
    // ComboComponent (Composite) Tests
    // ===================================================================

    @Test
    @DisplayName("ComboComponent - Combo rỗng giá = 0")
    void comboComponent_empty_shouldHaveZeroPrice() {
        ComboComponent combo = new ComboComponent("Combo rỗng", "Không có item", 0);

        assertEquals(0, BigDecimal.ZERO.compareTo(combo.calculatePrice()));
        assertTrue(combo.getChildren().isEmpty());
    }

    @Test
    @DisplayName("ComboComponent - Là Composite")
    void comboComponent_isComposite() {
        ComboComponent combo = new ComboComponent("Combo test", "", 0);
        assertTrue(combo.isComposite());
    }

    @Test
    @DisplayName("ComboComponent - Tính tổng giá children (không giảm giá)")
    void comboComponent_noDiscount_shouldSumChildrenPrices() {
        ComboComponent combo = new ComboComponent("Combo meeting", "Gói họp", 0);
        combo.add(new ServiceItem("Phòng họp", "", new BigDecimal("200000"), "RESOURCE", null));
        combo.add(new ServiceItem("Wifi", "", new BigDecimal("50000"), "SERVICE", null));
        combo.add(new ServiceItem("Nước uống", "", new BigDecimal("30000"), "SERVICE", null));

        // 200000 + 50000 + 30000 = 280000
        assertEquals(0, new BigDecimal("280000").compareTo(combo.calculatePrice()));
    }

    @Test
    @DisplayName("ComboComponent - Tính giá với giảm 10%")
    void comboComponent_withDiscount_shouldApplyDiscount() {
        ComboComponent combo = new ComboComponent("Combo VIP", "Gói VIP", 10);
        combo.add(new ServiceItem("Phòng VIP", "", new BigDecimal("500000"), "RESOURCE", null));
        combo.add(new ServiceItem("Spa", "", new BigDecimal("300000"), "SERVICE", null));
        combo.add(new ServiceItem("Buffet", "", new BigDecimal("200000"), "SERVICE", null));

        // Tổng: 1,000,000 → Giảm 10% = 900,000
        BigDecimal expected = new BigDecimal("900000.00");
        assertEquals(0, expected.compareTo(combo.calculatePrice()));
    }

    @Test
    @DisplayName("ComboComponent - Giá gốc trước giảm giá")
    void comboComponent_originalPrice_shouldNotIncludeDiscount() {
        ComboComponent combo = new ComboComponent("Combo", "", 20);
        combo.add(new ServiceItem("Item A", "", new BigDecimal("100000"), "SERVICE", null));
        combo.add(new ServiceItem("Item B", "", new BigDecimal("200000"), "SERVICE", null));

        // Giá gốc = 300000 (không áp dụng giảm giá)
        assertEquals(0, new BigDecimal("300000").compareTo(combo.calculateOriginalPrice()));
        // Giá cuối = 240000 (giảm 20%)
        assertEquals(0, new BigDecimal("240000.00").compareTo(combo.calculatePrice()));
    }

    @Test
    @DisplayName("ComboComponent - Add và Remove children")
    void comboComponent_addRemove_shouldManageChildren() {
        ComboComponent combo = new ComboComponent("Combo", "", 0);
        ServiceItem item1 = new ServiceItem("Item 1", "", new BigDecimal("100000"), "SERVICE", null);
        ServiceItem item2 = new ServiceItem("Item 2", "", new BigDecimal("200000"), "SERVICE", null);

        combo.add(item1);
        combo.add(item2);
        assertEquals(2, combo.getChildren().size());

        combo.remove(item1);
        assertEquals(1, combo.getChildren().size());
        assertEquals(0, new BigDecimal("200000").compareTo(combo.calculatePrice()));
    }

    // ===================================================================
    // Nested Composite Tests (Combo lồng nhau)
    // ===================================================================

    @Test
    @DisplayName("Nested Combo - Tính giá đệ quy 2 cấp")
    void nestedCombo_shouldCalculateRecursively() {
        // Root combo (giảm 5%)
        ComboComponent rootCombo = new ComboComponent("Gói sự kiện", "Event package", 5);

        // Child combo 1: Gói phòng họp (giảm 10%)
        ComboComponent meetingCombo = new ComboComponent("Gói phòng họp", "", 10);
        meetingCombo.add(new ServiceItem("Phòng họp lớn", "", new BigDecimal("500000"), "RESOURCE", null));
        meetingCombo.add(new ServiceItem("Máy chiếu", "", new BigDecimal("100000"), "RESOURCE", null));
        // meetingCombo giá: (500000 + 100000) * 0.9 = 540000

        // Child combo 2: Gói ẩm thực (giảm 15%)
        ComboComponent foodCombo = new ComboComponent("Gói ẩm thực", "", 15);
        foodCombo.add(new ServiceItem("Buffet trưa", "", new BigDecimal("300000"), "SERVICE", null));
        foodCombo.add(new ServiceItem("Nước uống", "", new BigDecimal("50000"), "SERVICE", null));
        // foodCombo giá: (300000 + 50000) * 0.85 = 297500

        // Dịch vụ đơn lẻ
        ServiceItem wifi = new ServiceItem("Wifi", "", new BigDecimal("80000"), "SERVICE", null);

        rootCombo.add(meetingCombo);
        rootCombo.add(foodCombo);
        rootCombo.add(wifi);

        // Root giá: (540000 + 297500 + 80000) * 0.95 = 917500 * 0.95 = 871625
        BigDecimal meetingPrice = new BigDecimal("540000.00");
        BigDecimal foodPrice = new BigDecimal("297500.00");
        BigDecimal wifiPrice = new BigDecimal("80000");

        assertEquals(0, meetingPrice.compareTo(meetingCombo.calculatePrice()));
        assertEquals(0, foodPrice.compareTo(foodCombo.calculatePrice()));

        BigDecimal expectedRoot = meetingPrice.add(foodPrice).add(wifiPrice)
                .multiply(new BigDecimal("0.95"));
        assertEquals(0, expectedRoot.compareTo(rootCombo.calculatePrice()));
    }

    @Test
    @DisplayName("Nested Combo - 3 cấp lồng nhau")
    void deepNestedCombo_shouldCalculateRecursively() {
        // Cấp 3: Gói âm thanh
        ComboComponent audioCombo = new ComboComponent("Gói âm thanh", "", 0);
        audioCombo.add(new ServiceItem("Loa", "", new BigDecimal("100000"), "RESOURCE", null));
        audioCombo.add(new ServiceItem("Mic", "", new BigDecimal("50000"), "RESOURCE", null));
        // audioCombo = 150000

        // Cấp 2: Gói thiết bị (chứa gói âm thanh + máy chiếu)
        ComboComponent equipCombo = new ComboComponent("Gói thiết bị", "", 10);
        equipCombo.add(audioCombo);
        equipCombo.add(new ServiceItem("Máy chiếu", "", new BigDecimal("200000"), "RESOURCE", null));
        // equipCombo = (150000 + 200000) * 0.9 = 315000

        // Cấp 1: Gói tổng
        ComboComponent rootCombo = new ComboComponent("Gói tổng", "", 5);
        rootCombo.add(equipCombo);
        rootCombo.add(new ServiceItem("Phòng họp", "", new BigDecimal("500000"), "RESOURCE", null));
        // rootCombo = (315000 + 500000) * 0.95 = 815000 * 0.95 = 774250

        BigDecimal expectedEquip = new BigDecimal("315000.00");
        assertEquals(0, expectedEquip.compareTo(equipCombo.calculatePrice()));

        BigDecimal expectedRoot = new BigDecimal("315000.00").add(new BigDecimal("500000"))
                .multiply(new BigDecimal("0.95"));
        assertEquals(0, expectedRoot.compareTo(rootCombo.calculatePrice()));
    }

    @Test
    @DisplayName("ComboComponent - toMap chứa children đệ quy")
    void comboComponent_toMap_shouldContainNestedChildren() {
        ComboComponent combo = new ComboComponent("Root", "Root combo", 10);
        combo.add(new ServiceItem("Item A", "", new BigDecimal("100000"), "SERVICE", null));

        ComboComponent child = new ComboComponent("Child combo", "", 5);
        child.add(new ServiceItem("Item B", "", new BigDecimal("200000"), "RESOURCE", null));
        combo.add(child);

        Map<String, Object> map = combo.toMap();
        assertEquals("Root", map.get("name"));
        assertEquals("COMBO", map.get("itemType"));
        assertEquals(10, map.get("discountPercent"));
        assertNotNull(map.get("children"));
    }

    @Test
    @DisplayName("ComboComponent - printTree hiển thị cấu trúc cây")
    void comboComponent_printTree_shouldShowHierarchy() {
        ComboComponent combo = new ComboComponent("Root Combo", "", 10);
        combo.add(new ServiceItem("Phòng họp", "", new BigDecimal("200000"), "RESOURCE", null));

        ComboComponent child = new ComboComponent("Sub Combo", "", 5);
        child.add(new ServiceItem("Wifi", "", new BigDecimal("50000"), "SERVICE", null));
        combo.add(child);

        String tree = combo.printTree("");
        assertTrue(tree.contains("Root Combo"));
        assertTrue(tree.contains("Phòng họp"));
        assertTrue(tree.contains("Sub Combo"));
        assertTrue(tree.contains("Wifi"));
    }

    @Test
    @DisplayName("ComboComponent - Giảm giá 100% → giá = 0")
    void comboComponent_fullDiscount_shouldBeZero() {
        ComboComponent combo = new ComboComponent("Free combo", "", 100);
        combo.add(new ServiceItem("Item X", "", new BigDecimal("999999"), "SERVICE", null));

        assertEquals(0, BigDecimal.ZERO.compareTo(combo.calculatePrice()));
    }

    @Test
    @DisplayName("ComboComponent - Giảm giá 0% → giá nguyên")
    void comboComponent_zeroDiscount_shouldKeepFullPrice() {
        ComboComponent combo = new ComboComponent("Normal combo", "", 0);
        combo.add(new ServiceItem("Item", "", new BigDecimal("150000"), "SERVICE", null));

        assertEquals(0, new BigDecimal("150000").compareTo(combo.calculatePrice()));
    }
}
