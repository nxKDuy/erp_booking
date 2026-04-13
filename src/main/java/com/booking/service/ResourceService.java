package com.booking.service;

import com.booking.dto.ResourceRequest;
import com.booking.entity.Resource;
import com.booking.entity.ResourceType;
import com.booking.repository.ResourceRepository;
import com.booking.repository.ResourceTypeRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Service xử lý business logic cho Resource
 * Tất cả dữ liệu được scope theo owner (tài khoản hiện tại)
 */
@Service
@Transactional
public class ResourceService {

    private final ResourceRepository resourceRepository;
    private final ResourceTypeRepository resourceTypeRepository;
    private final OwnerScopeService ownerScopeService;
    private final ResourceModuleValidationService resourceModuleValidationService;

    @Value("${app.upload.dir:uploads/resources}")
    private String uploadDir;

    @Autowired
    public ResourceService(ResourceRepository resourceRepository,
            ResourceTypeRepository resourceTypeRepository,
            OwnerScopeService ownerScopeService,
            ResourceModuleValidationService resourceModuleValidationService) {
        this.resourceRepository = resourceRepository;
        this.resourceTypeRepository = resourceTypeRepository;
        this.ownerScopeService = ownerScopeService;
        this.resourceModuleValidationService = resourceModuleValidationService;
    }

    /**
     * Lấy tất cả tài nguyên của user hiện tại
     */
    public List<Resource> getAllResources() {
        return resourceRepository.findByOwner_Id(ownerScopeService.getScopedOwnerId());
    }

    /**
     * Lấy tài nguyên theo ID (kiểm tra quyền sở hữu)
     */
    public Resource getResourceById(UUID id) {
        Resource resource = resourceRepository.findById(Objects.requireNonNull(id, "ID không được null"))
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài nguyên với ID: " + id));
        return resource;
    }

    /**
     * Lấy resource và khóa ghi để tránh race-condition khi tạo booking đồng thời.
     */
    public Resource getResourceByIdForUpdate(UUID id) {
        return resourceRepository.findByIdForUpdate(Objects.requireNonNull(id, "ID không được null"))
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài nguyên với ID: " + id));
    }

    /**
     * Tạo tài nguyên mới (gán owner là user hiện tại)
     */
    public Resource createResource(ResourceRequest request) {
        ownerScopeService.requireAdmin();
        ResourceType resourceType = resolveAndValidateResourceType(request);

        Resource resource = new Resource();
        resource.setName(request.getName());
        resource.setType(resourceType.getCode());
        resource.setBasePrice(request.getBasePrice());
        resource.setDescription(request.getDescription());
        resource.setDynamicAttributes(request.getDynamicAttributes());
        resource.setStatus(request.getStatus() != null ? request.getStatus() : "AVAILABLE");
        resource.setPricingStrategy(request.getPricingStrategy() != null ? request.getPricingStrategy() : "HOURLY");
        resource.setImageUrl(request.getImageUrl());
        resource.setOwner(ownerScopeService.getScopedOwner());

        return resourceRepository.save(resource);
    }

    /**
     * Cập nhật tài nguyên
     */
    public Resource updateResource(UUID id, ResourceRequest request) {
        ownerScopeService.requireAdmin();
        Resource resource = getResourceById(id);
        ResourceType resourceType = resolveAndValidateResourceType(request);

        resource.setName(request.getName());
        resource.setType(resourceType.getCode());
        resource.setBasePrice(request.getBasePrice());
        resource.setDescription(request.getDescription());
        resource.setDynamicAttributes(request.getDynamicAttributes());
        resource.setImageUrl(request.getImageUrl());

        if (request.getStatus() != null) {
            resource.setStatus(request.getStatus());
        }
        if (request.getPricingStrategy() != null) {
            resource.setPricingStrategy(request.getPricingStrategy());
        }

        return resourceRepository.save(resource);
    }

    private ResourceType resolveAndValidateResourceType(ResourceRequest request) {
        if (request.getType() == null || request.getType().isBlank()) {
            throw new IllegalArgumentException("Loai tai nguyen khong duoc de trong");
        }

        ResourceType resourceType = resourceTypeRepository
                .findByCodeAndOwner_Id(request.getType(), ownerScopeService.getScopedOwnerId())
                .orElseThrow(
                        () -> new IllegalArgumentException("Khong tim thay loai tai nguyen: " + request.getType()));

        if (!"ACTIVE".equalsIgnoreCase(resourceType.getStatus())) {
            throw new IllegalArgumentException("Loai tai nguyen dang khong hoat dong: " + resourceType.getCode());
        }

        resourceModuleValidationService.validate(request, resourceType);
        return resourceType;
    }

