package com.booking.controller;

import com.booking.entity.Combo;
import com.booking.service.ComboService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.math.BigDecimal;

/**
 * Controller quản lý gói dịch vụ (Composite Pattern)
 *
 * Sử dụng ComboService để:
 * - CRUD combo (tự động tính giá bằng Composite Pattern)
 * - Tính giá đệ quy qua ServiceComponent tree
 * - Hiển thị cấu trúc cây composite
 */
@RestController
@RequestMapping("/api/combos")
public class ComboController {

    @Autowired
    private ComboService comboService;

    /**
     * Lấy danh sách tất cả combo
     */
    @GetMapping
    public ResponseEntity<List<Combo>> getAll() {
        return ResponseEntity.ok(comboService.getAllCombos());
    }

    /**
     * Lấy combo đề xuất theo ngữ cảnh booking
     */
    @GetMapping("/applicable")
    public ResponseEntity<List<Combo>> getApplicableCombos(
            @RequestParam String resourceType,
            @RequestParam BigDecimal bookingAmount,
            @RequestParam(required = false) Integer durationMinutes,
            @RequestParam(required = false) Integer quantity) {
        return ResponseEntity
                .ok(comboService.getApplicableCombos(resourceType, bookingAmount, durationMinutes, quantity));
    }

    /**
     * Lấy combo theo ID
     */
    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable UUID id) {
        return comboService.getComboById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Tạo combo mới - Sử dụng Composite Pattern để tính giá đệ quy
     */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody Combo combo) {
        Combo saved = comboService.createCombo(combo);
        return ResponseEntity.ok(saved);
    }

    /**
     * Cập nhật combo - Tính lại giá bằng Composite Pattern
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable UUID id, @RequestBody Combo combo) {
        return comboService.updateCombo(id, combo)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /**
     * Xóa combo
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable UUID id) {
        if (comboService.deleteCombo(id)) {
            Map<String, String> response = new HashMap<>();
            response.put("message", "Đã xóa gói dịch vụ");
            return ResponseEntity.ok(response);
        }
        return ResponseEntity.notFound().build();
    }

    // ===================================================================
    // Composite Pattern Endpoints
    // ===================================================================

    /**
     * Tính giá combo sử dụng Composite Pattern (đệ quy)
     * Tổng giá được tính từ tất cả children (bao gồm combo lồng nhau)
     */
    @GetMapping("/{id}/calculate-price")
    public ResponseEntity<?> calculateComboPrice(@PathVariable UUID id) {
        try {
            Map<String, Object> response = new HashMap<>();
            response.put("comboId", id);
            response.put("calculatedPrice", comboService.calculateComboPrice(id));
            response.put("method", "Composite Pattern - Recursive calculation");
            return ResponseEntity.ok(response);
        } catch (RuntimeException e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    /**
     * Hiển thị cấu trúc cây composite (dạng text)
     */
    @GetMapping("/{id}/tree")
    public ResponseEntity<?> displayComboTree(@PathVariable UUID id) {
        try {
            Map<String, Object> response = new HashMap<>();
            response.put("comboId", id);
            response.put("tree", comboService.displayComboTree(id));
            return ResponseEntity.ok(response);
        } catch (RuntimeException e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    /**
     * Lấy chi tiết combo dạng JSON tree (Composite Pattern)
     * Response bao gồm cấu trúc cây lồng nhau với giá tính đệ quy
     */
    @GetMapping("/{id}/detail")
    public ResponseEntity<?> getComboDetail(@PathVariable UUID id) {
        try {
            return ResponseEntity.ok(comboService.getComboDetail(id));
        } catch (RuntimeException e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    /**
     * Preview giá combo (không lưu DB) - Composite Pattern
     * Frontend gửi combo data, nhận lại giá tính đệ quy và tree view
     */
    @PostMapping("/preview-price")
    public ResponseEntity<?> previewPrice(@RequestBody Combo combo) {
        try {
            return ResponseEntity.ok(comboService.previewComboPrice(combo));
        } catch (RuntimeException e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }
}
