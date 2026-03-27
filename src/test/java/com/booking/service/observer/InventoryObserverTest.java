package com.booking.service.observer;

import com.booking.entity.Booking;
import com.booking.entity.Resource;
import com.booking.entity.SystemLog;
import com.booking.event.BookingCancelledEvent;
import com.booking.event.BookingSuccessEvent;
import com.booking.event.observer.InventoryObserver;
import com.booking.repository.BookingRepository;
import com.booking.repository.ResourceRepository;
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
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Unit tests cho InventoryObserver
 * Test logic trừ kho thực tế và phục hồi kho khi cancel
 */
@ExtendWith(MockitoExtension.class)
class InventoryObserverTest {

    @Mock
    private ResourceRepository resourceRepository;

    @Mock
    private BookingRepository bookingRepository;

    @Mock
    private SystemLogRepository systemLogRepository;

    @InjectMocks
    private InventoryObserver inventoryObserver;

    private Resource resource;
    private Booking booking;
    private UUID resourceId;
    private UUID bookingId;

    @BeforeEach
    void setUp() {
        resourceId = UUID.randomUUID();
        bookingId = UUID.randomUUID();

        resource = new Resource("Sân bóng A1", "FOOTBALL_FIELD", new BigDecimal("200000"));
        resource.setId(resourceId);
        resource.setStatus("AVAILABLE");
        resource.setDynamicAttributes(new HashMap<>());

        booking = new Booking();
        booking.setId(bookingId);
        booking.setResource(resource);
        booking.setCustomerName("Nguyễn Văn A");
        booking.setCustomerEmail("a@test.com");
        booking.setStartTime(LocalDateTime.of(2026, 3, 1, 8, 0));
        booking.setEndTime(LocalDateTime.of(2026, 3, 1, 10, 0));
        booking.setTotalPrice(new BigDecimal("400000"));
        booking.setStatus("PENDING");
    }

    // ===================================================================
    // BOOKING SUCCESS → TRỪ KHO
    // ===================================================================

