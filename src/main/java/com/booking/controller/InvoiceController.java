package com.booking.controller;

import com.booking.dto.AddExtraItemRequest;
import com.booking.entity.Invoice;
import com.booking.service.InvoiceService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * REST Controller cho Hóa đơn (Invoice).
 * Base URL: /api/invoices
 */
@RestController
@RequestMapping("/api/invoices")
@CrossOrigin(origins = "*")
public class InvoiceController {

    private final InvoiceService invoiceService;

    @Autowired
    public InvoiceController(InvoiceService invoiceService) {
        this.invoiceService = invoiceService;
    }

    /** GET /api/invoices - Tất cả hóa đơn */
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<List<Invoice>> getAllInvoices() {
        return ResponseEntity.ok(invoiceService.getAllInvoices());
    }

    /** GET /api/invoices/{id} - Hóa đơn theo ID */
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> getById(@PathVariable String id) {
        try {
            return invoiceService.getById(UUID.fromString(id))
                    .<ResponseEntity<?>>map(ResponseEntity::ok)
                    .orElseGet(() -> ResponseEntity.notFound().build());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    /** GET /api/invoices/by-booking/{bookingId} - Hóa đơn của booking */
    @GetMapping("/by-booking/{bookingId}")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> getByBookingId(@PathVariable String bookingId) {
        try {
            return invoiceService.getByBookingId(UUID.fromString(bookingId))
                    .<ResponseEntity<?>>map(ResponseEntity::ok)
                    .orElseGet(() -> ResponseEntity.notFound().build());
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    /**
     * POST /api/invoices/by-booking/{bookingId}/extra-items
     * Thêm vật tư/dịch vụ ngoài vào hóa đơn đang diễn ra.
     */
    @PostMapping("/by-booking/{bookingId}/extra-items")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> addExtraItem(
            @PathVariable String bookingId,
            @RequestBody AddExtraItemRequest req) {
        try {
            Invoice inv = invoiceService.addExtraItem(UUID.fromString(bookingId), req);
            return ResponseEntity.ok(inv);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    /**
     * DELETE /api/invoices/by-booking/{bookingId}/extra-items/{lineIndex}
     * Xóa 1 dòng vật tư ngoài (chỉ EXTRA).
     */
    @DeleteMapping("/by-booking/{bookingId}/extra-items/{lineIndex}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> removeExtraItem(
            @PathVariable String bookingId,
            @PathVariable int lineIndex) {
        try {
            Invoice inv = invoiceService.removeExtraItem(UUID.fromString(bookingId), lineIndex);
            return ResponseEntity.ok(inv);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    /**
     * PUT /api/invoices/by-booking/{bookingId}/mark-paid
     * Đánh dấu hóa đơn đã thanh toán đầy đủ.
     */
    @PutMapping("/by-booking/{bookingId}/mark-paid")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> markPaid(@PathVariable String bookingId) {
        try {
            Invoice inv = invoiceService.markPaid(UUID.fromString(bookingId));
            return ResponseEntity.ok(inv);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    /**
     * PUT /api/invoices/by-booking/{bookingId}/mark-paid-cash
     * Thanh toán tiền mặt – xác nhận thu tiền mặt trực tiếp.
     * Body (optional): { "amount": 500000, "notes": "..." }
     */
    @PutMapping("/by-booking/{bookingId}/mark-paid-cash")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> markPaidCash(
            @PathVariable String bookingId,
            @RequestBody(required = false) Map<String, Object> body) {
        try {
            java.math.BigDecimal amount = null;
            String notes = null;
            if (body != null) {
                if (body.get("amount") != null)
                    amount = new java.math.BigDecimal(body.get("amount").toString());
                if (body.get("notes") != null)
                    notes = body.get("notes").toString();
            }
            Invoice inv = invoiceService.markPaidCash(UUID.fromString(bookingId), amount, notes);
            return ResponseEntity.ok(inv);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    /**
     * PUT /api/invoices/by-booking/{bookingId}/cancel
     * Hủy hóa đơn khi booking bị hủy.
     * Body (optional): { "retainAmount": 50000, "reason": "..." }
     */
    @PutMapping("/by-booking/{bookingId}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN','STAFF')")
    public ResponseEntity<?> cancelInvoice(
            @PathVariable String bookingId,
            @RequestBody(required = false) Map<String, Object> body) {
        try {
            BigDecimal retain = BigDecimal.ZERO;
            String reason = null;
            if (body != null) {
                if (body.get("retainAmount") != null) {
                    retain = new BigDecimal(body.get("retainAmount").toString());
                }
                if (body.get("reason") != null) {
                    reason = body.get("reason").toString();
                }
            }
            // Cần booking để cancel – lấy qua InvoiceService
            Invoice existingInv = invoiceService.getByBookingId(UUID.fromString(bookingId))
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn"));
            Invoice inv = invoiceService.cancelInvoice(existingInv.getBooking(), retain, reason);
            return ResponseEntity.ok(inv);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
