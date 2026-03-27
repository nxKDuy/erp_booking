package com.booking.service.observer;

import com.booking.entity.*;
import com.booking.event.BookingCompletedEvent;
import com.booking.event.observer.MaterialDeductionObserver;
import com.booking.repository.MaterialRepository;
import com.booking.repository.MaterialUsageLogRepository;
import com.booking.repository.SystemLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Unit tests cho MaterialDeductionObserver
 * Test logic trừ vật tư khi booking hoàn thành (COMPLETED)
 */
@ExtendWith(MockitoExtension.class)
class MaterialDeductionObserverTest {

    @Mock
    private MaterialRepository materialRepository;

    @Mock
    private MaterialUsageLogRepository usageLogRepository;

    @Mock
    private SystemLogRepository systemLogRepository;

    @InjectMocks
    private MaterialDeductionObserver observer;

    private Resource resource;
    private Booking booking;
    private User owner;
    private UUID resourceId;
    private UUID bookingId;

    @BeforeEach
    void setUp() {
        resourceId = UUID.randomUUID();
        bookingId = UUID.randomUUID();
        UUID ownerId = UUID.randomUUID();

        owner = new User("admin", "password");
        owner.setId(ownerId);

        resource = new Resource("Phòng Deluxe 201", "HOTEL_ROOM", new BigDecimal("1000000"));
        resource.setId(resourceId);
        resource.setStatus("AVAILABLE");

        booking = new Booking();
        booking.setId(bookingId);
        booking.setResource(resource);
        booking.setCustomerName("Nguyễn Văn A");
        booking.setCustomerEmail("a@test.com");
        booking.setStartTime(LocalDateTime.of(2026, 3, 1, 14, 0));
        booking.setEndTime(LocalDateTime.of(2026, 3, 2, 12, 0));
        booking.setTotalPrice(new BigDecimal("1000000"));
        booking.setStatus("COMPLETED");
        booking.setOwner(owner);
    }

    // ===================================================================
    // AUTO_DEDUCT Tests
    // ===================================================================

    @Test
    @DisplayName("AUTO_DEDUCT - Trừ stock ngay khi booking completed")
    void onBookingCompleted_autoDeduct_shouldDeductStockImmediately() {
        Material towel = createMaterial("Khăn tắm", "cái", 2, 50, "AUTO_DEDUCT");

        when(materialRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId()))
                .thenReturn(List.of(towel));
        when(materialRepository.save(any(Material.class))).thenReturn(towel);
        when(usageLogRepository.save(any(MaterialUsageLog.class))).thenReturn(new MaterialUsageLog());
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCompletedEvent event = new BookingCompletedEvent(booking);
        observer.onBookingCompleted(event);

        // Stock phải giảm: 50 - 2 = 48
        assertEquals(48, towel.getStockQuantity());
        verify(materialRepository).save(towel);

        // Phải tạo log DEDUCTED
        ArgumentCaptor<MaterialUsageLog> logCaptor = ArgumentCaptor.forClass(MaterialUsageLog.class);
        verify(usageLogRepository).save(logCaptor.capture());