    @Test
    @DisplayName("Trừ kho - Resource capacity=1, booking đầu tiên → BOOKED")
    void onBookingSuccess_singleCapacity_firstBooking_shouldMarkBooked() {
        // maxCapacity mặc định = 1, overlapping = 1 (booking vừa tạo)
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(1L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingSuccessEvent event = new BookingSuccessEvent(booking);
        inventoryObserver.onBookingSuccess(event);

        // Resource phải chuyển sang BOOKED (1/1 slot đã dùng)
        assertEquals("BOOKED", resource.getStatus());
        verify(resourceRepository).save(resource);
    }

    @Test
    @DisplayName("Trừ kho - Resource capacity=3, booking đầu tiên → vẫn AVAILABLE")
    void onBookingSuccess_multiCapacity_belowLimit_shouldStayAvailable() {
        // maxCapacity = 3, chỉ có 1 booking
        resource.getDynamicAttributes().put("maxCapacity", 3);
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(1L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingSuccessEvent event = new BookingSuccessEvent(booking);
        inventoryObserver.onBookingSuccess(event);

        // Vẫn AVAILABLE vì 1/3 slot
        assertEquals("AVAILABLE", resource.getStatus());
    }

    @Test
    @DisplayName("Trừ kho - Resource capacity=3, booking thứ 3 → BOOKED")
    void onBookingSuccess_multiCapacity_atLimit_shouldMarkBooked() {
        resource.getDynamicAttributes().put("maxCapacity", 3);
        // 3 booking trùng thời gian = đầy capacity
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(3L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingSuccessEvent event = new BookingSuccessEvent(booking);
        inventoryObserver.onBookingSuccess(event);

        assertEquals("BOOKED", resource.getStatus());
    }

    @Test
    @DisplayName("Trừ kho - Cập nhật thống kê totalBookings và totalRevenue")
    void onBookingSuccess_shouldUpdateStatistics() {
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(1L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingSuccessEvent event = new BookingSuccessEvent(booking);
        inventoryObserver.onBookingSuccess(event);

        Map<String, Object> attrs = resource.getDynamicAttributes();
        assertEquals(1, attrs.get("totalBookings"));
        assertEquals(400000.0, attrs.get("totalRevenue"));
        assertEquals(1L, attrs.get("currentLoad"));
        assertEquals(bookingId.toString(), attrs.get("lastBookingId"));
        assertEquals("Nguyễn Văn A", attrs.get("lastBookedBy"));
    }

    @Test
    @DisplayName("Trừ kho - Tích lũy thống kê qua nhiều booking")
    void onBookingSuccess_shouldAccumulateStatistics() {
        // Giả lập đã có 2 booking trước đó
        resource.getDynamicAttributes().put("totalBookings", 2);
        resource.getDynamicAttributes().put("totalRevenue", 800000.0);
        resource.getDynamicAttributes().put("maxCapacity", 5);

        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(3L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingSuccessEvent event = new BookingSuccessEvent(booking);
        inventoryObserver.onBookingSuccess(event);

        Map<String, Object> attrs = resource.getDynamicAttributes();
        assertEquals(3, attrs.get("totalBookings"));        // 2 + 1
        assertEquals(1200000.0, attrs.get("totalRevenue"));  // 800000 + 400000
        assertEquals(3L, attrs.get("currentLoad"));
    }

    @Test
    @DisplayName("Trừ kho - Ghi SystemLog với action=DEDUCT")
    void onBookingSuccess_shouldWriteSystemLog() {
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(1L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingSuccessEvent event = new BookingSuccessEvent(booking);
        inventoryObserver.onBookingSuccess(event);

        ArgumentCaptor<SystemLog> logCaptor = ArgumentCaptor.forClass(SystemLog.class);
        verify(systemLogRepository).save(logCaptor.capture());

        SystemLog savedLog = logCaptor.getValue();
        assertEquals("INVENTORY", savedLog.getType());
        assertEquals("InventoryObserver", savedLog.getObserver());
        assertEquals("InventoryDeducted", savedLog.getEvent());
        assertEquals("SUCCESS", savedLog.getStatus());
        assertEquals(bookingId, savedLog.getBookingId());
        assertEquals("DEDUCT", savedLog.getDetails().get("action"));
    }

    @Test
    @DisplayName("Trừ kho - Lỗi → ghi error log")
    void onBookingSuccess_onError_shouldWriteErrorLog() {
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any()))
                .thenThrow(new RuntimeException("DB connection failed"));
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingSuccessEvent event = new BookingSuccessEvent(booking);
        inventoryObserver.onBookingSuccess(event);

        // Phải ghi error log
        ArgumentCaptor<SystemLog> logCaptor = ArgumentCaptor.forClass(SystemLog.class);
        verify(systemLogRepository).save(logCaptor.capture());

        SystemLog errorLog = logCaptor.getValue();
        assertEquals("FAILED", errorLog.getStatus());
        assertTrue(errorLog.getMessage().contains("DB connection failed"));
    }

    // ===================================================================
    // BOOKING CANCELLED → PHỤC HỒI KHO
    // ===================================================================

    @Test
    @DisplayName("Phục hồi kho - Cancel khi BOOKED → AVAILABLE")
    void onBookingCancelled_resourceBooked_shouldRestoreAvailable() {
        resource.setStatus("BOOKED");
        // Sau khi cancel, không còn booking nào trùng → 0/1
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(0L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCancelledEvent event = new BookingCancelledEvent(booking, "Khách hủy");
        inventoryObserver.onBookingCancelled(event);

        assertEquals("AVAILABLE", resource.getStatus());
    }

    @Test
    @DisplayName("Phục hồi kho - Cancel nhưng vẫn còn booking khác → giữ BOOKED")
    void onBookingCancelled_stillHasOtherBookings_shouldStayBooked() {
        resource.setStatus("BOOKED");
        // Vẫn còn 1 booking trùng thời gian (capacity = 1)
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(1L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCancelledEvent event = new BookingCancelledEvent(booking, "Khách hủy");
        inventoryObserver.onBookingCancelled(event);

        // Vẫn BOOKED vì 1/1 slot
        assertEquals("BOOKED", resource.getStatus());
    }

    @Test
    @DisplayName("Phục hồi kho - Capacity=3, cancel → dưới capacity → AVAILABLE")
    void onBookingCancelled_multiCapacity_belowLimit_shouldRestoreAvailable() {
        resource.setStatus("BOOKED");
        resource.getDynamicAttributes().put("maxCapacity", 3);
        // Sau cancel còn 2 booking → 2/3 slot = còn trống
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(2L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCancelledEvent event = new BookingCancelledEvent(booking, "Đổi lịch");
        inventoryObserver.onBookingCancelled(event);

        assertEquals("AVAILABLE", resource.getStatus());
    }

    @Test
    @DisplayName("Phục hồi kho - Cập nhật thống kê cancelledBookings")
    void onBookingCancelled_shouldUpdateCancelStatistics() {
        resource.setStatus("BOOKED");
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(0L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCancelledEvent event = new BookingCancelledEvent(booking, "Khách hủy");
        inventoryObserver.onBookingCancelled(event);

        Map<String, Object> attrs = resource.getDynamicAttributes();
        assertEquals(1, attrs.get("cancelledBookings"));
        assertEquals(0L, attrs.get("currentLoad"));
        assertEquals("Khách hủy", attrs.get("lastCancelReason"));
    }

    @Test
    @DisplayName("Phục hồi kho - Ghi SystemLog với action=RESTORE")
    void onBookingCancelled_shouldWriteSystemLog() {
        resource.setStatus("BOOKED");
        when(bookingRepository.countOverlappingBookings(eq(resourceId), any(), any())).thenReturn(0L);
        when(resourceRepository.save(any(Resource.class))).thenReturn(resource);
        when(systemLogRepository.save(any(SystemLog.class))).thenReturn(new SystemLog());

        BookingCancelledEvent event = new BookingCancelledEvent(booking, "Lý do test");
        inventoryObserver.onBookingCancelled(event);

        ArgumentCaptor<SystemLog> logCaptor = ArgumentCaptor.forClass(SystemLog.class);
        verify(systemLogRepository).save(logCaptor.capture());

        SystemLog savedLog = logCaptor.getValue();
        assertEquals("INVENTORY", savedLog.getType());
        assertEquals("InventoryRestored", savedLog.getEvent());
        assertEquals("SUCCESS", savedLog.getStatus());
        assertEquals("RESTORE", savedLog.getDetails().get("action"));
        assertEquals("Lý do test", savedLog.getDetails().get("cancelReason"));
    }

    // ===================================================================
    // Observer Name
    // ===================================================================

    @Test
    @DisplayName("getObserverName trả về 'InventoryObserver'")
    void getObserverName_shouldReturnCorrectName() {
        assertEquals("InventoryObserver", inventoryObserver.getObserverName());
    }
}
