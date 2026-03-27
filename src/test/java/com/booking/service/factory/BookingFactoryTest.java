package com.booking.service.factory;

import com.booking.dto.BookingRequest;
import com.booking.entity.Booking;
import com.booking.entity.Resource;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Unit Test cho BookingFactory - Factory Method Pattern
 *
 * Kiểm tra:
 * 1. HourlyBookingFactory tạo booking theo giờ đúng
 * 2. DailyBookingFactory tạo booking theo ngày đúng
 * 3. Validate input cho từng loại factory
 *
 * @author Dynamic Booking Team
 * @version 1.0
 */
@DisplayName("Unit Test - BookingFactory (Factory Method Pattern)")
class BookingFactoryTest {

        private HourlyBookingFactory hourlyFactory;
        private DailyBookingFactory dailyFactory;
        private Resource resource;

        @BeforeEach
        void setUp() {
                hourlyFactory = new HourlyBookingFactory();
                dailyFactory = new DailyBookingFactory();

                resource = new Resource();
                resource.setName("Sân bóng A1");
                resource.setType("FOOTBALL");
                resource.setBasePrice(new BigDecimal("150000"));
                resource.setPricingStrategy("HOURLY");
        }

        // ===== HourlyBookingFactory Tests =====

        @Test
        @DisplayName("HourlyFactory: Tạo booking 2 giờ thành công")
        void testHourlyFactory_CreateBooking_Success() {
                BookingRequest request = createRequest(
                                LocalDateTime.of(2026, 3, 1, 10, 0),
                                LocalDateTime.of(2026, 3, 1, 12, 0));

                Booking booking = hourlyFactory.createBooking(
                                request, resource, new BigDecimal("300000"), List.of("VAT 10%: +30000đ"));

                assertNotNull(booking);
                assertEquals("HOURLY", booking.getPricingStrategy());
                assertEquals("CONFIRMED", booking.getStatus());
                assertEquals(new BigDecimal("300000"), booking.getTotalPrice());
                assertEquals("Nguyễn Văn A", booking.getCustomerName());
                assertTrue(booking.getNotes().contains("Đặt theo giờ: 2 giờ"));
                assertEquals(1, booking.getAppliedDecorators().size());
        }

        @Test
        @DisplayName("HourlyFactory: Type trả về HOURLY")
        void testHourlyFactory_GetType() {
                assertEquals("HOURLY", hourlyFactory.getType());
        }

        @Test
        @DisplayName("HourlyFactory: Reject khi thời gian > 12 giờ")
        void testHourlyFactory_Validate_ExceedMaxHours() {
                resource.setDynamicAttributes(new HashMap<>(java.util.Map.of("maxHours", 12)));
                BookingRequest request = createRequest(
                                LocalDateTime.of(2026, 3, 1, 6, 0),
                                LocalDateTime.of(2026, 3, 1, 20, 0)); // 14 giờ

                assertThrows(IllegalArgumentException.class,
                                () -> hourlyFactory.validate(request, resource));
        }

        @Test
        @DisplayName("HourlyFactory: Cho phép > 12 giờ khi maxHours được cấu hình lớn hơn")
        void testHourlyFactory_Validate_AllowMoreThan12HoursWhenConfigured() {
                resource.setDynamicAttributes(new HashMap<>(java.util.Map.of("maxHours", 24)));
                BookingRequest request = createRequest(
                                LocalDateTime.of(2026, 3, 1, 6, 0),
                                LocalDateTime.of(2026, 3, 1, 20, 0)); // 14 giờ

                assertDoesNotThrow(() -> hourlyFactory.validate(request, resource));
        }

        @Test
        @DisplayName("HourlyFactory: Reject khi tên khách null")
        void testHourlyFactory_Validate_NullCustomerName() {
                BookingRequest request = createRequest(
                                LocalDateTime.of(2026, 3, 1, 10, 0),
                                LocalDateTime.of(2026, 3, 1, 12, 0));
                request.setCustomerName(null);

                assertThrows(IllegalArgumentException.class,
                                () -> hourlyFactory.validate(request, resource));
        }

        @Test
        @DisplayName("HourlyFactory: Reject khi endTime trước startTime")
        void testHourlyFactory_Validate_InvalidTime() {
                BookingRequest request = createRequest(
                                LocalDateTime.of(2026, 3, 1, 12, 0),
                                LocalDateTime.of(2026, 3, 1, 10, 0));

                assertThrows(IllegalArgumentException.class,
                                () -> hourlyFactory.validate(request, resource));
        }

        // ===== DailyBookingFactory Tests =====

        @Test
        @DisplayName("DailyFactory: Tạo booking 2 ngày thành công")
        void testDailyFactory_CreateBooking_Success() {
                Resource hotel = new Resource();
                hotel.setName("Phòng Deluxe 101");
                hotel.setType("HOTEL");
                hotel.setBasePrice(new BigDecimal("800000"));

                BookingRequest request = createRequest(
                                LocalDateTime.of(2026, 3, 1, 14, 0),
                                LocalDateTime.of(2026, 3, 3, 12, 0));

                Booking booking = dailyFactory.createBooking(
                                request, hotel, new BigDecimal("1600000"), List.of());

                assertNotNull(booking);
                assertEquals("DAILY", booking.getPricingStrategy());
                assertEquals("CONFIRMED", booking.getStatus());
                assertEquals(new BigDecimal("1600000"), booking.getTotalPrice());
                assertTrue(booking.getNotes().contains("Đặt theo ngày"));
        }

        @Test
        @DisplayName("DailyFactory: Type trả về DAILY")
        void testDailyFactory_GetType() {
                assertEquals("DAILY", dailyFactory.getType());
        }

        @Test
        @DisplayName("DailyFactory: Reject khi thời gian > 30 ngày")
        void testDailyFactory_Validate_ExceedMaxDays() {
                BookingRequest request = createRequest(
                                LocalDateTime.of(2026, 1, 1, 14, 0),
                                LocalDateTime.of(2026, 3, 1, 12, 0)); // ~59 ngày

                assertThrows(IllegalArgumentException.class,
                                () -> dailyFactory.validate(request, resource));
        }

        // ===== Helper =====

        private BookingRequest createRequest(LocalDateTime start, LocalDateTime end) {
                BookingRequest request = new BookingRequest();
                request.setResourceId("00000000-0000-0000-0000-000000000001");
                request.setStartTime(start);
                request.setEndTime(end);
                request.setCustomerName("Nguyễn Văn A");
                request.setCustomerEmail("test@example.com");
                request.setCustomerPhone("0901234567");
                return request;
        }
}
