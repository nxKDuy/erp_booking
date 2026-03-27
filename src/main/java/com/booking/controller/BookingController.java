package com.booking.controller;

import com.booking.dto.BookingRequest;
import com.booking.dto.AvailabilityCheckRequest;
import com.booking.entity.Booking;
import com.booking.service.BookingFacadeService;
import com.booking.service.BookingService;
import com.booking.service.availability.AvailabilityCheckResult;
import com.booking.service.command.BookingCommandExecutor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * REST Controller xử lý các API liên quan đến Booking
 * 
 * Base URL: /api/bookings
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@RestController
@RequestMapping("/api/bookings")
@CrossOrigin(origins = "*")
public class BookingController {

    private static final Logger logger = LoggerFactory.getLogger(BookingController.class);

    private final BookingService bookingService;
    private final BookingFacadeService bookingFacadeService;
    private final BookingCommandExecutor bookingCommandExecutor;

    @Autowired
    public BookingController(
            BookingService bookingService,
            BookingFacadeService bookingFacadeService,
            BookingCommandExecutor bookingCommandExecutor) {
        this.bookingService = bookingService;
        this.bookingFacadeService = bookingFacadeService;
        this.bookingCommandExecutor = bookingCommandExecutor;
    }

    /**
     * GET /api/bookings - Lấy tất cả booking
     */
    @GetMapping
    public ResponseEntity<List<Booking>> getAllBookings(
            @RequestParam(value = "email", required = false) String email) {
        List<Booking> bookings;
        if (email != null && !email.isEmpty()) {
            bookings = bookingService.getBookingsByEmail(email);
        } else {
            bookings = bookingService.getAllBookings();
        }
        return ResponseEntity.ok(bookings);
    }

    /**
     * GET /api/bookings/{id} - Lấy chi tiết booking
     */
    @GetMapping("/{id}")
    public ResponseEntity<Booking> getBookingById(@PathVariable String id) {
        try {
            UUID uuid = UUID.fromString(id);
            Booking booking = bookingService.getBookingById(uuid);
            return ResponseEntity.ok(booking);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * POST /api/bookings - Tạo booking mới
     * 
     * Tự động áp dụng: VAT 10% + Service Fee 5%
     */
    @PostMapping
    public ResponseEntity<?> createBooking(@RequestBody BookingRequest request) {
        try {
            Booking booking = bookingFacadeService.createBooking(request);
            return ResponseEntity.status(HttpStatus.CREATED).body(booking);
        } catch (Exception e) {
            logger.error("Lỗi tạo booking: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage(), "BOOKING_CREATE_FAILED"));
        }
    }

    /**
     * POST /api/bookings/check-availability - Kiểm tra khả dụng theo thời gian thực
     */
    @PostMapping("/check-availability")
    public ResponseEntity<?> checkAvailability(@RequestBody AvailabilityCheckRequest request) {
        try {
            AvailabilityCheckResult result = bookingFacadeService.checkAvailability(request);
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            logger.error("Lỗi check availability: {}", e.getMessage(), e);
            return ResponseEntity.badRequest().body(new ErrorResponse(e.getMessage(), "AVAILABILITY_CHECK_FAILED"));
        }
    }

    private record ErrorResponse(String message, String code) {
    }

    /**
     * PUT /api/bookings/{id}/confirm - Xác nhận booking
     */
    @PutMapping("/{id}/confirm")
    public ResponseEntity<Booking> confirmBooking(@PathVariable String id) {
        try {
            UUID uuid = UUID.fromString(id);
            Booking booking = bookingCommandExecutor.execute("CONFIRM", uuid, null);
            return ResponseEntity.ok(booking);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * PUT /api/bookings/{id}/cancel - Hủy booking
     */
    @PutMapping("/{id}/cancel")
    public ResponseEntity<Booking> cancelBooking(
            @PathVariable String id,
            @RequestParam(value = "reason", required = false) String reason) {
        try {
            UUID uuid = UUID.fromString(id);
            Booking booking = bookingCommandExecutor.execute("CANCEL", uuid, reason);
            return ResponseEntity.ok(booking);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * PUT /api/bookings/{id}/complete - Hoàn thành booking
     * Trigger trừ vật tư tiêu hao qua Observer Pattern
     */
    @PutMapping("/{id}/complete")
    public ResponseEntity<?> completeBooking(@PathVariable String id) {
        try {
            UUID uuid = UUID.fromString(id);
            Booking booking = bookingService.completeBooking(uuid);
            return ResponseEntity.ok(booking);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest()
                    .body(new ErrorResponse(e.getMessage(), "BOOKING_COMPLETE_FAILED"));
        }
    }

    /**
     * DELETE /api/bookings/{id} - Xóa booking vĩnh viễn
     */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteBooking(@PathVariable String id) {
        try {
            UUID uuid = UUID.fromString(id);
            bookingService.deleteBooking(uuid);
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * GET /api/bookings/resource/{resourceId} - Lấy booking theo tài nguyên
     */
    @GetMapping("/resource/{resourceId}")
    public ResponseEntity<List<Booking>> getBookingsByResource(@PathVariable String resourceId) {
        try {
            UUID uuid = UUID.fromString(resourceId);
            List<Booking> bookings = bookingService.getBookingsByResource(uuid);
            return ResponseEntity.ok(bookings);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
    }
}
