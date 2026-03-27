package com.booking.service;

import com.booking.dto.BookingRequest;
import com.booking.entity.Resource;
import com.booking.entity.ResourceType;
import org.springframework.stereotype.Service;

import java.time.DayOfWeek;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Map;

@Service
public class BookingModulePolicyService {

    public void validateBooking(Resource resource, ResourceType resourceType, BookingRequest request) {
        if (resourceType == null || resourceType.getModuleCode() == null || resourceType.getModuleCode().isBlank()) {
            return;
        }

        LocalDateTime start = request.getStartTime();
        LocalDateTime end = request.getEndTime();
        long durationMinutes = ChronoUnit.MINUTES.between(start, end);

        if (durationMinutes <= 0) {
            throw new IllegalArgumentException("Khoang thoi gian booking khong hop le");
        }

        Map<String, Object> moduleContext = request.getModuleContext();

        switch (resourceType.getModuleCode()) {
            case "CINEMA_MODULE" -> {
                validateRange(durationMinutes, 60, 300, "CINEMA_MODULE");
                validateCinemaModuleContext(moduleContext);
            }
            case "CLINIC_MODULE" -> validateClinic(resource, durationMinutes, start, moduleContext);
            case "SPA_MODULE" -> validateRange(durationMinutes, 30, 240, "SPA_MODULE");
            case "HOTEL_MODULE" -> validateRange(durationMinutes, 360, 10080, "HOTEL_MODULE");
            case "TRANSPORT_MODULE" -> validateRange(durationMinutes, 30, 720, "TRANSPORT_MODULE");
            case "EDU_MODULE" -> validateRange(durationMinutes, 30, 480, "EDU_MODULE");
            case "ENTERPRISE_MODULE" -> validateBusinessWindow(start, end, 7, 22, true, "ENTERPRISE_MODULE");
            case "SPORTS_MODULE" -> validateBusinessWindow(start, end, 5, 23, false, "SPORTS_MODULE");
            case "PUBLIC_SERVICE_MODULE" -> validateBusinessWindow(start, end, 7, 17, true, "PUBLIC_SERVICE_MODULE");
            case "RETAIL_SERVICE_MODULE" -> validateBusinessWindow(start, end, 8, 21, false, "RETAIL_SERVICE_MODULE");
            case "MANUFACTURING_MODULE" -> validateManufacturingShift(resource, start, end);
            case "LOGISTICS_MODULE" -> validateRange(durationMinutes, 15, 360, "LOGISTICS_MODULE");
            case "LEGAL_MODULE" -> {
                validateRange(durationMinutes, 30, 180, "LEGAL_MODULE");
                validateBusinessWindow(start, end, 8, 18, true, "LEGAL_MODULE");
            }
            case "REAL_ESTATE_MODULE" -> validateBusinessWindow(start, end, 8, 20, false, "REAL_ESTATE_MODULE");
            case "AGRICULTURE_MODULE" -> validateRange(durationMinutes, 30, 1440, "AGRICULTURE_MODULE");
            case "EVENT_MODULE" -> validateRange(durationMinutes, 120, 1440, "EVENT_MODULE");
            default -> {
                // Unknown module: no additional rule yet
            }
        }
    }

    private void validateClinic(Resource resource, long durationMinutes, LocalDateTime start, Map<String, Object> moduleContext) {
        validateRange(durationMinutes, 10, 240, "CLINIC_MODULE");
        if (start.getMinute() % 5 != 0) {
            throw new IllegalArgumentException("CLINIC_MODULE yeu cau gio bat dau theo moc 5 phut");
        }

        Integer expectedDuration = readInt(resource.getDynamicAttributes(), "consultationDurationMinutes");
        if (expectedDuration != null && durationMinutes > expectedDuration + 30) {
            throw new IllegalArgumentException("CLINIC_MODULE thoi luong booking vuot qua ngong kham du kien");
        }

        Integer requestedDuration = readInt(moduleContext, "requestedDurationMinutes");
        if (requestedDuration != null && Math.abs(requestedDuration - durationMinutes) > 10) {
            throw new IllegalArgumentException("CLINIC_MODULE requestedDurationMinutes khong khop khoang thoi gian booking");
        }
    }