        MaterialUsageLog savedLog = logCaptor.getValue();
        assertEquals("DEDUCTED", savedLog.getStatus());
        assertEquals("AUTO_DEDUCT", savedLog.getDeductionMode());
        assertEquals(2, savedLog.getQuantityUsed());
    }

    @Test
    @DisplayName("AUTO_DEDUCT - Stock không đủ → ghi log INSUFFICIENT_STOCK")
    void onBookingCompleted_autoDeduct_insufficientStock_shouldLogWarning() {
        Material water = createMaterial("Nước suối", "chai", 3, 1, "AUTO_DEDUCT");

        when(materialRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId()))
                .thenReturn(List.of(water));
        when(usageLogRepository.save(any(MaterialUsageLog.class))).thenReturn(new MaterialUsageLog());
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCompletedEvent event = new BookingCompletedEvent(booking);
        observer.onBookingCompleted(event);

        // Stock không được trừ (không đủ)
        assertEquals(1, water.getStockQuantity());
        verify(materialRepository, never()).save(water);

        // Phải tạo log INSUFFICIENT_STOCK
        ArgumentCaptor<MaterialUsageLog> logCaptor = ArgumentCaptor.forClass(MaterialUsageLog.class);
        verify(usageLogRepository).save(logCaptor.capture());
        assertEquals("INSUFFICIENT_STOCK", logCaptor.getValue().getStatus());
    }

    // ===================================================================
    // CONFIRM_REQUIRED Tests
    // ===================================================================

    @Test
    @DisplayName("CONFIRM_REQUIRED - Tạo log PENDING_CONFIRM, không trừ stock")
    void onBookingCompleted_confirmRequired_shouldCreatePendingLog() {
        Material minibar = createMaterial("Nước ngọt minibar", "chai", 2, 100, "CONFIRM_REQUIRED");

        when(materialRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId()))
                .thenReturn(List.of(minibar));
        when(usageLogRepository.save(any(MaterialUsageLog.class))).thenReturn(new MaterialUsageLog());
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCompletedEvent event = new BookingCompletedEvent(booking);
        observer.onBookingCompleted(event);

        // Stock KHÔNG được trừ (chờ xác nhận)
        assertEquals(100, minibar.getStockQuantity());
        verify(materialRepository, never()).save(minibar);

        // Phải tạo log PENDING_CONFIRM
        ArgumentCaptor<MaterialUsageLog> logCaptor = ArgumentCaptor.forClass(MaterialUsageLog.class);
        verify(usageLogRepository).save(logCaptor.capture());

        MaterialUsageLog savedLog = logCaptor.getValue();
        assertEquals("PENDING_CONFIRM", savedLog.getStatus());
        assertEquals("CONFIRM_REQUIRED", savedLog.getDeductionMode());
        assertEquals(2, savedLog.getQuantityUsed());
    }

    // ===================================================================
    // Mixed Materials Tests
    // ===================================================================

    @Test
    @DisplayName("Mixed - Cả AUTO_DEDUCT và CONFIRM_REQUIRED cùng resource type")
    void onBookingCompleted_mixedMaterials_shouldHandleBoth() {
        Material towel = createMaterial("Khăn tắm", "cái", 2, 50, "AUTO_DEDUCT");
        Material minibar = createMaterial("Bia Heineken", "lon", 1, 30, "CONFIRM_REQUIRED");

        when(materialRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId()))
                .thenReturn(List.of(towel, minibar));
        when(materialRepository.save(any(Material.class))).thenReturn(towel);
        when(usageLogRepository.save(any(MaterialUsageLog.class))).thenReturn(new MaterialUsageLog());
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCompletedEvent event = new BookingCompletedEvent(booking);
        observer.onBookingCompleted(event);

        // Khăn tắm AUTO_DEDUCT → trừ stock
        assertEquals(48, towel.getStockQuantity());
        verify(materialRepository).save(towel);

        // Bia minibar CONFIRM_REQUIRED → không trừ stock
        assertEquals(30, minibar.getStockQuantity());

        // Phải tạo 2 usage logs
        verify(usageLogRepository, times(2)).save(any(MaterialUsageLog.class));
    }

    // ===================================================================
    // No Materials Tests
    // ===================================================================

    @Test
    @DisplayName("Không có vật tư cho resource type → bỏ qua")
    void onBookingCompleted_noMaterials_shouldDoNothing() {
        when(materialRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId()))
                .thenReturn(List.of());

        BookingCompletedEvent event = new BookingCompletedEvent(booking);
        observer.onBookingCompleted(event);

        // Không tạo usage log nào
        verify(usageLogRepository, never()).save(any());
        // Không ghi system log
        verify(systemLogRepository, never()).save(any());
    }

    // ===================================================================
    // SystemLog Tests
    // ===================================================================

    @Test
    @DisplayName("Ghi SystemLog với action=MATERIAL_PROCESS")
    void onBookingCompleted_shouldWriteSystemLog() {
        Material towel = createMaterial("Khăn tắm", "cái", 1, 10, "AUTO_DEDUCT");
        Material minibar = createMaterial("Coca Cola", "lon", 1, 20, "CONFIRM_REQUIRED");

        when(materialRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId()))
                .thenReturn(List.of(towel, minibar));
        when(materialRepository.save(any(Material.class))).thenReturn(towel);
        when(usageLogRepository.save(any(MaterialUsageLog.class))).thenReturn(new MaterialUsageLog());
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCompletedEvent event = new BookingCompletedEvent(booking);
        observer.onBookingCompleted(event);

        ArgumentCaptor<SystemLog> sysLogCaptor = ArgumentCaptor.forClass(SystemLog.class);
        verify(systemLogRepository).save(sysLogCaptor.capture());

        SystemLog sysLog = sysLogCaptor.getValue();
        assertEquals("MATERIAL", sysLog.getType());
        assertEquals("MaterialDeductionObserver", sysLog.getObserver());
        assertEquals("MaterialProcessed", sysLog.getEvent());
        assertEquals("SUCCESS", sysLog.getStatus());
        assertEquals("MATERIAL_PROCESS", sysLog.getDetails().get("action"));
        assertEquals(1, sysLog.getDetails().get("autoDeducted"));
        assertEquals(1, sysLog.getDetails().get("pendingConfirm"));
    }

    // ===================================================================
    // Observer Name
    // ===================================================================

    @Test
    @DisplayName("getObserverName trả về 'MaterialDeductionObserver'")
    void getObserverName_shouldReturnCorrectName() {
        assertEquals("MaterialDeductionObserver", observer.getObserverName());
    }

    // ===================================================================
    // Helper
    // ===================================================================

    private Material createMaterial(String name, String unit, int qtyPerBooking,
            int stock, String deductionMode) {
        ResourceType hotelType = new ResourceType("HOTEL_ROOM", "Phòng khách sạn");
        hotelType.setId(UUID.randomUUID());
        hotelType.setOwner(owner);

        Material material = new Material(name, unit, qtyPerBooking, deductionMode);
        material.setId(UUID.randomUUID());
        material.setStockQuantity(stock);
        material.setUnitPrice(new BigDecimal("10000"));
        material.setResourceType(hotelType);
        material.setOwner(owner);
        material.setStatus("ACTIVE");
        return material;
    }
}
