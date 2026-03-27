package com.booking.controller;

import com.booking.entity.SystemLog;
import com.booking.repository.SystemLogRepository;
import com.booking.service.OwnerScopeService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * Controller quản lý nhật ký hệ thống (Observer Pattern)
 * Tất cả dữ liệu được scope theo owner
 */
@RestController
@RequestMapping("/api/logs")
public class SystemLogController {

    @Autowired
    private SystemLogRepository logRepository;

    @Autowired
    private OwnerScopeService ownerScopeService;

    /**
     * Lấy logs của user hiện tại
     */
    @GetMapping
    public ResponseEntity<List<SystemLog>> getAll(@RequestParam(required = false) String type) {
        List<SystemLog> logs;
        java.util.UUID ownerId = ownerScopeService.getScopedOwnerId();
        if (type != null && !type.isEmpty()) {
            logs = logRepository.findByTypeAndOwner_IdOrderByCreatedAtDesc(type, ownerId);
        } else {
            logs = logRepository.findByOwner_IdOrderByCreatedAtDesc(ownerId);
        }
        return ResponseEntity.ok(logs);
    }

    /**
     * Tạo log mới (gán owner)
     */
    @PostMapping
    public ResponseEntity<SystemLog> create(@RequestBody SystemLog log) {
        log.setOwner(ownerScopeService.getScopedOwner());
        SystemLog saved = logRepository.save(log);
        return ResponseEntity.ok(saved);
    }
}
