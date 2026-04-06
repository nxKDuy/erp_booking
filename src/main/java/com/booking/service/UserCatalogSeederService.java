package com.booking.service;

import com.booking.entity.Resource;
import com.booking.entity.ResourceType;
import com.booking.entity.User;
import com.booking.repository.ResourceRepository;
import com.booking.repository.ResourceTypeRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Service khoi tao danh muc tai nguyen mac dinh cho user moi dang ky.
 * Dam bao moi tai khoan admin moi co san bo tai nguyen mau de bat dau su dung.
 */
@Service
public class UserCatalogSeederService {

    private static final Logger logger = LoggerFactory.getLogger(UserCatalogSeederService.class);

    @Autowired
    private ResourceTypeRepository resourceTypeRepository;

    @Autowired
    private ResourceRepository resourceRepository;

    /**
     * Seed danh muc mac dinh (resource types + resource mau) cho user moi.
     * Chi chay neu user chua co resource type nao.
     */
    @Transactional
    public void seedForNewUser(User user) {
        if (!resourceTypeRepository.findByStatusAndOwner_Id("ACTIVE", user.getId()).isEmpty()) {
            logger.info("[UserCatalogSeeder] User {} da co resource types, bo qua seed", user.getUsername());
            return;
        }

        logger.info("[UserCatalogSeeder] Bat dau seed danh muc mac dinh cho user: {}", user.getUsername());

        ensureType(user, "FOOTBALL_FIELD", "San bong", "SPORTS", "SPORTS_MODULE",
                "FieldTimeOutlined", "#1890ff",
                List.of(
                        Map.of("key", "sport", "label", "Mon the thao", "inputType", "select",
                                "required", true, "options", List.of("Bong da", "Bong ro", "Cau long", "Tennis")),
                        Map.of("key", "hasLighting", "label", "Co den", "inputType", "boolean",
                                "required", false)),
                "San bong A1", new BigDecimal("200000"),
                Map.of("sport", "Bong da", "hasLighting", true));

        ensureType(user, "MEETING_ROOM", "Phong hop", "ENTERPRISE", null,
                "TeamOutlined", "#722ed1",
                List.of(
                        Map.of("key", "capacity", "label", "Suc chua (nguoi)", "inputType", "number",
                                "required", true),
                        Map.of("key", "hasProjector", "label", "May chieu", "inputType", "boolean",
                                "required", false)),
                "Phong hop A101", new BigDecimal("300000"),
                Map.of("capacity", 20, "hasProjector", true));

        ensureType(user, "HOTEL_SUITE", "Phong luu tru", "HOSPITALITY", "HOTEL_MODULE",
                "HomeOutlined", "#faad14",
                List.of(
                        Map.of("key", "roomClass", "label", "Hang phong", "inputType", "select",
                                "required", true, "options", List.of("Tieu chuan", "Cao cap", "Hang sang")),
                        Map.of("key", "maxGuest", "label", "So khach toi da", "inputType", "number",
                                "required", true)),
                "Phong Superior 101", new BigDecimal("800000"),
                Map.of("roomClass", "Tieu chuan", "maxGuest", 2));

        ensureType(user, "SPA_ROOM", "Phong spa", "PERSONAL_SERVICE", "SPA_MODULE",
                "SkinOutlined", "#eb2f96",
                List.of(
                        Map.of("key", "serviceType", "label", "Loai dich vu", "inputType", "select",
                                "required", true, "options", List.of("Massage", "Cham soc da", "Cat toc")),
                        Map.of("key", "therapist", "label", "Nhan su phu trach", "inputType", "text",
                                "required", false)),
                "Phong tri lieu V1", new BigDecimal("350000"),
                Map.of("serviceType", "Massage"));

        ensureType(user, "CLINIC_ROOM", "Phong kham", "HEALTHCARE", "CLINIC_MODULE",
                "MedicineBoxOutlined", "#13c2c2",
                List.of(
                        Map.of("key", "specialty", "label", "Chuyen khoa", "inputType", "select",
                                "required", true, "options",
                                List.of("Noi", "Ngoai", "Nhi", "Da lieu", "Tai mui hong", "Rang ham mat")),
                        Map.of("key", "doctorName", "label", "Bac si phu trach", "inputType", "text",
                                "required", true),
                        Map.of("key", "consultationDurationMinutes", "label", "Thoi luong kham (phut)",
                                "inputType", "number", "required", false)),
                "Phong kham da khoa 01", new BigDecimal("250000"),
                Map.of("specialty", "Noi", "doctorName", "BS. Nguyen Van A", "consultationDurationMinutes", 30));

        logger.info("[UserCatalogSeeder] Hoan tat seed danh muc cho user: {}", user.getUsername());
    }

    private void ensureType(User owner, String code, String name, String domainGroup, String moduleCode,
            String icon, String color,
            List<Map<String, Object>> schema,
            String sampleName, BigDecimal samplePrice,
            Map<String, Object> sampleAttrs) {

        ResourceType type = resourceTypeRepository.findByCodeAndOwner_Id(code, owner.getId())
                .orElseGet(() -> {
                    ResourceType rt = new ResourceType(code, name);
                    rt.setOwner(owner);
                    return rt;
                });

        type.setName(name);
        type.setDomainGroup(domainGroup);
        type.setModuleCode(moduleCode);
        type.setIcon(icon);
        type.setColor(color);
        type.setDefaultPricingStrategy("HOURLY");
        type.setStatus("ACTIVE");
        type.setAttributeSchema(schema);
        type = resourceTypeRepository.save(type);

        if (resourceRepository.findByTypeAndOwner_Id(code, owner.getId()).isEmpty()) {
            Resource sample = new Resource(sampleName, code, samplePrice);
            sample.setOwner(owner);
            sample.setStatus("AVAILABLE");
            sample.setPricingStrategy("HOURLY");
            sample.setDynamicAttributes(sampleAttrs);
            resourceRepository.save(sample);
        }
    }
}