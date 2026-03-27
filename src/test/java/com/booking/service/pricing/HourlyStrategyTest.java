package com.booking.service.pricing;

import com.booking.entity.Resource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit Test cho HourlyStrategy - Kiểm tra logic tính giá theo giờ
 * 
 * Test Cases:
 * 1. Tính giá cho số giờ nguyên (2 giờ, 5 giờ...)
 * 2. Tính giá cho số giờ có phần lẻ (làm tròn lên)
 * 3. Validate input null
 * 4. Validate thời gian không hợp lệ
 * 5. Validate giá cơ bản âm hoặc = 0
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@DisplayName("Unit Test - HourlyStrategy (Tính giá theo giờ)")
class HourlyStrategyTest {

    private HourlyStrategy hourlyStrategy;
    private Resource resource;

    /**
     * Khởi tạo trước mỗi test case
     * Tạo một tài nguyên mẫu với giá 100,000 VNĐ/giờ
     */
    @BeforeEach
    void setUp() {
        hourlyStrategy = new HourlyStrategy();

        // Tạo resource mẫu: Sân bóng A1, giá 100,000 VNĐ/giờ
        resource = new Resource();
        resource.setName("Sân bóng A1");
        resource.setType("FOOTBALL_FIELD");
        resource.setBasePrice(new BigDecimal("100000")); // 100k VNĐ/giờ
    }

