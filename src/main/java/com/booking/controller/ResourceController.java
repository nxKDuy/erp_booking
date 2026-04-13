package com.booking.controller;

import com.booking.dto.ResourceRequest;
import com.booking.entity.Resource;
import com.booking.service.ResourceService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;
import java.util.List;
import java.util.UUID;

/**
 * REST Controller xử lý các API liên quan đến Resource
 * 
 * Base URL: /api/resources
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@RestController
@RequestMapping("/api/resources")
@CrossOrigin(origins = "*") // Cho phép CORS từ mọi nguồn (để ReactJS gọi được)
public class ResourceController {

    private final ResourceService resourceService;

    @Autowired
    public ResourceController(ResourceService resourceService) {
        this.resourceService = resourceService;
    }

    /**
     * GET /api/resources - Lấy danh sách tất cả tài nguyên
     */
    @GetMapping
    public ResponseEntity<List<Resource>> getAllResources() {
        List<Resource> resources = resourceService.getAllResources();
        return ResponseEntity.ok(resources);
    }

    /**
     * GET /api/resources/{id} - Lấy chi tiết một tài nguyên
     */
    @GetMapping("/{id}")
    public ResponseEntity<Resource> getResourceById(@PathVariable String id) {
        try {
            UUID uuid = UUID.fromString(id);
            Resource resource = resourceService.getResourceById(uuid);
            return ResponseEntity.ok(resource);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * POST /api/resources - Tạo tài nguyên mới
     */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createResource(@RequestBody ResourceRequest request) {
        try {
            Resource resource = resourceService.createResource(request);
            return ResponseEntity.status(HttpStatus.CREATED).body(resource);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", "Du lieu tao tai nguyen khong hop le"));
        }
    }

    /**
     * PUT /api/resources/{id} - Cập nhật tài nguyên
     */
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateResource(
            @PathVariable String id,
            @RequestBody ResourceRequest request) {
        try {
            UUID uuid = UUID.fromString(id);
            Resource resource = resourceService.updateResource(uuid, request);
            return ResponseEntity.ok(resource);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    /**
     * DELETE /api/resources/{id} - Xóa tài nguyên
     */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteResource(@PathVariable String id) {
        try {
            UUID uuid = UUID.fromString(id);
            resourceService.deleteResource(uuid);
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        }
    }

    /**
     * GET /api/resources/search?keyword=abc - Tìm kiếm tài nguyên
     */
    @GetMapping("/search")
    public ResponseEntity<List<Resource>> searchResources(@RequestParam String keyword) {
        List<Resource> resources = resourceService.searchResources(keyword);
        return ResponseEntity.ok(resources);
    }

    /**
     * GET /api/resources/type/{type} - Lấy tài nguyên theo loại
     */
    @GetMapping("/type/{type}")
    public ResponseEntity<List<Resource>> getResourcesByType(@PathVariable String type) {
        List<Resource> resources = resourceService.getResourcesByType(type);
        return ResponseEntity.ok(resources);
    }

    /**
     * POST /api/resources/{id}/image - Upload ảnh tài nguyên
     */
    @PostMapping(path = "/{id}/image", consumes = { "multipart/form-data" })
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Resource> uploadResourceImage(
            @PathVariable String id,
            @RequestParam("file") MultipartFile file) {
        try {
            UUID uuid = UUID.fromString(id);
            Resource resource = resourceService.uploadResourceImage(uuid, file);
            return ResponseEntity.ok(resource);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).build();
        }
    }

    /**
     * POST /api/resources/{id}/images - Upload nhiều ảnh tài nguyên
     */
    @PostMapping(path = "/{id}/images", consumes = { "multipart/form-data" })
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Resource> uploadResourceImages(
            @PathVariable String id,
            @RequestParam("files") MultipartFile[] files) {
        try {
            UUID uuid = UUID.fromString(id);
            Resource resource = resourceService.uploadResourceImages(uuid, files);
            return ResponseEntity.ok(resource);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().build();
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).build();
        }
    }
}
