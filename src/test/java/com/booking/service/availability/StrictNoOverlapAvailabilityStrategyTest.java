package com.booking.service.availability;

import com.booking.entity.Resource;
import com.booking.repository.BookingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("Strict availability với cleanup buffer")
class StrictNoOverlapAvailabilityStrategyTest {

    @Mock
    private BookingRepository bookingRepository;

    private StrictNoOverlapAvailabilityStrategy strategy;
    private Resource resource;

    @BeforeEach
    void setUp() {
        strategy = new StrictNoOverlapAvailabilityStrategy(bookingRepository);
        ReflectionTestUtils.setField(strategy, "defaultCleanupBufferMinutes", 1);

        resource = new Resource("Sân A", "SPORTS_FIELD", new BigDecimal("100000"));
        resource.setId(UUID.fromString("00000000-0000-0000-0000-000000000001"));
    }

    @Test
    @DisplayName("Chặn booking bắt đầu đúng 10:30 khi có đệm 1 phút")
    void shouldBlockWhenStartExactlyAtPreviousEndWithOneMinuteBuffer() {
        resource.setDynamicAttributes(Map.of("cleanupBufferMinutes", 1));

        LocalDateTime newStart = LocalDateTime.of(2026, 3, 25, 10, 30);
        LocalDateTime newEnd = LocalDateTime.of(2026, 3, 25, 11, 30);

        when(bookingRepository.countOverlappingBookings(resource.getId(), newStart.minusMinutes(1),
                newEnd.plusMinutes(1)))
                .thenReturn(1L);

        AvailabilityCheckResult result = strategy.check(resource, newStart, newEnd);

        assertFalse(result.isAvailable());
        verify(bookingRepository).countOverlappingBookings(resource.getId(), newStart.minusMinutes(1),
                newEnd.plusMinutes(1));
    }

    @Test
    @DisplayName("Cho phép booking bắt đầu 10:31 khi đệm 1 phút")
    void shouldAllowWhenStartAfterBufferWindow() {
        resource.setDynamicAttributes(Map.of("cleanupBufferMinutes", 1));

        LocalDateTime newStart = LocalDateTime.of(2026, 3, 25, 10, 31);
        LocalDateTime newEnd = LocalDateTime.of(2026, 3, 25, 11, 31);

        when(bookingRepository.countOverlappingBookings(resource.getId(), newStart.minusMinutes(1),
                newEnd.plusMinutes(1)))
                .thenReturn(0L);

        AvailabilityCheckResult result = strategy.check(resource, newStart, newEnd);

        assertTrue(result.isAvailable());
        verify(bookingRepository).countOverlappingBookings(resource.getId(), newStart.minusMinutes(1),
                newEnd.plusMinutes(1));
    }

    @Test
    @DisplayName("Dùng buffer mặc định khi resource chưa cấu hình")
    void shouldUseDefaultCleanupBufferWhenDynamicAttributesMissing() {
        resource.setDynamicAttributes(Map.of());

        LocalDateTime newStart = LocalDateTime.of(2026, 3, 25, 10, 31);
        LocalDateTime newEnd = LocalDateTime.of(2026, 3, 25, 11, 0);

        when(bookingRepository.countOverlappingBookings(resource.getId(), newStart.minusMinutes(1),
                newEnd.plusMinutes(1)))
                .thenReturn(0L);

        AvailabilityCheckResult result = strategy.check(resource, newStart, newEnd);

        assertTrue(result.isAvailable());
        verify(bookingRepository).countOverlappingBookings(resource.getId(), newStart.minusMinutes(1),
                newEnd.plusMinutes(1));
    }
}