    private void validateCinemaModuleContext(Map<String, Object> moduleContext) {
        String showSlotKey = readText(moduleContext, "showSlotKey");
        String movieTitle = readText(moduleContext, "movieTitle");
        String seatLabel = readText(moduleContext, "seatLabel");
        Integer ticketCount = readInt(moduleContext, "ticketCount");

        if (showSlotKey == null || showSlotKey.isBlank()) {
            throw new IllegalArgumentException("CINEMA_MODULE yeu cau moduleContext.showSlotKey");
        }
        if (movieTitle == null || movieTitle.isBlank()) {
            throw new IllegalArgumentException("CINEMA_MODULE yeu cau moduleContext.movieTitle");
        }
        if (seatLabel == null || seatLabel.isBlank()) {
            throw new IllegalArgumentException("CINEMA_MODULE yeu cau moduleContext.seatLabel");
        }
        if (ticketCount == null || ticketCount < 1 || ticketCount > 20) {
            throw new IllegalArgumentException("CINEMA_MODULE yeu cau moduleContext.ticketCount trong khoang 1-20");
        }

        int seatCount = countSeatLabels(seatLabel);
        if (seatCount > 0 && seatCount != ticketCount) {
            throw new IllegalArgumentException("CINEMA_MODULE so ghe va so ve khong khop");
        }
    }

    private int countSeatLabels(String seatLabelRaw) {
        if (seatLabelRaw == null || seatLabelRaw.isBlank()) {
            return 0;
        }
        return (int) java.util.Arrays.stream(seatLabelRaw.split(","))
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .count();
    }

    private void validateManufacturingShift(Resource resource, LocalDateTime start, LocalDateTime end) {
        String shift = readText(resource.getDynamicAttributes(), "shift");
        if (shift == null || shift.isBlank()) {
            return;
        }

        int startHour = start.getHour();
        int endHour = end.getHour();

        boolean valid;
        switch (shift) {
            case "Ca 1" -> valid = startHour >= 6 && endHour <= 14;
            case "Ca 2" -> valid = startHour >= 14 && endHour <= 22;
            case "Ca 3" -> valid = (startHour >= 22 || startHour <= 6) && (endHour >= 22 || endHour <= 6);
            default -> valid = true;
        }

        if (!valid) {
            throw new IllegalArgumentException("MANUFACTURING_MODULE booking phai nam trong khung gio cua " + shift);
        }
    }

    private void validateRange(long durationMinutes, long minMinutes, long maxMinutes, String moduleCode) {
        if (durationMinutes < minMinutes || durationMinutes > maxMinutes) {
            throw new IllegalArgumentException(moduleCode + " yeu cau thoi luong trong khoang "
                    + minMinutes + "-" + maxMinutes + " phut");
        }
    }

    private void validateBusinessWindow(LocalDateTime start,
            LocalDateTime end,
            int openHour,
            int closeHour,
            boolean weekdayOnly,
            String moduleCode) {
        if (weekdayOnly) {
            DayOfWeek dow = start.getDayOfWeek();
            if (dow == DayOfWeek.SATURDAY || dow == DayOfWeek.SUNDAY) {
                throw new IllegalArgumentException(moduleCode + " khong ho tro booking cuoi tuan");
            }
        }

        if (start.getHour() < openHour || end.getHour() > closeHour || end.getDayOfMonth() != start.getDayOfMonth()) {
            throw new IllegalArgumentException(moduleCode + " yeu cau booking trong khung gio " + openHour + ":00-" + closeHour + ":00");
        }
    }

    private String readText(Map<String, Object> attrs, String key) {
        if (attrs == null) {
            return null;
        }
        Object value = attrs.get(key);
        return value == null ? null : String.valueOf(value).trim();
    }

    private Integer readInt(Map<String, Object> attrs, String key) {
        if (attrs == null) {
            return null;
        }
        Object value = attrs.get(key);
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
}