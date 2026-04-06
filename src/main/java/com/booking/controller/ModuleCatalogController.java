package com.booking.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/modules")
public class ModuleCatalogController {

    @GetMapping("/catalog")
    public ResponseEntity<List<Map<String, Object>>> getCatalog() {
        List<Map<String, Object>> catalog = List.of(
            Map.of("moduleCode", "SPORTS_MODULE", "name", "The thao", "domainGroup", "SPORTS",
                "icon", "TrophyOutlined", "color", "#389e0d",
                "description", "San the thao: bong da, tennis, cau long...",
                "templateFields", List.of(
                    Map.of("key", "sport", "label", "Mon the thao", "inputType", "select",
                        "required", true, "options", List.of("Bong da", "Bong ro", "Cau long", "Tennis")),
                    Map.of("key", "hasLighting", "label", "Co den chieu sang", "inputType", "boolean",
                        "required", false))),
            Map.of("moduleCode", "HOTEL_MODULE", "name", "Khach san & Luu tru", "domainGroup", "HOSPITALITY",
                "icon", "HomeOutlined", "color", "#722ed1",
                "description", "Phong khach san, homestay, resort theo dem",
                "templateFields", List.of(
                    Map.of("key", "roomClass", "label", "Hang phong", "inputType", "select",
                        "required", true, "options", List.of("Tieu chuan", "Cao cap", "Hang sang")),
                    Map.of("key", "maxGuest", "label", "So khach toi da", "inputType", "number",
                        "required", true))),
            Map.of("moduleCode", "CINEMA_MODULE", "name", "Rap phim & Giai tri", "domainGroup", "ENTERTAINMENT",
                "icon", "VideoCameraOutlined", "color", "#1677ff",
                "description", "Phong chieu phim, rap xem phim theo suat",
                "templateFields", List.of(
                    Map.of("key", "screenType", "label", "Loai phong chieu", "inputType", "select",
                        "required", true, "options", List.of("2D", "3D", "IMAX", "4DX")),
                    Map.of("key", "seatCount", "label", "So ghe ngoi", "inputType", "number",
                        "required", true))),
            Map.of("moduleCode", "CLINIC_MODULE", "name", "Y te & Phong kham", "domainGroup", "HEALTHCARE",
                "icon", "MedicineBoxOutlined", "color", "#13c2c2",
                "description", "Phong kham, dat lich bac si theo chuyen khoa",
                "templateFields", List.of(
                    Map.of("key", "specialty", "label", "Chuyen khoa", "inputType", "select",
                        "required", true, "options", List.of("Noi", "Ngoai", "Nhi", "Da lieu", "Tai mui hong", "Rang ham mat")),
                    Map.of("key", "doctorName", "label", "Bac si phu trach", "inputType", "text", "required", true),
                    Map.of("key", "consultationDurationMinutes", "label", "Thoi luong kham (phut)", "inputType", "number", "required", false))),
            Map.of("moduleCode", "SPA_MODULE", "name", "Spa & Dich vu ca nhan", "domainGroup", "PERSONAL_SERVICE",
                "icon", "SkinOutlined", "color", "#eb2f96",
                "description", "Spa, salon, massage, cham soc da mat",
                "templateFields", List.of(
                    Map.of("key", "serviceType", "label", "Loai dich vu", "inputType", "select",
                        "required", true, "options", List.of("Massage", "Cham soc da", "Cat toc")),
                    Map.of("key", "therapist", "label", "Nhan su phu trach", "inputType", "text", "required", false))),
            Map.of("moduleCode", "TRANSPORT_MODULE", "name", "Du lich & Van chuyen", "domainGroup", "TRAVEL_TRANSPORT",
                "icon", "CarOutlined", "color", "#fa8c16",
                "description", "Xe du lich, xe dua don, dat ghe theo chuyen",
                "templateFields", List.of(
                    Map.of("key", "vehicleType", "label", "Loai xe", "inputType", "select",
                        "required", true, "options", List.of("16 cho", "29 cho", "45 cho")),
                    Map.of("key", "route", "label", "Tuyen duong", "inputType", "text", "required", true))),
            Map.of("moduleCode", "EDU_MODULE", "name", "Giao duc & Dao tao", "domainGroup", "EDUCATION",
                "icon", "ReadOutlined", "color", "#faad14",
                "description", "Lop hoc, phong hoc, dat lich hoc theo buoi",
                "templateFields", List.of(
                    Map.of("key", "capacity", "label", "Suc chua (hoc vien)", "inputType", "number", "required", true))),
            Map.of("moduleCode", "ENTERPRISE_MODULE", "name", "Doanh nghiep noi bo", "domainGroup", "CORPORATE",
                "icon", "BankOutlined", "color", "#595959",
                "description", "Phong hop, tai san noi bo, dat cho co phe duyet",
                "templateFields", List.of(
                    Map.of("key", "equipment", "label", "Thiet bi kem theo", "inputType", "multi_select",
                        "required", false, "options", List.of("TV", "Projector", "Mic", "Conference Cam")),
                    Map.of("key", "approvalFlow", "label", "Can phe duyet", "inputType", "boolean", "required", false))),
            Map.of("moduleCode", "PUBLIC_SERVICE_MODULE", "name", "Dich vu cong", "domainGroup", "PUBLIC_SERVICE",
                "icon", "AuditOutlined", "color", "#8c8c8c",
                "description", "Quay tiep nhan ho so, dich vu hanh chinh cong",
                "templateFields", List.of(
                    Map.of("key", "serviceName", "label", "Ten dich vu", "inputType", "text", "required", true),
                    Map.of("key", "ticketPrefix", "label", "Tien to so thu tu", "inputType", "text", "required", false))),
            Map.of("moduleCode", "RETAIL_SERVICE_MODULE", "name", "Ban le & Hau mai", "domainGroup", "RETAIL",
                "icon", "ShopOutlined", "color", "#fa541c",
                "description", "Dat lich bao hanh, bao tri, dich vu sau ban hang",
                "templateFields", List.of(
                    Map.of("key", "serviceLevel", "label", "Cap do dich vu", "inputType", "select",
                        "required", true, "options", List.of("Co ban", "Uu tien", "VIP")),
                    Map.of("key", "technician", "label", "Ky thuat vien", "inputType", "text", "required", false))),
            Map.of("moduleCode", "MANUFACTURING_MODULE", "name", "San xuat & Che tao", "domainGroup", "MANUFACTURING",
                "icon", "ToolOutlined", "color", "#874d00",
                "description", "Day chuyen san xuat, quan ly ca lam, bao tri may moc",
                "templateFields", List.of(
                    Map.of("key", "lineCode", "label", "Ma day chuyen", "inputType", "text", "required", true),
                    Map.of("key", "shift", "label", "Ca lam viec", "inputType", "select",
                        "required", true, "options", List.of("Ca 1", "Ca 2", "Ca 3")))),
            Map.of("moduleCode", "LOGISTICS_MODULE", "name", "Kho van & Van tai", "domainGroup", "LOGISTICS",
                "icon", "InboxOutlined", "color", "#ad6800",
                "description", "Cua kho, bai xep do, quan ly xe tai",
                "templateFields", List.of(
                    Map.of("key", "dockCode", "label", "Ma cua kho", "inputType", "text", "required", true),
                    Map.of("key", "maxTruckWeight", "label", "Tai trong xe toi da (tan)", "inputType", "number", "required", false))),
            Map.of("moduleCode", "LEGAL_MODULE", "name", "Tu van phap ly", "domainGroup", "LEGAL",
                "icon", "AuditOutlined", "color", "#531dab",
                "description", "Phong tu van luat, dat lich gap chuyen vien phap ly",
                "templateFields", List.of(
                    Map.of("key", "caseType", "label", "Loai vu viec", "inputType", "select",
                        "required", true, "options", List.of("Dan su", "Doanh nghiep", "Lao dong", "So huu tri tue")),
                    Map.of("key", "consultant", "label", "Chuyen vien tu van", "inputType", "text", "required", true))),
            Map.of("moduleCode", "REAL_ESTATE_MODULE", "name", "Bat dong san", "domainGroup", "REAL_ESTATE",
                "icon", "BuildOutlined", "color", "#003a8c",
                "description", "Dat lich xem nha, can ho, van phong",
                "templateFields", List.of(
                    Map.of("key", "projectName", "label", "Ten du an", "inputType", "text", "required", true),
                    Map.of("key", "propertyType", "label", "Loai bat dong san", "inputType", "select",
                        "required", true, "options", List.of("Can ho", "Nha pho", "Biet thu", "Van phong")))),
            Map.of("moduleCode", "AGRICULTURE_MODULE", "name", "Nong nghiep thong minh", "domainGroup", "AGRICULTURE",
                "icon", "EnvironmentOutlined", "color", "#135200",
                "description", "Nha kinh, kho lanh, khu uom, kiem soat moi truong",
                "templateFields", List.of(
                    Map.of("key", "facilityType", "label", "Loai co so", "inputType", "select",
                        "required", true, "options", List.of("Nha kinh", "Kho lanh", "Khu uom")),
                    Map.of("key", "temperatureControl", "label", "Kiem soat nhiet do", "inputType", "boolean", "required", false))),
            Map.of("moduleCode", "EVENT_MODULE", "name", "Su kien & Hoi nghi", "domainGroup", "EVENTS",
                "icon", "StarOutlined", "color", "#d4380d",
                "description", "San khau su kien, hoi truong, le cuoi, workshop",
                "templateFields", List.of(
                    Map.of("key", "eventType", "label", "Loai su kien", "inputType", "select",
                        "required", true, "options", List.of("Hoi nghi", "Liveshow", "Le cuoi", "Workshop", "Nhac song", "Hoi thao")),
                    Map.of("key", "crewLead", "label", "Nguoi phu trach", "inputType", "text", "required", false)))
        );
        return ResponseEntity.ok(catalog);
    }
}