    /**
     * Xóa tài nguyên
     */
    public void deleteResource(UUID id) {
        ownerScopeService.requireAdmin();
        resourceRepository.deleteById(Objects.requireNonNull(id, "ID không được null"));
    }

    /**
     * Tìm theo loại (scope theo owner)
     */
    public List<Resource> getResourcesByType(String type) {
        return resourceRepository.findByTypeAndOwner_Id(type, ownerScopeService.getScopedOwnerId());
    }

    /**
     * Tìm kiếm theo tên (scope theo owner)
     */
    public List<Resource> searchResources(String keyword) {
        return resourceRepository.searchByNameAndOwner(keyword, ownerScopeService.getScopedOwnerId());
    }

    /**
     * Upload ảnh cho resource
     */
    public Resource uploadResourceImage(UUID id, MultipartFile file) {
        ownerScopeService.requireAdmin();
        if (file == null || file.isEmpty()) {
            throw new RuntimeException("File ảnh không hợp lệ");
        }

        String contentType = file.getContentType();
        if (contentType == null || !contentType.startsWith("image/")) {
            throw new RuntimeException("Chỉ hỗ trợ file ảnh");
        }

        Resource resource = getResourceById(id);

        try {
            String imageUrl = saveImageFile(id, file);
            resource.setImageUrl(imageUrl);

            Map<String, Object> attrs = resource.getDynamicAttributes() != null
                    ? new HashMap<>(resource.getDynamicAttributes())
                    : new HashMap<>();

            List<String> gallery = toStringList(attrs.get("imageGallery"));
            if (gallery.stream().noneMatch(imageUrl::equals)) {
                gallery.add(imageUrl);
            }
            attrs.put("imageGallery", gallery);
            resource.setDynamicAttributes(attrs);

            return resourceRepository.save(resource);
        } catch (IOException e) {
            throw new RuntimeException("Không thể lưu ảnh tài nguyên", e);
        }
    }

    /**
     * Upload nhiều ảnh cho resource và lưu vào imageGallery
     */
    public Resource uploadResourceImages(UUID id, MultipartFile[] files) {
        ownerScopeService.requireAdmin();
        if (files == null || files.length == 0) {
            throw new RuntimeException("Danh sách ảnh trống");
        }

        Resource resource = getResourceById(id);
        Map<String, Object> attrs = resource.getDynamicAttributes() != null
                ? new HashMap<>(resource.getDynamicAttributes())
                : new HashMap<>();

        List<String> gallery = toStringList(attrs.get("imageGallery"));

        for (MultipartFile file : files) {
            if (file == null || file.isEmpty()) {
                continue;
            }
            String contentType = file.getContentType();
            if (contentType == null || !contentType.startsWith("image/")) {
                continue;
            }
            try {
                String imageUrl = saveImageFile(id, file);
                if (gallery.stream().noneMatch(imageUrl::equals)) {
                    gallery.add(imageUrl);
                }
            } catch (IOException e) {
                throw new RuntimeException("Không thể lưu ảnh tài nguyên", e);
            }
        }

        if (gallery.isEmpty()) {
            throw new RuntimeException("Không có ảnh hợp lệ để tải lên");
        }

        resource.setImageUrl(gallery.get(0));
        attrs.put("imageGallery", gallery);
        resource.setDynamicAttributes(attrs);
        return resourceRepository.save(resource);
    }

    private String saveImageFile(UUID id, MultipartFile file) throws IOException {
        Path uploadPath = Paths.get(uploadDir).toAbsolutePath().normalize();
        Files.createDirectories(uploadPath);

        String originalName = file.getOriginalFilename() == null ? "image" : file.getOriginalFilename();
        String extension = "";
        int dotIndex = originalName.lastIndexOf('.');
        if (dotIndex >= 0 && dotIndex < originalName.length() - 1) {
            extension = originalName.substring(dotIndex);
        }

        String safeFileName = "resource-" + id + "-" + System.currentTimeMillis() + "-" + Math.abs(file.hashCode())
                + extension;
        Path targetPath = uploadPath.resolve(safeFileName).normalize();
        Files.copy(file.getInputStream(), targetPath, StandardCopyOption.REPLACE_EXISTING);
        return "/uploads/resources/" + safeFileName;
    }

    @SuppressWarnings("unchecked")
    private List<String> toStringList(Object value) {
        if (!(value instanceof List<?> list)) {
            return new ArrayList<>();
        }
        List<String> result = new ArrayList<>();
        for (Object item : list) {
            if (item != null) {
                result.add(String.valueOf(item));
            }
        }
        return result;
    }
}
