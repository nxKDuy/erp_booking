package com.booking.service;

import com.booking.dto.ResourceRequest;
import com.booking.entity.ResourceType;
import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class ResourceModuleValidationService {

    public void validate(ResourceRequest request, ResourceType resourceType) {
        Map<String, Object> attributes = request.getDynamicAttributes() != null
                ? request.getDynamicAttributes()
                : Collections.emptyMap();

        validateAttributeSchema(resourceType, attributes);
        validateByModule(resourceType.getModuleCode(), attributes);
    }

    private void validateAttributeSchema(ResourceType resourceType, Map<String, Object> attributes) {
        List<Map<String, Object>> schema = resourceType.getAttributeSchema();
        if (schema == null || schema.isEmpty()) {
            return;
        }

        for (Map<String, Object> field : schema) {
            String key = toStringValue(field.get("key"));
            if (key == null || key.isBlank()) {
                continue;
            }

            Object rawRequired = field.get("required");
            boolean required = rawRequired instanceof Boolean && (Boolean) rawRequired;
            Object value = attributes.get(key);

            if (required && isBlankValue(value)) {
                throw new IllegalArgumentException("Thieu truong bat buoc: " + key);
            }

            if (value == null) {
                continue;
            }

            String inputType = normalizeType(field.get("inputType"));
            List<String> options = toStringList(field.get("options"));
            validateInputType(key, inputType, value, options);
        }
    }

    private void validateByModule(String moduleCode, Map<String, Object> attributes) {
        if (moduleCode == null || moduleCode.isBlank()) {
            return;
        }

        switch (moduleCode) {
            case "CINEMA_MODULE" -> validateCinemaModule(attributes);
            case "CLINIC_MODULE" -> validateClinicModule(attributes);
            case "SPA_MODULE" -> validateSpaModule(attributes);
            case "HOTEL_MODULE" -> validateHotelModule(attributes);
            case "TRANSPORT_MODULE" -> validateTransportModule(attributes);
            case "EDU_MODULE" -> validateEduModule(attributes);
            case "ENTERPRISE_MODULE" -> validateEnterpriseModule(attributes);
            case "SPORTS_MODULE" -> validateSportsModule(attributes);
            case "PUBLIC_SERVICE_MODULE" -> validatePublicServiceModule(attributes);
            case "RETAIL_SERVICE_MODULE" -> validateRetailModule(attributes);
            case "MANUFACTURING_MODULE" -> validateManufacturingModule(attributes);
            case "LOGISTICS_MODULE" -> validateLogisticsModule(attributes);
            case "LEGAL_MODULE" -> validateLegalModule(attributes);
            case "REAL_ESTATE_MODULE" -> validateRealEstateModule(attributes);
            case "AGRICULTURE_MODULE" -> validateAgricultureModule(attributes);
            case "EVENT_MODULE" -> validateEventModule(attributes);
            default -> {
                // no-op for modules without specific rule yet
            }
        }
    }

    private void validateCinemaModule(Map<String, Object> attributes) {
        String screenType = toStringValue(attributes.get("screenType"));
        Set<String> allowedScreens = Set.of("2D", "3D", "IMAX", "4DX");
        if (screenType == null || !allowedScreens.contains(screenType)) {
            throw new IllegalArgumentException("CINEMA_MODULE yeu cau screenType hop le: 2D, 3D, IMAX, 4DX");
        }

        Integer seatCount = toInteger(attributes.get("seatCount"));
        if (seatCount == null || seatCount < 10) {
            throw new IllegalArgumentException("CINEMA_MODULE yeu cau seatCount >= 10");
        }

        if ("IMAX".equals(screenType) && seatCount < 40) {
            throw new IllegalArgumentException("Phong chieu IMAX yeu cau seatCount >= 40");
        }
    }

    private void validateClinicModule(Map<String, Object> attributes) {
        String specialty = toStringValue(attributes.get("specialty"));
        Set<String> allowedSpecialties = Set.of("Noi", "Ngoai", "Nhi", "Da lieu", "Tai mui hong", "Rang ham mat");
        if (specialty == null || !allowedSpecialties.contains(specialty)) {
            throw new IllegalArgumentException("CLINIC_MODULE yeu cau specialty hop le");
        }

        String doctorName = toStringValue(attributes.get("doctorName"));
        if (doctorName == null || doctorName.trim().length() < 3) {
            throw new IllegalArgumentException("CLINIC_MODULE yeu cau doctorName toi thieu 3 ky tu");
        }

        Integer consultationDurationMinutes = toInteger(attributes.get("consultationDurationMinutes"));
        if (consultationDurationMinutes != null
                && (consultationDurationMinutes < 10 || consultationDurationMinutes > 240)) {
            throw new IllegalArgumentException("consultationDurationMinutes phai trong khoang 10-240 phut");
        }
    }

    private void validateSpaModule(Map<String, Object> attributes) {
        requireInOptions(attributes, "serviceType", Set.of("Massage", "Cham soc da", "Cat toc"), "SPA_MODULE");
        String therapist = toStringValue(attributes.get("therapist"));
        if (therapist != null && therapist.length() < 2) {
            throw new IllegalArgumentException("SPA_MODULE therapist phai toi thieu 2 ky tu neu co nhap");
        }
    }

    private void validateHotelModule(Map<String, Object> attributes) {
        requireInOptions(attributes, "roomClass", Set.of("Standard", "Deluxe", "Suite", "Tieu chuan", "Cao cap", "Hang sang"), "HOTEL_MODULE");
        Integer maxGuest = requirePositiveInt(attributes, "maxGuest", "HOTEL_MODULE");
        if (maxGuest > 12) {
            throw new IllegalArgumentException("HOTEL_MODULE maxGuest khong vuot qua 12");
        }
    }

    private void validateTransportModule(Map<String, Object> attributes) {
        requireInOptions(attributes, "vehicleType", Set.of("16 cho", "29 cho", "45 cho"), "TRANSPORT_MODULE");
        requireText(attributes, "route", "TRANSPORT_MODULE", 3);
    }

    private void validateEduModule(Map<String, Object> attributes) {
        requirePositiveInt(attributes, "capacity", "EDU_MODULE");
    }

    private void validateEnterpriseModule(Map<String, Object> attributes) {
        Object equipment = attributes.get("equipment");
        if (!(equipment instanceof List<?>)) {
            throw new IllegalArgumentException("ENTERPRISE_MODULE yeu cau equipment la danh sach");
        }
        Object approvalFlow = attributes.get("approvalFlow");
        if (approvalFlow != null && !(approvalFlow instanceof Boolean)) {
            throw new IllegalArgumentException("ENTERPRISE_MODULE approvalFlow phai la true/false");
        }
    }

    private void validateSportsModule(Map<String, Object> attributes) {
        requireInOptions(attributes, "sport", Set.of("Bong da", "Bong ro", "Cau long", "Tennis"), "SPORTS_MODULE");
    }

    private void validatePublicServiceModule(Map<String, Object> attributes) {
        requireText(attributes, "serviceName", "PUBLIC_SERVICE_MODULE", 3);
        String ticketPrefix = toStringValue(attributes.get("ticketPrefix"));
        if (ticketPrefix != null && ticketPrefix.length() > 5) {
            throw new IllegalArgumentException("PUBLIC_SERVICE_MODULE ticketPrefix toi da 5 ky tu");
        }
    }

    private void validateRetailModule(Map<String, Object> attributes) {
        requireInOptions(attributes, "serviceLevel", Set.of("Basic", "Priority", "VIP", "Co ban", "Uu tien"), "RETAIL_SERVICE_MODULE");
        String technician = toStringValue(attributes.get("technician"));
        if (technician != null && technician.length() < 2) {
            throw new IllegalArgumentException("RETAIL_SERVICE_MODULE technician phai toi thieu 2 ky tu neu co nhap");
        }
    }

    private void validateManufacturingModule(Map<String, Object> attributes) {
        requireText(attributes, "lineCode", "MANUFACTURING_MODULE", 3);
        requireInOptions(attributes, "shift", Set.of("Ca 1", "Ca 2", "Ca 3"), "MANUFACTURING_MODULE");
    }

    private void validateLogisticsModule(Map<String, Object> attributes) {
        requireText(attributes, "dockCode", "LOGISTICS_MODULE", 3);
        Integer maxTruckWeight = toInteger(attributes.get("maxTruckWeight"));
        if (maxTruckWeight != null && maxTruckWeight <= 0) {
            throw new IllegalArgumentException("LOGISTICS_MODULE maxTruckWeight phai > 0 neu co nhap");
        }
    }

    private void validateLegalModule(Map<String, Object> attributes) {
        requireInOptions(attributes, "caseType", Set.of("Dan su", "Doanh nghiep", "Lao dong", "So huu tri tue"), "LEGAL_MODULE");
        requireText(attributes, "consultant", "LEGAL_MODULE", 3);
    }

    private void validateRealEstateModule(Map<String, Object> attributes) {
        requireText(attributes, "projectName", "REAL_ESTATE_MODULE", 3);
        requireInOptions(attributes, "propertyType", Set.of("Can ho", "Nha pho", "Biet thu", "Van phong"), "REAL_ESTATE_MODULE");
    }

    private void validateAgricultureModule(Map<String, Object> attributes) {
        requireInOptions(attributes, "facilityType", Set.of("Nha kinh", "Kho lanh", "Khu uom"), "AGRICULTURE_MODULE");
        Object temperatureControl = attributes.get("temperatureControl");
        if (temperatureControl != null && !(temperatureControl instanceof Boolean)) {
            throw new IllegalArgumentException("AGRICULTURE_MODULE temperatureControl phai la true/false");
        }
    }

    private void validateEventModule(Map<String, Object> attributes) {
        requireInOptions(attributes, "eventType", Set.of("Hoi nghi", "Liveshow", "Le cuoi", "Workshop", "Nhac song", "Hoi thao"), "EVENT_MODULE");
        String crewLead = toStringValue(attributes.get("crewLead"));
        if (crewLead != null && crewLead.length() < 2) {
            throw new IllegalArgumentException("EVENT_MODULE crewLead phai toi thieu 2 ky tu neu co nhap");
        }
    }

    private void requireText(Map<String, Object> attributes, String key, String moduleCode, int minLength) {
        String value = toStringValue(attributes.get(key));
        if (value == null || value.length() < minLength) {
            throw new IllegalArgumentException(moduleCode + " yeu cau " + key + " toi thieu " + minLength + " ky tu");
        }
    }

    private Integer requirePositiveInt(Map<String, Object> attributes, String key, String moduleCode) {
        Integer value = toInteger(attributes.get(key));
        if (value == null || value <= 0) {
            throw new IllegalArgumentException(moduleCode + " yeu cau " + key + " la so nguyen duong");
        }
        return value;
    }

    private void requireInOptions(Map<String, Object> attributes, String key, Set<String> allowedValues, String moduleCode) {
        String value = toStringValue(attributes.get(key));
        if (value == null || !allowedValues.contains(value)) {
            throw new IllegalArgumentException(moduleCode + " yeu cau " + key + " hop le: " + String.join(", ", allowedValues));
        }
    }

    private void validateInputType(String key, String inputType, Object value, List<String> options) {
        switch (inputType) {
            case "NUMBER" -> {
                if (toInteger(value) == null && !(value instanceof Number)) {
                    throw new IllegalArgumentException("Truong " + key + " phai la so");
                }
            }
            case "BOOLEAN" -> {
                if (!(value instanceof Boolean)) {
                    throw new IllegalArgumentException("Truong " + key + " phai la true/false");
                }
            }
            case "SELECT" -> {
                String selected = toStringValue(value);
                if (selected == null) {
                    throw new IllegalArgumentException("Truong " + key + " khong hop le");
                }
                if (!options.isEmpty() && !options.contains(selected)) {
                    throw new IllegalArgumentException("Truong " + key + " khong nam trong danh sach tuy chon");
                }
            }
            case "MULTI_SELECT" -> {
                if (!(value instanceof List<?> list)) {
                    throw new IllegalArgumentException("Truong " + key + " phai la danh sach");
                }
                if (!options.isEmpty()) {
                    for (Object item : list) {
                        String optionValue = toStringValue(item);
                        if (optionValue != null && !options.contains(optionValue)) {
                            throw new IllegalArgumentException("Gia tri " + optionValue + " cua truong " + key + " khong hop le");
                        }
                    }
                }
            }
            default -> {
                // TEXT/TEXTAREA/JSON or unknown types are accepted as-is
            }
        }
    }

    private String normalizeType(Object inputType) {
        String value = toStringValue(inputType);
        if (value == null) {
            return "TEXT";
        }
        return value.trim().toUpperCase(Locale.ROOT);
    }

    private boolean isBlankValue(Object value) {
        if (value == null) {
            return true;
        }
        if (value instanceof String str) {
            return str.trim().isEmpty();
        }
        if (value instanceof Collection<?> collection) {
            return collection.isEmpty();
        }
        return false;
    }

    private String toStringValue(Object value) {
        if (value == null) {
            return null;
        }
        String text = String.valueOf(value).trim();
        return text.isEmpty() ? null : text;
    }

    private Integer toInteger(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number number) {
            return number.intValue();
        }
        try {
            return Integer.parseInt(String.valueOf(value).trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private List<String> toStringList(Object raw) {
        if (!(raw instanceof List<?> list)) {
            return Collections.emptyList();
        }
        List<String> result = new ArrayList<>();
        for (Object item : list) {
            String value = toStringValue(item);
            if (value != null) {
                result.add(value);
            }
        }
        return result;
    }
}