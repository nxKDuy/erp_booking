package com.booking.config;

import com.booking.entity.*;
import com.booking.repository.*;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.sql.Connection;
import java.sql.Statement;
import java.util.*;

/**
 * Khởi tạo dữ liệu cơ bản: Roles + Users mẫu
 * Mỗi tài khoản mới bắt đầu TRỐNG — tự tạo dữ liệu riêng
 */
@Configuration
public class DataSeeder {

        @Bean
        CommandLineRunner initDatabase(
                        RoleRepository roleRepository,
                        UserRepository userRepository,
                        PasswordEncoder passwordEncoder,
                        DataSource dataSource,
                        ResourceTypeRepository resourceTypeRepository,
                        ResourceRepository resourceRepository,
                        ComboRepository comboRepository,
                        MaterialRepository materialRepository,
                        BookingRepository bookingRepository,
                        SystemLogRepository systemLogRepository) {

                return args -> {
                        System.out.println("=== KHOI TAO DU LIEU CO BAN ===");

                        // === DỌN DẸP DỮ LIỆU CŨ (owner_id IS NULL từ phiên bản cũ) ===
                        try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
                                // Drop old unique constraint on resource_types.code
                                stmt.execute("ALTER TABLE resource_types DROP CONSTRAINT IF EXISTS resource_types_code_key");
                                stmt.execute("ALTER TABLE resource_types DROP CONSTRAINT IF EXISTS uk_resource_types_code");
                                stmt.execute("DO $$ DECLARE r RECORD; BEGIN " +
                                                "FOR r IN (SELECT conname FROM pg_constraint c " +
                                                "JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey) "
                                                +
                                                "WHERE c.conrelid = 'resource_types'::regclass AND c.contype = 'u' " +
                                                "AND a.attname = 'code' AND array_length(c.conkey, 1) = 1) " +
                                                "LOOP EXECUTE 'ALTER TABLE resource_types DROP CONSTRAINT ' || r.conname; END LOOP; "
                                                +
                                                "EXCEPTION WHEN undefined_table THEN NULL; END $$;");

                                // Xóa tất cả dữ liệu mồ côi (không có owner) từ phiên bản cũ
                                // Thứ tự: child tables trước, rồi parent tables
                                int deleted = 0;
                                // booking_decorators là @ElementCollection con của bookings
                                deleted += stmt.executeUpdate(
                                                "DELETE FROM booking_decorators WHERE booking_id IN (SELECT id FROM bookings WHERE owner_id IS NULL)");
                                deleted += stmt.executeUpdate("DELETE FROM bookings WHERE owner_id IS NULL");
                                deleted += stmt.executeUpdate("DELETE FROM resources WHERE owner_id IS NULL");
                                deleted += stmt.executeUpdate("DELETE FROM resource_types WHERE owner_id IS NULL");
                                deleted += stmt.executeUpdate("DELETE FROM combos WHERE owner_id IS NULL");
                                deleted += stmt.executeUpdate("DELETE FROM system_logs WHERE owner_id IS NULL");
                                if (deleted > 0) {
                                        System.out.println("Da xoa " + deleted
                                                        + " ban ghi mo coi (khong co owner) tu phien ban cu");
                                }
                        } catch (Exception e) {
                                System.out.println("Bo qua loi migration: " + e.getMessage());
                        }

                        // ===== TẠO ROLES =====
                        Role adminRole = roleRepository.findByName("ROLE_ADMIN")
                                        .orElseGet(() -> roleRepository
                                                        .save(new Role("ROLE_ADMIN", "Quản trị viên hệ thống")));
                        Role staffRole = roleRepository.findByName("ROLE_STAFF")
                                        .orElseGet(() -> roleRepository
                                                        .save(new Role("ROLE_STAFF", "Nhân viên vận hành")));
                        System.out.println("Da dam bao vai tro: ROLE_ADMIN, ROLE_STAFF");

                        // ===== TẠO/ĐẢM BẢO USERS MẪU =====
                        User admin = userRepository.findByUsername("admin").orElseGet(() -> {
                                User u = new User("admin", passwordEncoder.encode("123456"));
                                u.setFullName("Quản trị viên");
                                u.setEmail("admin@booking.com");
                                u.setPhone("0901234567");
                                u.setTutorialCompleted(true);
                                u.addRole(adminRole);
                                return userRepository.save(u);
                        });

                        userRepository.findByUsername("staff").orElseGet(() -> {
                                User u = new User("staff", passwordEncoder.encode("123456"));
                                u.setFullName("Nhân viên");
                                u.setEmail("staff@booking.com");
                                u.setPhone("0912345678");
                                u.setTutorialCompleted(true);
                                u.addRole(staffRole);
                                return userRepository.save(u);
                        });

                        // Đồng bộ dữ liệu cũ: bất kỳ user nào chưa có ROLE_ADMIN thì gán ROLE_STAFF
                        userRepository.findAll().forEach(u -> {
                                boolean hasAdmin = u.getRoles().stream().anyMatch(r -> "ROLE_ADMIN".equals(r.getName()));
                                boolean hasStaff = u.getRoles().stream().anyMatch(r -> "ROLE_STAFF".equals(r.getName()));
                                if (!hasAdmin && !hasStaff) {
                                        u.addRole(staffRole);
                                        userRepository.save(u);
                                }
                        });

                        // ===== SEED DỮ LIỆU MẪU CHO ADMIN (IDEMPOTENT) =====
                        if (resourceRepository.findByOwner_Id(admin.getId()).isEmpty()) {
                                // Resource Types
                                ResourceType footballType = new ResourceType("FOOTBALL_FIELD", "Sân bóng");
                                footballType.setDescription("Sân bóng đá mini");
                                footballType.setIcon("FieldTimeOutlined");
                                footballType.setColor("#1890ff");
                                footballType.setDefaultPricingStrategy("HOURLY");
                                footballType.setStatus("ACTIVE");
                                footballType.setOwner(admin);
                                footballType.setAttributeSchema(List.of(
                                                Map.of("key", "fieldSize", "label", "Kích thước", "inputType", "SELECT",
                                                                "required", true,
                                                                "options", List.of("Sân 5", "Sân 7", "Sân 11")),
                                                Map.of("key", "hasLighting", "label", "Có đèn", "inputType", "BOOLEAN",
                                                                "required", false),
                                                Map.of("key", "maxHours", "label", "Giờ tối đa", "inputType", "NUMBER",
                                                                "required", false)));
                                footballType = resourceTypeRepository.save(footballType);

                                ResourceType meetingType = new ResourceType("MEETING_ROOM", "Phòng họp");
                                meetingType.setDescription("Phòng họp theo giờ");
                                meetingType.setIcon("TeamOutlined");
                                meetingType.setColor("#722ed1");
                                meetingType.setDefaultPricingStrategy("HOURLY");
                                meetingType.setStatus("ACTIVE");
                                meetingType.setOwner(admin);
                                meetingType.setAttributeSchema(List.of(
                                                Map.of("key", "capacity", "label", "Sức chứa", "inputType", "NUMBER",
                                                                "required", true),
                                                Map.of("key", "projector", "label", "Máy chiếu", "inputType", "BOOLEAN",
                                                                "required", false)));
                                meetingType = resourceTypeRepository.save(meetingType);

                                ResourceType spaType = new ResourceType("SPA_ROOM", "Phòng spa");
                                spaType.setDescription("Phòng trị liệu spa");
                                spaType.setIcon("SkinOutlined");
                                spaType.setColor("#eb2f96");
                                spaType.setDefaultPricingStrategy("HOURLY");
                                spaType.setStatus("ACTIVE");
                                spaType.setOwner(admin);
                                spaType.setAttributeSchema(List.of(
                                                Map.of("key", "vip", "label", "Phòng VIP", "inputType", "BOOLEAN",
                                                                "required", false),
                                                Map.of("key", "maxCapacity", "label", "Sức chứa", "inputType", "NUMBER",
                                                                "required", false)));
                                spaType = resourceTypeRepository.save(spaType);

                                // Resources
                                Resource fieldA1 = new Resource("Sân A1", footballType.getCode(),
                                                new BigDecimal("350000"));
                                fieldA1.setDescription("Sân cỏ nhân tạo A1");
                                fieldA1.setStatus("AVAILABLE");
                                fieldA1.setPricingStrategy("HOURLY");
                                fieldA1.setOwner(admin);
                                fieldA1.setImageUrl("https://picsum.photos/seed/field-a1-main/1200/800");
                                fieldA1.setDynamicAttributes(new HashMap<>(Map.of(
                                                "fieldSize", "Sân 7",
                                                "hasLighting", true,
                                                "maxHours", 24,
                                                "imageGallery", List.of(
                                                                "https://picsum.photos/seed/field-a1-1/1200/800",
                                                                "https://picsum.photos/seed/field-a1-2/1200/800",
                                                                "https://picsum.photos/seed/field-a1-3/1200/800",
                                                                "https://picsum.photos/seed/field-a1-4/1200/800"))));
                                fieldA1 = resourceRepository.save(fieldA1);

                                Resource fieldB1 = new Resource("Sân B1", footballType.getCode(),
                                                new BigDecimal("450000"));
                                fieldB1.setDescription("Sân tiêu chuẩn thi đấu");
                                fieldB1.setStatus("AVAILABLE");
                                fieldB1.setPricingStrategy("HOURLY");
                                fieldB1.setOwner(admin);
                                fieldB1.setImageUrl("https://picsum.photos/seed/field-b1-main/1200/800");
                                fieldB1.setDynamicAttributes(new HashMap<>(Map.of(
                                                "fieldSize", "Sân 11",
                                                "hasLighting", true,
                                                "maxHours", 36,
                                                "imageGallery", List.of(
                                                                "https://picsum.photos/seed/field-b1-1/1200/800",
                                                                "https://picsum.photos/seed/field-b1-2/1200/800",
                                                                "https://picsum.photos/seed/field-b1-3/1200/800",
                                                                "https://picsum.photos/seed/field-b1-4/1200/800"))));
                                fieldB1 = resourceRepository.save(fieldB1);

                                Resource meetingB2 = new Resource("Phòng họp B2", meetingType.getCode(),
                                                new BigDecimal("500000"));
                                meetingB2.setDescription("Phòng họp 12 người, có máy chiếu");
                                meetingB2.setStatus("AVAILABLE");
                                meetingB2.setPricingStrategy("HOURLY");
                                meetingB2.setOwner(admin);
                                meetingB2.setImageUrl("https://picsum.photos/seed/meeting-b2-main/1200/800");
                                meetingB2.setDynamicAttributes(new HashMap<>(Map.of(
                                                "capacity", 12,
                                                "projector", true,
                                                "maxHours", 10,
                                                "imageGallery", List.of(
                                                                "https://picsum.photos/seed/meeting-b2-1/1200/800",
                                                                "https://picsum.photos/seed/meeting-b2-2/1200/800",
                                                                "https://picsum.photos/seed/meeting-b2-3/1200/800",
                                                                "https://picsum.photos/seed/meeting-b2-4/1200/800"))));
                                meetingB2 = resourceRepository.save(meetingB2);

                                Resource spaVip = new Resource("Spa VIP 01", spaType.getCode(),
                                                new BigDecimal("700000"));
                                spaVip.setDescription("Phòng spa VIP riêng tư");
                                spaVip.setStatus("AVAILABLE");
                                spaVip.setPricingStrategy("HOURLY");
                                spaVip.setOwner(admin);
                                spaVip.setImageUrl("https://picsum.photos/seed/spa-vip-main/1200/800");
                                spaVip.setDynamicAttributes(new HashMap<>(Map.of(
                                                "vip", true,
                                                "maxCapacity", 2,
                                                "maxHours", 8,
                                                "imageGallery", List.of(
                                                                "https://picsum.photos/seed/spa-vip-1/1200/800",
                                                                "https://picsum.photos/seed/spa-vip-2/1200/800",
                                                                "https://picsum.photos/seed/spa-vip-3/1200/800",
                                                                "https://picsum.photos/seed/spa-vip-4/1200/800"))));
                                spaVip = resourceRepository.save(spaVip);

                                // Materials
                                Material water = new Material("Nước suối", "chai", 2, "AUTO_DEDUCT");
                                water.setStockQuantity(120);
                                water.setUnitPrice(new BigDecimal("8000"));
                                water.setImageUrl("https://picsum.photos/seed/material-water-main/800/600");
                                water.setResourceType(meetingType);
                                water.setOwner(admin);
                                materialRepository.save(water);

                                Material towel = new Material("Khăn lạnh", "cái", 2, "CONFIRM_REQUIRED");
                                towel.setStockQuantity(200);
                                towel.setUnitPrice(new BigDecimal("5000"));
                                towel.setImageUrl("https://picsum.photos/seed/material-towel-main/800/600");
                                towel.setResourceType(spaType);
                                towel.setOwner(admin);
                                materialRepository.save(towel);

                                Material footballBall = new Material("Bóng thi đấu tiêu chuẩn", "quả", 1, "CONFIRM_REQUIRED");
                                footballBall.setStockQuantity(30);
                                footballBall.setUnitPrice(new BigDecimal("220000"));
                                footballBall.setImageUrl("https://picsum.photos/seed/material-football-ball/800/600");
                                footballBall.setResourceType(footballType);
                                footballBall.setOwner(admin);
                                materialRepository.save(footballBall);

                                Material projectorCable = new Material("Dây HDMI dự phòng", "sợi", 1, "AUTO_DEDUCT");
                                projectorCable.setStockQuantity(60);
                                projectorCable.setUnitPrice(new BigDecimal("45000"));
                                projectorCable.setImageUrl("https://picsum.photos/seed/material-hdmi-cable/800/600");
                                projectorCable.setResourceType(meetingType);
                                projectorCable.setOwner(admin);
                                materialRepository.save(projectorCable);

                                Material aromaOil = new Material("Tinh dầu trị liệu", "lọ", 1, "AUTO_DEDUCT");
                                aromaOil.setStockQuantity(90);
                                aromaOil.setUnitPrice(new BigDecimal("68000"));
                                aromaOil.setImageUrl("https://picsum.photos/seed/material-aroma-oil/800/600");
                                aromaOil.setResourceType(spaType);
                                aromaOil.setOwner(admin);
                                materialRepository.save(aromaOil);

                                // Combo
                                Combo combo = new Combo("Gói Ưu đãi Đầu tuần", "Giảm giá cho booking đầu tuần");
                                combo.setOwner(admin);
                                combo.setStatus("ACTIVE");
                                combo.setDiscountPercent(15);
                                combo.setMinBookingAmount(new BigDecimal("300000"));
                                combo.setMaxDiscountAmount(new BigDecimal("200000"));
                                combo.setApplicableResourceTypes(List.of(footballType.getCode(), meetingType.getCode(),
                                                spaType.getCode()));
                                combo.setItems(List.of(
                                                Map.of("itemType", "RESOURCE", "itemId", fieldA1.getId().toString(),
                                                                "name", fieldA1.getName(),
                                                                "price", fieldA1.getBasePrice()),
                                                Map.of("itemType", "RESOURCE", "itemId", meetingB2.getId().toString(),
                                                                "name", meetingB2.getName(),
                                                                "price", meetingB2.getBasePrice()),
                                                Map.of("itemType", "SERVICE", "name", "Free đồ uống", "price", 0)));
                                comboRepository.save(combo);

                                // Bookings mẫu
                                Booking pendingBooking = new Booking();
                                pendingBooking.setResource(fieldA1);
                                pendingBooking.setStartTime(LocalDateTime.now().plusDays(1).withHour(8).withMinute(0)
                                                .withSecond(0).withNano(0));
                                pendingBooking.setEndTime(LocalDateTime.now().plusDays(1).withHour(22).withMinute(0)
                                                .withSecond(0).withNano(0));
                                pendingBooking.setCustomerName("Nguyễn Văn A");
                                pendingBooking.setCustomerEmail("customerA@example.com");
                                pendingBooking.setCustomerPhone("0988888888");
                                pendingBooking.setPricingStrategy("HOURLY");
                                pendingBooking.setStatus("PENDING");
                                pendingBooking.setTotalPrice(new BigDecimal("5880000"));
                                pendingBooking.setPaymentMethod("NONE");
                                pendingBooking.setPaymentStatus("UNPAID");
                                pendingBooking.setPaymentMode("FULL");
                                pendingBooking.setPaymentAmount(new BigDecimal("5880000"));
                                pendingBooking.setPaidAmount(BigDecimal.ZERO);
                                pendingBooking.setRemainingAmount(new BigDecimal("5880000"));
                                pendingBooking.setOwner(admin);
                                pendingBooking.setAppliedDecorators(List.of("VAT: +588000đ"));
                                pendingBooking.setNotes("Booking mẫu cho test >12 giờ");
                                pendingBooking = bookingRepository.save(pendingBooking);

                                Booking confirmedBooking = new Booking();
                                confirmedBooking.setResource(meetingB2);
                                confirmedBooking.setStartTime(LocalDateTime.now().plusDays(2).withHour(9).withMinute(0)
                                                .withSecond(0).withNano(0));
                                confirmedBooking.setEndTime(LocalDateTime.now().plusDays(2).withHour(12).withMinute(30)
                                                .withSecond(0).withNano(0));
                                confirmedBooking.setCustomerName("Trần Thị B");
                                confirmedBooking.setCustomerEmail("customerB@example.com");
                                confirmedBooking.setCustomerPhone("0977777777");
                                confirmedBooking.setPricingStrategy("HOURLY");
                                confirmedBooking.setStatus("CONFIRMED");
                                confirmedBooking.setTotalPrice(new BigDecimal("1925000"));
                                confirmedBooking.setPaymentMethod("VNPAY");
                                confirmedBooking.setPaymentStatus("PENDING");
                                confirmedBooking.setPaymentMode("DEPOSIT");
                                confirmedBooking.setDepositPercent(30);
                                confirmedBooking.setPaymentAmount(new BigDecimal("577500"));
                                confirmedBooking.setPaidAmount(BigDecimal.ZERO);
                                confirmedBooking.setRemainingAmount(new BigDecimal("1347500"));
                                confirmedBooking.setPaymentTxnRef("SEEDVNPAY001");
                                confirmedBooking.setOwner(admin);
                                confirmedBooking.setAppliedDecorators(List.of("ServiceFee: +87500đ"));
                                confirmedBooking.setNotes("Booking mẫu để test thanh toán VNPAY");
                                confirmedBooking = bookingRepository.save(confirmedBooking);

                                Booking completedBooking = new Booking();
                                completedBooking.setResource(spaVip);
                                completedBooking.setStartTime(LocalDateTime.now().minusDays(1).withHour(14)
                                                .withMinute(0).withSecond(0).withNano(0));
                                completedBooking.setEndTime(LocalDateTime.now().minusDays(1).withHour(16).withMinute(0)
                                                .withSecond(0).withNano(0));
                                completedBooking.setCustomerName("Lê Thị C");
                                completedBooking.setCustomerEmail("customerC@example.com");
                                completedBooking.setCustomerPhone("0966666666");
                                completedBooking.setPricingStrategy("HOURLY");
                                completedBooking.setStatus("COMPLETED");
                                completedBooking.setTotalPrice(new BigDecimal("1540000"));
                                completedBooking.setPaymentMethod("QR");
                                completedBooking.setPaymentStatus("PAID");
                                completedBooking.setPaymentMode("FULL");
                                completedBooking.setPaymentAmount(new BigDecimal("1540000"));
                                completedBooking.setPaidAmount(new BigDecimal("1540000"));
                                completedBooking.setRemainingAmount(BigDecimal.ZERO);
                                completedBooking.setPaymentTxnRef("SEEDQR001");
                                completedBooking.setPaymentGatewayTxn("ADMIN_QR_CONFIRMED");
                                completedBooking.setPaidAt(LocalDateTime.now().minusDays(1).withHour(16).withMinute(5)
                                                .withSecond(0).withNano(0));
                                completedBooking.setOwner(admin);
                                completedBooking.setAppliedDecorators(List.of("Holiday: +210000đ"));
                                completedBooking.setNotes("Booking mẫu đã hoàn thành");
                                completedBooking = bookingRepository.save(completedBooking);

                                // Logs mẫu
                                SystemLog log1 = new SystemLog("SYSTEM", "DataSeeder", "SeedCompleted",
                                                "Đã seed dữ liệu mẫu đầy đủ cho admin", "SUCCESS");
                                log1.setOwner(admin);
                                log1.setDetails(Map.of("resourceCount", 4, "bookingCount", 3, "materialCount", 2));
                                systemLogRepository.save(log1);

                                SystemLog log2 = new SystemLog("EMAIL", "EmailNotificationObserver", "BookingConfirmed",
                                                "Đã gửi email xác nhận booking mẫu", "SUCCESS");
                                log2.setOwner(admin);
                                log2.setBookingId(confirmedBooking.getId());
                                log2.setDetails(Map.of("recipient", confirmedBooking.getCustomerEmail()));
                                systemLogRepository.save(log2);

                                System.out.println(
                                                "Da seed du lieu day du cho admin: resource types, resources, materials, bookings, combos, logs");
                        }

                        seedMultiDomainCatalog(admin, resourceTypeRepository, resourceRepository, materialRepository);

                        System.out.println("=== HOAN TAT KHOI TAO DU LIEU CO BAN ===");
                };
        }

        private static void seedMultiDomainCatalog(User owner,
                        ResourceTypeRepository resourceTypeRepository,
                        ResourceRepository resourceRepository,
                        MaterialRepository materialRepository) {

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "CINEMA_SCREEN",
                                "Phong chieu phim",
                                "ENTERTAINMENT",
                                "CINEMA_MODULE",
                                "Lich chieu phim theo suat",
                                "VideoCameraOutlined",
                                "#1677ff",
                                List.of(
                                                Map.of("key", "screenType", "label", "Loai phong chieu", "inputType",
                                                                "SELECT", "required", true, "options",
                                                                List.of("2D", "3D", "IMAX", "4DX")),
                                                Map.of("key", "seatCount", "label", "So ghe", "inputType", "NUMBER",
                                                                "required", true),
                                                Map.of("key", "suggestedTimeSlots", "label", "Khung gio goi y",
                                                                "inputType", "JSON", "required", false)),
                                "Phong chieu A - Cum trung tam",
                                new BigDecimal("250000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "CLINIC_ROOM",
                                "Phong kham",
                                "HEALTHCARE",
                                "CLINIC_MODULE",
                                "Dat lich bac si theo chuyen khoa",
                                "MedicineBoxOutlined",
                                "#13c2c2",
                                List.of(
                                                Map.of("key", "specialty", "label", "Chuyen khoa", "inputType", "SELECT",
                                                                "required", true, "options",
                                                                List.of("Noi", "Ngoai", "Nhi", "Da lieu", "Tai mui hong", "Rang ham mat")),
                                                Map.of("key", "doctorName", "label", "Bac si phu trach", "inputType",
                                                                "TEXT", "required", true),
                                                Map.of("key", "consultationDurationMinutes", "label", "Thoi luong kham (phut)", "inputType",
                                                                "NUMBER", "required", false)),
                                "Phong kham Noi tong quat 01",
                                new BigDecimal("300000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "SALON_SERVICE_ROOM",
                                "Phong dich vu ca nhan",
                                "PERSONAL_SERVICE",
                                "SPA_MODULE",
                                "Spa, salon, cham soc ca nhan",
                                "SkinOutlined",
                                "#eb2f96",
                                List.of(
                                                Map.of("key", "serviceType", "label", "Loai dich vu", "inputType",
                                                                "SELECT", "required", true, "options",
                                                                List.of("Massage", "Cham soc da", "Cat toc")),
                                                Map.of("key", "therapist", "label", "Nhan su phu trach", "inputType",
                                                                "TEXT", "required", false)),
                                "Phong spa premium 02",
                                new BigDecimal("450000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "HOTEL_SUITE",
                                "Phong luu tru",
                                "HOSPITALITY",
                                "HOTEL_MODULE",
                                "Dat phong luu tru theo dem",
                                "HomeOutlined",
                                "#722ed1",
                                List.of(
                                                Map.of("key", "roomClass", "label", "Hang phong", "inputType", "SELECT",
                                                                "required", true, "options",
                                                                List.of("Tieu chuan", "Cao cap", "Hang sang")),
                                                Map.of("key", "maxGuest", "label", "So khach toi da", "inputType",
                                                                "NUMBER", "required", true)),
                                "Phong hang sang 1806",
                                new BigDecimal("1200000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "TOUR_VEHICLE",
                                "Phuong tien du lich",
                                "TRAVEL_TRANSPORT",
                                "TRANSPORT_MODULE",
                                "Dat ghe xe/xe dua don theo chuyen",
                                "CarOutlined",
                                "#fa8c16",
                                List.of(
                                                Map.of("key", "vehicleType", "label", "Loai xe", "inputType", "SELECT",
                                                                "required", true, "options",
                                                                List.of("16 cho", "29 cho", "45 cho")),
                                                Map.of("key", "route", "label", "Tuyen", "inputType", "TEXT",
                                                                "required", true)),
                                "Xe tour 29 cho - Tuyen A",
                                new BigDecimal("900000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "CLASSROOM",
                                "Phong hoc",
                                "EDUCATION",
                                "EDU_MODULE",
                                "Dat lich lop hoc, phong hoc, buoi hoc",
                                "ReadOutlined",
                                "#52c41a",
                                List.of(
                                                Map.of("key", "subject", "label", "Mon hoc", "inputType", "TEXT",
                                                                "required", false),
                                                Map.of("key", "capacity", "label", "Suc chua", "inputType", "NUMBER",
                                                                "required", true)),
                                "Phong hoc B304",
                                new BigDecimal("220000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "MEETING_SUITE",
                                "Phong hop doanh nghiep",
                                "CORPORATE",
                                "ENTERPRISE_MODULE",
                                "Dat tai nguyen noi bo doanh nghiep",
                                "TeamOutlined",
                                "#2f54eb",
                                List.of(
                                                Map.of("key", "equipment", "label", "Thiet bi", "inputType", "MULTI_SELECT",
                                                                "required", false, "options",
                                                                List.of("TV", "Projector", "Mic", "Conference Cam")),
                                                Map.of("key", "approvalFlow", "label", "Can phe duyet", "inputType",
                                                                "BOOLEAN", "required", false)),
                                "Phong hop M12",
                                new BigDecimal("380000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "SPORT_COURT",
                                "San thi dau",
                                "SPORTS",
                                "SPORTS_MODULE",
                                "Dat san da mon the thao",
                                "TrophyOutlined",
                                "#389e0d",
                                List.of(
                                                Map.of("key", "sport", "label", "Mon the thao", "inputType", "SELECT",
                                                                "required", true, "options",
                                                                List.of("Bong da", "Bong ro", "Cau long", "Tennis")),
                                                Map.of("key", "hasLighting", "label", "Co den", "inputType", "BOOLEAN",
                                                                "required", false)),
                                "San da nang S1",
                                new BigDecimal("320000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "PUBLIC_COUNTER",
                                "Quay dich vu cong",
                                "PUBLIC_SERVICE",
                                "PUBLIC_SERVICE_MODULE",
                                "Dat lich tiep nhan ho so va dich vu hanh chinh",
                                "BankOutlined",
                                "#595959",
                                List.of(
                                                Map.of("key", "serviceName", "label", "Dich vu", "inputType", "TEXT",
                                                                "required", true),
                                                Map.of("key", "ticketPrefix", "label", "Tien to so thu tu", "inputType",
                                                                "TEXT", "required", false)),
                                "Quay tiep nhan A01",
                                new BigDecimal("100000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "SERVICE_DESK",
                                "Ban tiep nhan hau mai",
                                "RETAIL",
                                "RETAIL_SERVICE_MODULE",
                                "Dat lich bao hanh, bao tri, hau mai",
                                "ShopOutlined",
                                "#fa541c",
                                List.of(
                                                Map.of("key", "serviceLevel", "label", "Muc dich vu", "inputType",
                                                                "SELECT", "required", true, "options",
                                                                List.of("Co ban", "Uu tien", "VIP")),
                                                Map.of("key", "technician", "label", "Ky thuat vien", "inputType", "TEXT",
                                                                "required", false)),
                                "Ban bao hanh R2",
                                new BigDecimal("180000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "MANUFACTURING_LINE",
                                "Day chuyen san xuat",
                                "MANUFACTURING",
                                "MANUFACTURING_MODULE",
                                "Dat lich day chuyen, bao tri, doi ca san xuat",
                                "BuildOutlined",
                                "#531dab",
                                List.of(
                                                Map.of("key", "lineCode", "label", "Ma day chuyen", "inputType", "TEXT", "required", true),
                                                Map.of("key", "shift", "label", "Ca lam", "inputType", "SELECT", "required", true, "options",
                                                                List.of("Ca 1", "Ca 2", "Ca 3"))),
                                "Day chuyen A - Nha may 1",
                                new BigDecimal("1500000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "WAREHOUSE_DOCK",
                                "Cua xuat nhap kho",
                                "LOGISTICS",
                                "LOGISTICS_MODULE",
                                "Dat lich cua kho, xe giao nhan, khung gio xep do",
                                "InboxOutlined",
                                "#096dd9",
                                List.of(
                                                Map.of("key", "dockCode", "label", "Ma cua kho", "inputType", "TEXT", "required", true),
                                                Map.of("key", "maxTruckWeight", "label", "Tai trong toi da", "inputType", "NUMBER", "required", false)),
                                "Dock 03 - Khu kho trung tam",
                                new BigDecimal("420000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "LEGAL_CONSULT_ROOM",
                                "Phong tu van phap ly",
                                "LEGAL",
                                "LEGAL_MODULE",
                                "Dat lich tu van luat su, ho so vu viec",
                                "AuditOutlined",
                                "#cf1322",
                                List.of(
                                                Map.of("key", "caseType", "label", "Loai vu viec", "inputType", "SELECT", "required", true, "options",
                                                                List.of("Dan su", "Doanh nghiep", "Lao dong", "So huu tri tue")),
                                                Map.of("key", "consultant", "label", "Chuyen vien phu trach", "inputType", "TEXT", "required", true)),
                                "Phong tu van L1",
                                new BigDecimal("650000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "REAL_ESTATE_SHOWROOM",
                                "Showroom bat dong san",
                                "REAL_ESTATE",
                                "REAL_ESTATE_MODULE",
                                "Dat lich xem nha mau, tu van du an",
                                "ApartmentOutlined",
                                "#08979c",
                                List.of(
                                                Map.of("key", "projectName", "label", "Ten du an", "inputType", "TEXT", "required", true),
                                                Map.of("key", "propertyType", "label", "Loai bat dong san", "inputType", "SELECT", "required", true, "options",
                                                                List.of("Can ho", "Nha pho", "Biet thu", "Van phong"))),
                                "Showroom Du an Riverside",
                                new BigDecimal("500000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "AGRI_FACILITY",
                                "Co so nong nghiep thong minh",
                                "AGRICULTURE",
                                "AGRICULTURE_MODULE",
                                "Dat lich khu trong trong, kho lanh, bao tri nong trai",
                                "CloudOutlined",
                                "#237804",
                                List.of(
                                                Map.of("key", "facilityType", "label", "Loai co so", "inputType", "SELECT", "required", true, "options",
                                                                List.of("Nha kinh", "Kho lanh", "Khu uom")),
                                                Map.of("key", "temperatureControl", "label", "Co dieu khien nhiet", "inputType", "BOOLEAN", "required", false)),
                                "Nha kinh AG-01",
                                new BigDecimal("360000"));

                ensureResourceTypeAndSampleResource(
                                owner,
                                resourceTypeRepository,
                                resourceRepository,
                                "EVENT_STAGE",
                                "San khau su kien",
                                "EVENTS",
                                "EVENT_MODULE",
                                "Dat lich san khau, am thanh, ban to chuc",
                                "NotificationOutlined",
                                "#d46b08",
                                List.of(
                                                Map.of("key", "eventType", "label", "Loai su kien", "inputType", "SELECT", "required", true, "options",
                                                                List.of("Hoi nghi", "Liveshow", "Le cuoi", "Workshop")),
                                                Map.of("key", "crewLead", "label", "To truong dieu phoi", "inputType", "TEXT", "required", false)),
                                "San khau B",
                                new BigDecimal("980000"));

                backfillResourceMedia(owner, resourceRepository);
                seedMaterialSamplesForCatalog(owner, resourceTypeRepository, resourceRepository, materialRepository);

                System.out.println("Da cap nhat catalog da linh vuc ERP (core + module) thanh cong");
        }

        private static void backfillResourceMedia(User owner, ResourceRepository resourceRepository) {
                List<Resource> resources = resourceRepository.findByOwner_Id(owner.getId());
                for (Resource resource : resources) {
                        boolean changed = false;
                        if (resource.getImageUrl() == null || resource.getImageUrl().isBlank()) {
                                resource.setImageUrl("https://picsum.photos/seed/" + resource.getType().toLowerCase() + "-main/1200/800");
                                changed = true;
                        }

                        Map<String, Object> attrs = resource.getDynamicAttributes() != null
                                        ? new HashMap<>(resource.getDynamicAttributes())
                                        : new HashMap<>();
                        Object galleryObj = attrs.get("imageGallery");
                        if (!(galleryObj instanceof List<?> gallery) || gallery.isEmpty()) {
                                attrs.put("imageGallery", List.of(
                                                "https://picsum.photos/seed/" + resource.getType().toLowerCase() + "-1/1200/800",
                                                "https://picsum.photos/seed/" + resource.getType().toLowerCase() + "-2/1200/800",
                                                "https://picsum.photos/seed/" + resource.getType().toLowerCase() + "-3/1200/800"));
                                resource.setDynamicAttributes(attrs);
                                changed = true;
                        }

                        if (changed) {
                                resourceRepository.save(resource);
                        }
                }
        }

        private static void seedMaterialSamplesForCatalog(
                        User owner,
                        ResourceTypeRepository resourceTypeRepository,
                        ResourceRepository resourceRepository,
                        MaterialRepository materialRepository) {
                List<Resource> resources = resourceRepository.findByOwner_Id(owner.getId());
                Map<String, Resource> firstResourceByType = new HashMap<>();
                for (Resource resource : resources) {
                        firstResourceByType.putIfAbsent(resource.getType(), resource);
                }

                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType, "CINEMA_SCREEN",
                                "Bắp rang bơ", "hộp", 2, "CONFIRM_REQUIRED", new BigDecimal("35000"),
                                "https://picsum.photos/seed/material-popcorn/800/600");
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType, "CLINIC_ROOM",
                                "Khẩu trang y tế", "cái", 2, "AUTO_DEDUCT", new BigDecimal("3000"),
                                "https://picsum.photos/seed/material-mask/800/600");
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType, "HOTEL_SUITE",
                                "Bộ amenities", "bộ", 1, "AUTO_DEDUCT", new BigDecimal("45000"),
                                "https://picsum.photos/seed/material-amenities/800/600");
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType, "SPORT_COURT",
                                "Lưới thi đấu", "bộ", 1, "CONFIRM_REQUIRED", new BigDecimal("180000"),
                                "https://picsum.photos/seed/material-sport-net/800/600");
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType, "EVENT_STAGE",
                                "Micro không dây", "bộ", 1, "CONFIRM_REQUIRED", new BigDecimal("320000"),
                                "https://picsum.photos/seed/material-wireless-mic/800/600");

                List<Material> allMaterials = materialRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId());
                for (Material material : allMaterials) {
                        if (material.getImageUrl() == null || material.getImageUrl().isBlank()) {
                                String seed = material.getName().toLowerCase().replaceAll("[^a-z0-9]+", "-");
                                material.setImageUrl("https://picsum.photos/seed/material-" + seed + "/800/600");
                                materialRepository.save(material);
                        }
                }
        }

        private static void ensureMaterialForType(
                        User owner,
                        ResourceTypeRepository resourceTypeRepository,
                        MaterialRepository materialRepository,
                        Map<String, Resource> firstResourceByType,
                        String typeCode,
                        String name,
                        String unit,
                        int quantityPerBooking,
                        String deductionMode,
                        BigDecimal unitPrice,
                        String imageUrl) {
                Resource sampleResource = firstResourceByType.get(typeCode);
                if (sampleResource == null) {
                        return;
                }

                ResourceType resourceType = resourceTypeRepository.findByCodeAndOwner_Id(typeCode, owner.getId())
                                .orElse(null);
                if (resourceType == null) {
                        return;
                }

                boolean exists = materialRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId())
                                .stream()
                                .anyMatch(item -> Objects.equals(item.getName(), name)
                                                && item.getResourceType() != null
                                                && Objects.equals(item.getResourceType().getCode(), typeCode));
                if (exists) {
                        return;
                }

                Material material = new Material(name, unit, quantityPerBooking, deductionMode);
                material.setStockQuantity(100);
                material.setUnitPrice(unitPrice);
                material.setImageUrl(imageUrl);
                material.setResourceType(resourceType);
                material.setOwner(owner);
                materialRepository.save(material);
        }

        private static void ensureResourceTypeAndSampleResource(
                        User owner,
                        ResourceTypeRepository resourceTypeRepository,
                        ResourceRepository resourceRepository,
                        String code,
                        String name,
                        String domainGroup,
                        String moduleCode,
                        String description,
                        String icon,
                        String color,
                        List<Map<String, Object>> attributeSchema,
                        String sampleResourceName,
                        BigDecimal samplePrice) {

                ResourceType type = resourceTypeRepository.findByCodeAndOwner_Id(code, owner.getId())
                                .orElseGet(() -> {
                                        ResourceType rt = new ResourceType(code, name);
                                        rt.setOwner(owner);
                                        return rt;
                                });

                type.setName(name);
                type.setDomainGroup(domainGroup);
                type.setModuleCode(moduleCode);
                type.setDescription(description);
                type.setIcon(icon);
                type.setColor(color);
                type.setDefaultPricingStrategy("HOURLY");
                type.setStatus("ACTIVE");
                type.setAttributeSchema(attributeSchema);
                ResourceType savedType = resourceTypeRepository.save(type);

                boolean hasSample = !resourceRepository.findByTypeAndOwner_Id(code, owner.getId()).isEmpty();
                if (!hasSample) {
                        Resource sample = new Resource(sampleResourceName, code, samplePrice);
                        sample.setOwner(owner);
                        sample.setStatus("AVAILABLE");
                        sample.setPricingStrategy("HOURLY");
                        sample.setDescription("Tai nguyen mau cho module " + savedType.getModuleCode());
                        sample.setImageUrl("https://picsum.photos/seed/" + code.toLowerCase() + "-main/1200/800");
                        sample.setDynamicAttributes(buildSampleDynamicAttributes(code, domainGroup, moduleCode));
                        resourceRepository.save(sample);
                }
        }

        private static Map<String, Object> buildSampleDynamicAttributes(String code, String domainGroup, String moduleCode) {
                Map<String, Object> attributes = new HashMap<>();
                attributes.put("domainGroup", domainGroup);
                attributes.put("moduleCode", moduleCode);
                attributes.put("contentSummary", "Thong tin mo ta day du theo module " + moduleCode);
                attributes.put("imageGallery", List.of(
                                "https://picsum.photos/seed/" + code.toLowerCase() + "-1/1200/800",
                                "https://picsum.photos/seed/" + code.toLowerCase() + "-2/1200/800",
                                "https://picsum.photos/seed/" + code.toLowerCase() + "-3/1200/800",
                                "https://picsum.photos/seed/" + code.toLowerCase() + "-4/1200/800"));

                switch (moduleCode) {
                        case "CINEMA_MODULE" -> {
                                attributes.put("screenType", "IMAX");
                                attributes.put("seatCount", 120);
                                attributes.put("suggestedTimeSlots", List.of(
                                                Map.of("key", "slot-morning", "label", "09:00 - 11:00"),
                                                Map.of("key", "slot-afternoon", "label", "14:00 - 16:00"),
                                                Map.of("key", "slot-evening", "label", "20:00 - 22:00")));
                        }
                        case "CLINIC_MODULE" -> {
                                attributes.put("specialty", "Noi");
                                attributes.put("doctorName", "BS. Nguyen Van Minh");
                                attributes.put("consultationDurationMinutes", 30);
                        }
                        case "HOTEL_MODULE" -> {
                                attributes.put("roomClass", "Hang sang");
                                attributes.put("maxGuest", 4);
                        }
                        case "TRANSPORT_MODULE" -> {
                                attributes.put("vehicleType", "29 cho");
                                attributes.put("route", "Trung tam - San bay");
                        }
                        case "EDU_MODULE" -> {
                                attributes.put("subject", "Luyen thi IELTS");
                                attributes.put("capacity", 35);
                        }
                        case "ENTERPRISE_MODULE" -> {
                                attributes.put("equipment", List.of("TV", "Projector", "Conference Cam"));
                                attributes.put("approvalFlow", true);
                        }
                        case "SPORTS_MODULE" -> {
                                attributes.put("sport", "Bong da");
                                attributes.put("hasLighting", true);
                        }
                        case "PUBLIC_SERVICE_MODULE" -> {
                                attributes.put("serviceName", "Cap doi GPLX");
                                attributes.put("ticketPrefix", "A");
                        }
                        case "RETAIL_SERVICE_MODULE" -> {
                                attributes.put("serviceLevel", "Uu tien");
                                attributes.put("technician", "Tran Quoc An");
                        }
                        case "MANUFACTURING_MODULE" -> {
                                attributes.put("lineCode", "LINE-A01");
                                attributes.put("shift", "Ca 2");
                        }
                        case "LOGISTICS_MODULE" -> {
                                attributes.put("dockCode", "DOCK-03");
                                attributes.put("maxTruckWeight", 15000);
                        }
                        case "LEGAL_MODULE" -> {
                                attributes.put("caseType", "Doanh nghiep");
                                attributes.put("consultant", "Luat su Le Thi Mai");
                        }
                        case "REAL_ESTATE_MODULE" -> {
                                attributes.put("projectName", "Riverside Premium");
                                attributes.put("propertyType", "Can ho");
                        }
                        case "AGRICULTURE_MODULE" -> {
                                attributes.put("facilityType", "Nha kinh");
                                attributes.put("temperatureControl", true);
                        }
                        case "EVENT_MODULE" -> {
                                attributes.put("eventType", "Hoi nghi");
                                attributes.put("crewLead", "Pham Minh Quan");
                        }
                        default -> attributes.put("contentSummary", "Module " + moduleCode + " san sang cho custom workflow");
                }

                return attributes;
        }
}
