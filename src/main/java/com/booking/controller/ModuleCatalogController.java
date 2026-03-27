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
            Map.of("domainGroup", "ENTERTAINMENT", "moduleCode", "CINEMA_MODULE", "name", "Rap phim", "features", List.of("soDoGhe", "suatChieu", "phongChieu")),
            Map.of("domainGroup", "HEALTHCARE", "moduleCode", "CLINIC_MODULE", "name", "Phong kham", "features", List.of("bacSi", "chuyenKhoa", "hoSoKham")),
            Map.of("domainGroup", "PERSONAL_SERVICE", "moduleCode", "SPA_MODULE", "name", "Spa & Dich vu ca nhan", "features", List.of("kyThuatVien", "goiDichVu", "phong")),
            Map.of("domainGroup", "HOSPITALITY", "moduleCode", "HOTEL_MODULE", "name", "Khach san & Luu tru", "features", List.of("loaiPhong", "nhanTraPhong", "tonKho")),
            Map.of("domainGroup", "TRAVEL_TRANSPORT", "moduleCode", "TRANSPORT_MODULE", "name", "Du lich & Van chuyen", "features", List.of("tuyen", "phuongTien", "diemDon")),
            Map.of("domainGroup", "EDUCATION", "moduleCode", "EDU_MODULE", "name", "Giao duc", "features", List.of("giaoVien", "lopHoc", "chuongTrinh")),
            Map.of("domainGroup", "CORPORATE", "moduleCode", "ENTERPRISE_MODULE", "name", "Doanh nghiep noi bo", "features", List.of("phongHop", "datTaiSan", "pheDuyet")),
            Map.of("domainGroup", "SPORTS", "moduleCode", "SPORTS_MODULE", "name", "The thao", "features", List.of("sanBai", "huanLuyenVien", "hoiVien")),
            Map.of("domainGroup", "PUBLIC_SERVICE", "moduleCode", "PUBLIC_SERVICE_MODULE", "name", "Dich vu cong", "features", List.of("quay", "soThuTu", "cuaSoDichVu")),
            Map.of("domainGroup", "RETAIL", "moduleCode", "RETAIL_SERVICE_MODULE", "name", "Ban le & Hau mai", "features", List.of("banDichVu", "lichHen", "kyThuatVien")),
            Map.of("domainGroup", "MANUFACTURING", "moduleCode", "MANUFACTURING_MODULE", "name", "San xuat", "features", List.of("dayChuyen", "caLam", "baoTri")),
            Map.of("domainGroup", "LOGISTICS", "moduleCode", "LOGISTICS_MODULE", "name", "Kho van & Van tai", "features", List.of("cuaKho", "xeTai", "khungXepDo")),
            Map.of("domainGroup", "LEGAL", "moduleCode", "LEGAL_MODULE", "name", "Tu van phap ly", "features", List.of("loaiVuViec", "chuyenVien", "hangDoiHoSo")),
            Map.of("domainGroup", "REAL_ESTATE", "moduleCode", "REAL_ESTATE_MODULE", "name", "Bat dong san", "features", List.of("showroom", "duAn", "lichXemNha")),
            Map.of("domainGroup", "AGRICULTURE", "moduleCode", "AGRICULTURE_MODULE", "name", "Nong nghiep thong minh", "features", List.of("coSo", "muaVu", "kiemSoatNhiet")),
            Map.of("domainGroup", "EVENTS", "moduleCode", "EVENT_MODULE", "name", "Su kien", "features", List.of("sanKhau", "doiNgu", "lichVanHanh"))
        );
        return ResponseEntity.ok(catalog);
    }
}