    /**
     * Test Case 1: Tính giá cho 2 giờ chẵn
     * 
     * Input:
     * - Giá cơ bản: 100,000 VNĐ/giờ
     * - Thời gian: 10:00 -> 12:00 (2 giờ)
     * 
     * Expected: 100,000 × 2 = 200,000 VNĐ
     */
    @Test
    @DisplayName("Tính giá cho 2 giờ chẵn - Kết quả 200,000 VNĐ")
    void testCalculatePrice_TwoHours() {
        // Arrange (Chuẩn bị dữ liệu)
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 10, 0); // 10:00
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 12, 0); // 12:00

        // Act (Thực thi)
        BigDecimal price = hourlyStrategy.calculatePrice(resource, startTime, endTime);

        // Assert (Kiểm tra kết quả)
        assertEquals(new BigDecimal("200000.00"), price,
                "Giá 2 giờ phải bằng 200,000 VNĐ");
    }

    /**
     * Test Case 2: Tính giá cho 5 giờ chẵn
     * 
     * Input:
     * - Giá cơ bản: 100,000 VNĐ/giờ
     * - Thời gian: 08:00 -> 13:00 (5 giờ)
     * 
     * Expected: 100,000 × 5 = 500,000 VNĐ
     */
    @Test
    @DisplayName("Tính giá cho 5 giờ chẵn - Kết quả 500,000 VNĐ")
    void testCalculatePrice_FiveHours() {
        // Arrange
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 8, 0); // 08:00
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 13, 0); // 13:00

        // Act
        BigDecimal price = hourlyStrategy.calculatePrice(resource, startTime, endTime);

        // Assert
        assertEquals(new BigDecimal("500000.00"), price,
                "Giá 5 giờ phải bằng 500,000 VNĐ");
    }

    /**
     * Test Case 3: Tính giá cho 2 giờ 30 phút (làm tròn lên 3 giờ)
     * 
     * Input:
     * - Giá cơ bản: 100,000 VNĐ/giờ
     * - Thời gian: 10:00 -> 12:30 (2.5 giờ)
     * 
     * Expected: Làm tròn LÊN = 3 giờ → 100,000 × 3 = 300,000 VNĐ
     */
    @Test
    @DisplayName("Tính giá cho 2.5 giờ - Làm tròn lên 3 giờ = 300,000 VNĐ")
    void testCalculatePrice_TwoAndHalfHours_RoundUp() {
        // Arrange
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 10, 0); // 10:00
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 12, 30); // 12:30

        // Act
        BigDecimal price = hourlyStrategy.calculatePrice(resource, startTime, endTime);

        // Assert
        assertEquals(new BigDecimal("300000.00"), price,
                "Giá 2.5 giờ phải làm tròn lên 3 giờ = 300,000 VNĐ");
    }

    /**
     * Test Case 4: Tính giá cho 1 giờ 15 phút (làm tròn lên 2 giờ)
     * 
     * Input:
     * - Giá cơ bản: 100,000 VNĐ/giờ
     * - Thời gian: 10:00 -> 11:15 (1.25 giờ)
     * 
     * Expected: Làm tròn LÊN = 2 giờ → 100,000 × 2 = 200,000 VNĐ
     */
    @Test
    @DisplayName("Tính giá cho 1.25 giờ - Làm tròn lên 2 giờ = 200,000 VNĐ")
    void testCalculatePrice_OneAndQuarterHours_RoundUp() {
        // Arrange
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 10, 0); // 10:00
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 11, 15); // 11:15

        // Act
        BigDecimal price = hourlyStrategy.calculatePrice(resource, startTime, endTime);

        // Assert
        assertEquals(new BigDecimal("200000.00"), price,
                "Giá 1.25 giờ phải làm tròn lên 2 giờ = 200,000 VNĐ");
    }

    /**
     * Test Case 5: Validate - Resource null phải throw exception
     */
    @Test
    @DisplayName("Resource null phải ném IllegalArgumentException")
    void testCalculatePrice_NullResource_ThrowsException() {
        // Arrange
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 10, 0);
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 12, 0);

        // Act & Assert
        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> hourlyStrategy.calculatePrice(null, startTime, endTime),
                "Phải ném exception khi resource null");

        assertTrue(exception.getMessage().contains("null"),
                "Message phải chứa từ 'null'");
    }

    /**
     * Test Case 6: Validate - Start time null phải throw exception
     */
    @Test
    @DisplayName("Start time null phải ném IllegalArgumentException")
    void testCalculatePrice_NullStartTime_ThrowsException() {
        // Arrange
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 12, 0);

        // Act & Assert
        assertThrows(
                IllegalArgumentException.class,
                () -> hourlyStrategy.calculatePrice(resource, null, endTime),
                "Phải ném exception khi startTime null");
    }

    /**
     * Test Case 7: Validate - End time trước start time phải throw exception
     */
    @Test
    @DisplayName("End time trước start time phải ném IllegalArgumentException")
    void testCalculatePrice_EndTimeBeforeStartTime_ThrowsException() {
        // Arrange
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 12, 0); // 12:00
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 10, 0); // 10:00 (sớm hơn)

        // Act & Assert
        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> hourlyStrategy.calculatePrice(resource, startTime, endTime),
                "Phải ném exception khi endTime trước startTime");

        assertTrue(exception.getMessage().contains("sau"),
                "Message phải chứa từ 'sau'");
    }

    /**
     * Test Case 8: Validate - End time bằng start time phải throw exception
     */
    @Test
    @DisplayName("End time bằng start time phải ném IllegalArgumentException")
    void testCalculatePrice_EndTimeEqualsStartTime_ThrowsException() {
        // Arrange
        LocalDateTime time = LocalDateTime.of(2026, 1, 9, 10, 0);

        // Act & Assert
        assertThrows(
                IllegalArgumentException.class,
                () -> hourlyStrategy.calculatePrice(resource, time, time),
                "Phải ném exception khi endTime bằng startTime");
    }

    /**
     * Test Case 9: Validate - Giá cơ bản = 0 phải throw exception
     */
    @Test
    @DisplayName("Giá cơ bản = 0 phải ném IllegalArgumentException")
    void testCalculatePrice_ZeroBasePrice_ThrowsException() {
        // Arrange
        resource.setBasePrice(BigDecimal.ZERO);
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 10, 0);
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 12, 0);

        // Act & Assert
        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> hourlyStrategy.calculatePrice(resource, startTime, endTime),
                "Phải ném exception khi giá cơ bản = 0");

        assertTrue(exception.getMessage().contains("lớn hơn 0"),
                "Message phải chứa 'lớn hơn 0'");
    }

    /**
     * Test Case 10: Validate - Giá cơ bản âm phải throw exception
     */
    @Test
    @DisplayName("Giá cơ bản âm phải ném IllegalArgumentException")
    void testCalculatePrice_NegativeBasePrice_ThrowsException() {
        // Arrange
        resource.setBasePrice(new BigDecimal("-100000"));
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 10, 0);
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 12, 0);

        // Act & Assert
        assertThrows(
                IllegalArgumentException.class,
                () -> hourlyStrategy.calculatePrice(resource, startTime, endTime),
                "Phải ném exception khi giá cơ bản âm");
    }

    /**
     * Test Case 11: Kiểm tra tên strategy
     */
    @Test
    @DisplayName("Strategy name phải là HOURLY")
    void testGetStrategyName() {
        assertEquals("HOURLY", hourlyStrategy.getStrategyName(),
                "Tên strategy phải là HOURLY");
    }

    /**
     * Test Case 12: Tính số giờ với helper method
     */
    @Test
    @DisplayName("Calculate hours helper method - 3 giờ")
    void testCalculateHours() {
        // Arrange
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 10, 0);
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 13, 0);

        // Act
        long hours = hourlyStrategy.calculateHours(startTime, endTime);

        // Assert
        assertEquals(3, hours, "Phải tính được 3 giờ");
    }

    /**
     * Test Case 13: Helper method làm tròn lên
     */
    @Test
    @DisplayName("Calculate hours helper method - 2.5 giờ làm tròn lên 3")
    void testCalculateHours_RoundUp() {
        // Arrange
        LocalDateTime startTime = LocalDateTime.of(2026, 1, 9, 10, 0);
        LocalDateTime endTime = LocalDateTime.of(2026, 1, 9, 12, 30);

        // Act
        long hours = hourlyStrategy.calculateHours(startTime, endTime);

        // Assert
        assertEquals(3, hours, "2.5 giờ phải làm tròn lên 3 giờ");
    }
}
