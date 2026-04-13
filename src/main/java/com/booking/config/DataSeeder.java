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
                        MaterialCategoryRepository materialCategoryRepository,
                        BookingRepository bookingRepository,
                        InvoiceRepository invoiceRepository,
                        SystemLogRepository systemLogRepository,
                        com.booking.repository.ResourceTypeTemplateRepository templateRepository) {

                return args -> {
                        System.out.println("=== KHOI TAO DU LIEU CO BAN ===");

                        // === MIGRATION: đảm bảo các cột mới tồn tại ===
                        try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
                                // Thêm deposit_amount vào bookings nếu chưa có
                                stmt.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS deposit_amount NUMERIC(19,2) DEFAULT 0");
                                // Thêm payment_mode vào bookings nếu chưa có
                                stmt.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(50)");
                                stmt.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS created_by_user_id UUID");
                                stmt.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS created_by_display_name VARCHAR(200)");
                                stmt.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_by_user_id UUID");
                                stmt.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_by_display_name VARCHAR(200)");
                                stmt.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP");
                                stmt.execute("ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancellation_reason TEXT");
                                stmt.execute("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS last_handled_by_user_id UUID");
                                stmt.execute("ALTER TABLE invoices ADD COLUMN IF NOT EXISTS last_handled_by_display_name VARCHAR(200)");
                                System.out.println("Migration: đảm bảo cột deposit_amount, payment_mode, audit staff (bookings/invoices)");
                        } catch (Exception e) {
                                System.out.println("Migration warning: " + e.getMessage());
                        }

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
                        // TenantId cố định cho admin mặc định — mọi dữ liệu seed đi kèm với tenant này
                        final String DEFAULT_TENANT_ID = "DEFAULT_TENANT";

                        User admin = userRepository.findByUsername("admin").orElseGet(() -> {
                                User u = new User("admin", passwordEncoder.encode("123456"));
                                u.setFullName("Quản trị viên");
                                u.setEmail("admin@booking.com");
                                u.setPhone("0901234567");
                                u.setTutorialCompleted(true);
                                u.setTenantId(DEFAULT_TENANT_ID); // Tenant cố định cho seeded admin
                                u.addRole(adminRole);
                                return userRepository.save(u);
                        });
                        // Đảm bảo admin hiện tại có tenantId (với DB cũ chưa set)
                        if (admin.getTenantId() == null) {
                                admin.setTenantId(DEFAULT_TENANT_ID);
                                admin = userRepository.save(admin);
                        }

                        userRepository.findByUsername("staff").orElseGet(() -> {
                                User u = new User("staff", passwordEncoder.encode("123456"));
                                u.setFullName("Nhân viên");
                                u.setEmail("staff@booking.com");
                                u.setPhone("0912345678");
                                u.setTutorialCompleted(true);
                                u.setTenantId(DEFAULT_TENANT_ID); // Staff cùng tenant với default admin
                                u.addRole(staffRole);
                                return userRepository.save(u);
                        });

                        // Đồng bộ dữ liệu cũ: bất kỳ user nào chưa có ROLE_ADMIN thì gán ROLE_STAFF
                        // Đồng thời backfill tenantId cho user cũ chưa có tenant
                        final User finalAdmin = admin;
                        userRepository.findAll().forEach(u -> {
                                boolean hasAdmin = u.getRoles().stream()
                                                .anyMatch(r -> "ROLE_ADMIN".equals(r.getName()));
                                boolean hasStaff = u.getRoles().stream()
                                                .anyMatch(r -> "ROLE_STAFF".equals(r.getName()));
                                boolean changed = false;
                                if (!hasAdmin && !hasStaff) {
                                        u.addRole(staffRole);
                                        changed = true;
                                }
                                // Backfill tenantId cho user chưa có
                                if (u.getTenantId() == null) {
                                        if (hasAdmin) {
                                                u.setTenantId(DEFAULT_TENANT_ID);
                                        } else {
                                                // Staff cũ chưa có tenant — gán cùng tenant với admin mặc định
                                                u.setTenantId(finalAdmin.getTenantId());
                                        }
                                        changed = true;
                                }
                                if (changed) {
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
                                                "enforceMaxHours", false,
                                                "allowedPricingStrategies", List.of("HOURLY", "DAILY", "SMART_FLEX"),
                                                "maxDepositPercent", 50,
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
                                fieldB1.setPricingStrategy("DAILY");
                                fieldB1.setOwner(admin);
                                fieldB1.setImageUrl("https://picsum.photos/seed/field-b1-main/1200/800");
                                fieldB1.setDynamicAttributes(new HashMap<>(Map.of(
                                                "fieldSize", "Sân 11",
                                                "hasLighting", true,
                                                "maxHours", 36,
                                                "enforceMaxHours", false,
                                                "allowedPricingStrategies", List.of("DAILY", "HOURLY", "SMART_FLEX"),
                                                "maxDepositPercent", 60,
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
                                                "enforceMaxHours", false,
                                                "allowedPricingStrategies",
                                                List.of("HOURLY", "DAILY", "CUSTOM_UNIT", "SMART_FLEX"),
                                                "billingUnitMinutes", 90,
                                                "billingUnitLabel", "suất 90 phút",
                                                "maxDepositPercent", 40,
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
                                                "enforceMaxHours", false,
                                                "allowedPricingStrategies",
                                                List.of("HOURLY", "CUSTOM_UNIT", "SMART_FLEX"),
                                                "billingUnitMinutes", 45,
                                                "billingUnitLabel", "block 45 phút",
                                                "maxDepositPercent", 35,
                                                "imageGallery", List.of(
                                                                "https://picsum.photos/seed/spa-vip-1/1200/800",
                                                                "https://picsum.photos/seed/spa-vip-2/1200/800",
                                                                "https://picsum.photos/seed/spa-vip-3/1200/800",
                                                                "https://picsum.photos/seed/spa-vip-4/1200/800"))));
                                spaVip = resourceRepository.save(spaVip);

                                Map<String, MaterialCategory> defaultMaterialCategories = ensureDefaultMaterialCategories(
                                                admin, materialCategoryRepository);

                                // Materials
                                Material water = new Material("Nước suối", "chai", 2, "AUTO_DEDUCT");
                                water.setStockQuantity(120);
                                water.setUnitPrice(new BigDecimal("8000"));
                                water.setImageUrl("https://picsum.photos/seed/material-water-main/800/600");
                                water.setResourceType(meetingType);
                                water.setMaterialCategory(defaultMaterialCategories.get("Đồ uống"));
                                water.setOwner(admin);
                                materialRepository.save(water);

                                Material towel = new Material("Khăn lạnh", "cái", 2, "CONFIRM_REQUIRED");
                                towel.setStockQuantity(200);
                                towel.setUnitPrice(new BigDecimal("5000"));
                                towel.setImageUrl("https://picsum.photos/seed/material-towel-main/800/600");
                                towel.setResourceType(spaType);
                                towel.setMaterialCategory(defaultMaterialCategories.get("Vật tư phòng"));
                                towel.setOwner(admin);
                                materialRepository.save(towel);

                                Material footballBall = new Material("Bóng thi đấu tiêu chuẩn", "quả", 1,
                                                "CONFIRM_REQUIRED");
                                footballBall.setStockQuantity(30);
                                footballBall.setUnitPrice(new BigDecimal("220000"));
                                footballBall.setImageUrl("https://picsum.photos/seed/material-football-ball/800/600");
                                footballBall.setResourceType(footballType);
                                footballBall.setMaterialCategory(defaultMaterialCategories.get("Dụng cụ thể thao"));
                                footballBall.setOwner(admin);
                                materialRepository.save(footballBall);

                                Material projectorCable = new Material("Dây HDMI dự phòng", "sợi", 1, "AUTO_DEDUCT");
                                projectorCable.setStockQuantity(60);
                                projectorCable.setUnitPrice(new BigDecimal("45000"));
                                projectorCable.setImageUrl("https://picsum.photos/seed/material-hdmi-cable/800/600");
                                projectorCable.setResourceType(meetingType);
                                projectorCable.setMaterialCategory(defaultMaterialCategories.get("Thiết bị hỗ trợ"));
                                projectorCable.setOwner(admin);
                                materialRepository.save(projectorCable);

                                Material aromaOil = new Material("Tinh dầu trị liệu", "lọ", 1, "AUTO_DEDUCT");
                                aromaOil.setStockQuantity(90);
                                aromaOil.setUnitPrice(new BigDecimal("68000"));
                                aromaOil.setImageUrl("https://picsum.photos/seed/material-aroma-oil/800/600");
                                aromaOil.setResourceType(spaType);
                                aromaOil.setMaterialCategory(defaultMaterialCategories.get("Vật tư xác nhận"));
                                aromaOil.setOwner(admin);
                                materialRepository.save(aromaOil);

                                // Combo
                                seedComboCatalog(admin, comboRepository, resourceRepository);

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
                                confirmedBooking.setPaymentMethod("NONE");
                                confirmedBooking.setPaymentStatus("UNPAID");
                                confirmedBooking.setPaymentMode("FULL");
                                confirmedBooking.setPaymentAmount(new BigDecimal("1925000"));
                                confirmedBooking.setPaidAmount(BigDecimal.ZERO);
                                confirmedBooking.setRemainingAmount(new BigDecimal("1925000"));
                                confirmedBooking.setOwner(admin);
                                confirmedBooking.setAppliedDecorators(List.of("ServiceFee: +87500đ"));
                                confirmedBooking.setNotes("Booking mẫu đã xác nhận nhưng chưa thanh toán");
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

                                Booking completedUnpaidBooking = new Booking();
                                completedUnpaidBooking.setResource(fieldB1);
                                completedUnpaidBooking.setStartTime(LocalDateTime.now().minusDays(2).withHour(18)
                                                .withMinute(0).withSecond(0).withNano(0));
                                completedUnpaidBooking.setEndTime(LocalDateTime.now().minusDays(2).withHour(20)
                                                .withMinute(30).withSecond(0).withNano(0));
                                completedUnpaidBooking.setCustomerName("Phạm Quốc D");
                                completedUnpaidBooking.setCustomerEmail("customerD@example.com");
                                completedUnpaidBooking.setCustomerPhone("0955555555");
                                completedUnpaidBooking.setPricingStrategy("HOURLY");
                                completedUnpaidBooking.setStatus("COMPLETED");
                                completedUnpaidBooking.setTotalPrice(new BigDecimal("1215000"));
                                completedUnpaidBooking.setPaymentMethod("NONE");
                                completedUnpaidBooking.setPaymentStatus("UNPAID");
                                completedUnpaidBooking.setPaymentMode("FULL");
                                completedUnpaidBooking.setPaymentAmount(new BigDecimal("1215000"));
                                completedUnpaidBooking.setPaidAmount(BigDecimal.ZERO);
                                completedUnpaidBooking.setRemainingAmount(new BigDecimal("1215000"));
                                completedUnpaidBooking.setOwner(admin);
                                completedUnpaidBooking.setAppliedDecorators(List.of("ServiceFee: +67500đ"));
                                completedUnpaidBooking.setNotes("Booking mẫu đã hoàn thành nhưng chưa thanh toán");
                                completedUnpaidBooking = bookingRepository.save(completedUnpaidBooking);

                                Booking partialDepositBooking = new Booking();
                                partialDepositBooking.setResource(meetingB2);
                                partialDepositBooking.setStartTime(LocalDateTime.now().plusDays(4).withHour(13)
                                                .withMinute(0).withSecond(0).withNano(0));
                                partialDepositBooking.setEndTime(LocalDateTime.now().plusDays(4).withHour(17)
                                                .withMinute(0).withSecond(0).withNano(0));
                                partialDepositBooking.setCustomerName("Đỗ Minh E");
                                partialDepositBooking.setCustomerEmail("customerE@example.com");
                                partialDepositBooking.setCustomerPhone("0944444444");
                                partialDepositBooking.setPricingStrategy("HOURLY");
                                partialDepositBooking.setStatus("CONFIRMED");
                                partialDepositBooking.setTotalPrice(new BigDecimal("2200000"));
                                partialDepositBooking.setPaymentMethod("VNPAY");
                                partialDepositBooking.setPaymentStatus("PARTIALLY_PAID");
                                partialDepositBooking.setPaymentMode("DEPOSIT");
                                partialDepositBooking.setDepositPercent(40);
                                partialDepositBooking.setPaymentAmount(new BigDecimal("880000"));
                                partialDepositBooking.setDepositAmount(new BigDecimal("880000"));
                                partialDepositBooking.setPaidAmount(new BigDecimal("880000"));
                                partialDepositBooking.setRemainingAmount(new BigDecimal("1320000"));
                                partialDepositBooking.setPaymentTxnRef("SEED-DEPOSIT-002");
                                partialDepositBooking.setOwner(admin);
                                partialDepositBooking
                                                .setAppliedDecorators(List.of("VAT: +200000đ", "ServiceFee: +100000đ"));
                                partialDepositBooking.setNotes("Booking mẫu đã đặt cọc một phần");
                                partialDepositBooking = bookingRepository.save(partialDepositBooking);

                                Booking cancelledBooking = new Booking();
                                cancelledBooking.setResource(spaVip);
                                cancelledBooking.setStartTime(LocalDateTime.now().minusDays(3).withHour(10)
                                                .withMinute(0).withSecond(0).withNano(0));
                                cancelledBooking.setEndTime(LocalDateTime.now().minusDays(3).withHour(12)
                                                .withMinute(0).withSecond(0).withNano(0));
                                cancelledBooking.setCustomerName("Ngô Thu F");
                                cancelledBooking.setCustomerEmail("customerF@example.com");
                                cancelledBooking.setCustomerPhone("0933333333");
                                cancelledBooking.setPricingStrategy("HOURLY");
                                cancelledBooking.setStatus("CANCELLED");
                                cancelledBooking.setTotalPrice(new BigDecimal("1400000"));
                                cancelledBooking.setPaymentMethod("VNPAY");
                                cancelledBooking.setPaymentStatus("PAID");
                                cancelledBooking.setPaymentMode("DEPOSIT");
                                cancelledBooking.setDepositPercent(50);
                                cancelledBooking.setPaymentAmount(new BigDecimal("700000"));
                                cancelledBooking.setDepositAmount(new BigDecimal("700000"));
                                cancelledBooking.setPaidAmount(new BigDecimal("700000"));
                                cancelledBooking.setRemainingAmount(BigDecimal.ZERO);
                                cancelledBooking.setPaymentTxnRef("SEED-CANCEL-003");
                                cancelledBooking.setOwner(admin);
                                cancelledBooking.setAppliedDecorators(List.of("Holiday: +200000đ"));
                                cancelledBooking.setNotes("Booking mẫu đã hủy sau khi nhận cọc");
                                cancelledBooking = bookingRepository.save(cancelledBooking);

                                // Seed invoice đồng bộ với booking mẫu để luôn mở được từ màn booking
                                ensureSeedInvoice(invoiceRepository, pendingBooking);
                                ensureSeedInvoice(invoiceRepository, confirmedBooking);
                                ensureSeedInvoice(invoiceRepository, completedBooking);
                                ensureSeedInvoice(invoiceRepository, completedUnpaidBooking);
                                ensureSeedInvoice(invoiceRepository, partialDepositBooking);
                                ensureSeedInvoice(invoiceRepository, cancelledBooking);

                                // Logs mẫu
                                SystemLog log1 = new SystemLog("SYSTEM", "DataSeeder", "SeedCompleted",
                                                "Đã seed dữ liệu mẫu đầy đủ cho admin", "SUCCESS");
                                log1.setOwner(admin);
                                log1.setDetails(Map.of("resourceCount", 4, "bookingCount", 6, "materialCount", 5));
                                systemLogRepository.save(log1);

                                SystemLog log2 = new SystemLog("EMAIL", "EmailNotificationObserver", "BookingConfirmed",
                                                "Đã gửi email xác nhận booking mẫu", "SUCCESS");
                                log2.setOwner(admin);
                                log2.setBookingId(confirmedBooking.getId());
                                log2.setDetails(Map.of("recipient", confirmedBooking.getCustomerEmail()));
                                systemLogRepository.save(log2);

                                System.out.println(
                                                "Da seed du lieu day du cho admin: resource types, resources, materials, bookings, invoices, combos, logs");
                        }

                        seedMultiDomainCatalog(admin, resourceTypeRepository, resourceRepository, materialRepository,
                                        materialCategoryRepository);

                        seedVarietyBookingsIfNeeded(admin, resourceRepository, bookingRepository, invoiceRepository);
                        seedComboCatalog(admin, comboRepository, resourceRepository);
                        backfillInvoicesForOwner(admin, bookingRepository, invoiceRepository);

                        seedGlobalTemplates(templateRepository);

                        System.out.println("=== HOAN TAT KHOI TAO DU LIEU CO BAN ===");
                };
        }

        private static void ensureSeedInvoice(InvoiceRepository invoiceRepository, Booking booking) {
                if (booking == null || booking.getId() == null
                                || invoiceRepository.existsByBookingId(booking.getId())) {
                        return;
                }

                String invoiceStatus;
                if ("CANCELLED".equals(booking.getStatus())) {
                        BigDecimal deposit = booking.getDepositAmount() != null ? booking.getDepositAmount()
                                        : BigDecimal.ZERO;
                        invoiceStatus = deposit.compareTo(BigDecimal.ZERO) > 0 ? "CANCELLED" : "VOID";
                } else if ("PAID".equalsIgnoreCase(String.valueOf(booking.getPaymentStatus()))) {
                        invoiceStatus = "PAID";
                } else if ("COMPLETED".equals(booking.getStatus())) {
                        invoiceStatus = "ISSUED";
                } else {
                        invoiceStatus = "DRAFT";
                }

                BigDecimal total = booking.getTotalPrice() != null ? booking.getTotalPrice() : BigDecimal.ZERO;
                BigDecimal paid = booking.getPaidAmount() != null ? booking.getPaidAmount() : BigDecimal.ZERO;
                BigDecimal deposit = booking.getDepositAmount() != null
                                && booking.getDepositAmount().compareTo(BigDecimal.ZERO) > 0
                                                ? booking.getDepositAmount()
                                                : paid;
                BigDecimal remaining = booking.getRemainingAmount() != null
                                ? booking.getRemainingAmount()
                                : total.subtract(deposit).max(BigDecimal.ZERO);

                List<Map<String, Object>> lines = new ArrayList<>();
                Map<String, Object> serviceLine = new LinkedHashMap<>();
                serviceLine.put("itemType", "SERVICE");
                serviceLine.put("name", "Phí dịch vụ đặt lịch");
                serviceLine.put("detail",
                                booking.getResourceName() != null ? booking.getResourceName() : "Tài nguyên đã đặt");
                serviceLine.put("quantity", 1);
                serviceLine.put("unit", "lần");
                serviceLine.put("unitPrice", total);
                serviceLine.put("subtotal", total);
                lines.add(serviceLine);

                if (booking.getAppliedDecorators() != null) {
                        for (String decorator : booking.getAppliedDecorators()) {
                                Map<String, Object> line = new LinkedHashMap<>();
                                line.put("itemType",
                                                decorator != null && decorator.toLowerCase().contains("vật tư")
                                                                ? "MATERIAL"
                                                                : "SURCHARGE");
                                line.put("name", decorator != null ? decorator : "Decorator");
                                line.put("detail", "Seed data");
                                line.put("quantity", 1);
                                line.put("unit", "");
                                line.put("unitPrice", BigDecimal.ZERO);
                                line.put("subtotal", BigDecimal.ZERO);
                                lines.add(line);
                        }
                }

                Invoice invoice = Invoice.builder()
                                .invoiceNumber("HD-SEED-" + booking.getId().toString().replace("-", "").substring(0, 8)
                                                .toUpperCase())
                                .booking(booking)
                                .status(invoiceStatus)
                                .build();

                invoice.setCustomerName(booking.getCustomerName());
                invoice.setCustomerEmail(booking.getCustomerEmail());
                invoice.setCustomerPhone(booking.getCustomerPhone());
                invoice.setResourceName(booking.getResourceName());
                invoice.setPricingStrategy(booking.getPricingStrategy());
                invoice.setStartTime(booking.getStartTime());
                invoice.setEndTime(booking.getEndTime());
                invoice.setBaseBookingFee(total);
                invoice.setMaterialFee(booking.getMaterialFee());
                invoice.setExtraFee(BigDecimal.ZERO);
                invoice.setSubtotal(total);
                invoice.setTotalAmount(total);
                invoice.setDepositAmount(deposit);
                invoice.setRemainingAmount(remaining);
                invoice.setLineItems(lines);
                invoice.setNotes((booking.getNotes() != null ? booking.getNotes() + "\n" : "")
                                + "[Seed] Hóa đơn đồng bộ từ booking mẫu");

                if ("PAID".equals(invoiceStatus)) {
                        invoice.setIssuedAt(booking.getEndTime() != null ? booking.getEndTime() : LocalDateTime.now());
                        invoice.setPaidAt(booking.getPaidAt() != null ? booking.getPaidAt() : LocalDateTime.now());
                } else if ("ISSUED".equals(invoiceStatus)) {
                        invoice.setIssuedAt(booking.getEndTime() != null ? booking.getEndTime() : LocalDateTime.now());
                } else if ("CANCELLED".equals(invoiceStatus) || "VOID".equals(invoiceStatus)) {
                        invoice.setCancelledAt(LocalDateTime.now());
                        invoice.setRefundAmount(
                                        deposit.compareTo(BigDecimal.ZERO) > 0 ? BigDecimal.ZERO : BigDecimal.ZERO);
                }

                invoiceRepository.save(invoice);
        }

        private static void backfillInvoicesForOwner(
                        User owner,
                        BookingRepository bookingRepository,
                        InvoiceRepository invoiceRepository) {
                List<Booking> ownerBookings = bookingRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId());
                for (Booking booking : ownerBookings) {
                        ensureSeedInvoice(invoiceRepository, booking);
                }
        }

        private static void seedVarietyBookingsIfNeeded(
                        User owner,
                        ResourceRepository resourceRepository,
                        BookingRepository bookingRepository,
                        InvoiceRepository invoiceRepository) {
                List<Booking> existing = bookingRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId());
                if (existing.size() >= 10) {
                        return;
                }

                Set<String> seedMarkers = new HashSet<>();
                for (Booking b : existing) {
                        if (b.getNotes() != null && b.getNotes().startsWith("[SEED_VARIETY:")) {
                                seedMarkers.add(b.getNotes().trim());
                        }
                }

                List<Resource> resources = resourceRepository.findByOwner_Id(owner.getId());
                if (resources.isEmpty()) {
                        return;
                }

                Resource r1 = resources.get(0);
                Resource r2 = resources.size() > 1 ? resources.get(1) : resources.get(0);
                Resource r3 = resources.size() > 2 ? resources.get(2) : resources.get(0);

                createVarietyBookingIfMissing(
                                "[SEED_VARIETY:UPCOMING_UNPAID]",
                                seedMarkers,
                                bookingRepository,
                                invoiceRepository,
                                owner,
                                r1,
                                "Vũ Hồng G",
                                "customerG@example.com",
                                "0922222222",
                                LocalDateTime.now().plusDays(5).withHour(7).withMinute(30).withSecond(0).withNano(0),
                                LocalDateTime.now().plusDays(5).withHour(9).withMinute(0).withSecond(0).withNano(0),
                                "CONFIRMED",
                                "UNPAID",
                                "FULL",
                                new BigDecimal("780000"),
                                BigDecimal.ZERO,
                                new BigDecimal("780000"),
                                "NONE");

                createVarietyBookingIfMissing(
                                "[SEED_VARIETY:PARTIAL_DEPOSIT]",
                                seedMarkers,
                                bookingRepository,
                                invoiceRepository,
                                owner,
                                r2,
                                "Bùi Trúc H",
                                "customerH@example.com",
                                "0911111111",
                                LocalDateTime.now().plusDays(6).withHour(15).withMinute(0).withSecond(0).withNano(0),
                                LocalDateTime.now().plusDays(6).withHour(18).withMinute(0).withSecond(0).withNano(0),
                                "CONFIRMED",
                                "PARTIALLY_PAID",
                                "DEPOSIT",
                                new BigDecimal("1650000"),
                                new BigDecimal("500000"),
                                new BigDecimal("1150000"),
                                "VNPAY");

                createVarietyBookingIfMissing(
                                "[SEED_VARIETY:COMPLETED_UNPAID]",
                                seedMarkers,
                                bookingRepository,
                                invoiceRepository,
                                owner,
                                r3,
                                "Hoàng Mạnh K",
                                "customerK@example.com",
                                "0909999999",
                                LocalDateTime.now().minusDays(4).withHour(19).withMinute(0).withSecond(0).withNano(0),
                                LocalDateTime.now().minusDays(4).withHour(21).withMinute(0).withSecond(0).withNano(0),
                                "COMPLETED",
                                "UNPAID",
                                "FULL",
                                new BigDecimal("990000"),
                                BigDecimal.ZERO,
                                new BigDecimal("990000"),
                                "NONE");

                createVarietyBookingIfMissing(
                                "[SEED_VARIETY:LONG_HOURLY_30H]",
                                seedMarkers,
                                bookingRepository,
                                invoiceRepository,
                                owner,
                                r1,
                                "Trương Long L",
                                "customerL@example.com",
                                "0901239876",
                                LocalDateTime.now().plusDays(8).withHour(8).withMinute(0).withSecond(0).withNano(0),
                                LocalDateTime.now().plusDays(9).withHour(14).withMinute(0).withSecond(0).withNano(0),
                                "CONFIRMED",
                                "UNPAID",
                                "FULL",
                                new BigDecimal("3900000"),
                                BigDecimal.ZERO,
                                new BigDecimal("3900000"),
                                "NONE");
        }

        private static void seedComboCatalog(
                        User owner,
                        ComboRepository comboRepository,
                        ResourceRepository resourceRepository) {
                List<Combo> existing = comboRepository.findByOwner_IdOrderByCreatedAtDesc(owner.getId());
                Map<String, Combo> byName = new HashMap<>();
                for (Combo combo : existing) {
                        byName.put(combo.getName(), combo);
                }

                List<Resource> resources = resourceRepository.findByOwner_Id(owner.getId());
                Resource football = resources.stream().filter(r -> "FOOTBALL_FIELD".equalsIgnoreCase(r.getType()))
                                .findFirst().orElse(null);
                Resource meeting = resources.stream().filter(r -> "MEETING_ROOM".equalsIgnoreCase(r.getType()))
                                .findFirst().orElse(null);
                Resource spa = resources.stream().filter(r -> "SPA_ROOM".equalsIgnoreCase(r.getType())).findFirst()
                                .orElse(null);
                Resource cinema = resources.stream().filter(r -> "CINEMA_SCREEN".equalsIgnoreCase(r.getType()))
                                .findFirst().orElse(null);

                upsertCombo(
                                owner,
                                comboRepository,
                                byName,
                                "Gói Ưu đãi Đầu tuần",
                                "Giảm giá tổng quát cho booking cơ bản",
                                15,
                                new BigDecimal("300000"),
                                new BigDecimal("200000"),
                                List.of("FOOTBALL_FIELD", "MEETING_ROOM", "SPA_ROOM"),
                                List.of(
                                                resourceItem(football),
                                                resourceItem(meeting),
                                                Map.of("itemType", "SERVICE", "name", "Free đồ uống", "price", 0)));

                upsertCombo(
                                owner,
                                comboRepository,
                                byName,
                                "Gói Theo Ngày cho Booking dài",
                                "Tự đề xuất khi đặt theo giờ nhưng thời lượng từ 24 giờ trở lên",
                                35,
                                new BigDecimal("1000000"),
                                new BigDecimal("1500000"),
                                List.of("FOOTBALL_FIELD", "MEETING_ROOM", "SPA_ROOM", "HOTEL_SUITE"),
                                List.of(
                                                Map.of("itemType", "RULE", "name", "Áp dụng cho booking >= 24h",
                                                                "minDurationMinutes", 1440,
                                                                "maxDurationMinutes", 10080),
                                                resourceItem(football),
                                                resourceItem(spa)));

                upsertCombo(
                                owner,
                                comboRepository,
                                byName,
                                "Combo Khung giờ ngắn 2-6h",
                                "Giảm cho booking ngắn giờ, giới hạn số lượng nhỏ",
                                12,
                                new BigDecimal("250000"),
                                new BigDecimal("250000"),
                                List.of("FOOTBALL_FIELD", "MEETING_ROOM", "SPORT_COURT"),
                                List.of(
                                                Map.of("itemType", "RULE", "name", "Duration 120-360 phút",
                                                                "minDurationMinutes", 120,
                                                                "maxDurationMinutes", 360, "maxQuantity", 6),
                                                resourceItem(meeting)));

                upsertCombo(
                                owner,
                                comboRepository,
                                byName,
                                "Combo Đoàn đông (số lượng)",
                                "Áp dụng theo số lượng vé/khách lớn",
                                18,
                                new BigDecimal("600000"),
                                new BigDecimal("900000"),
                                List.of("CINEMA_SCREEN", "EVENT_STAGE", "CLASSROOM"),
                                List.of(
                                                Map.of("itemType", "RULE", "name", "Số lượng 4-30", "minQuantity", 4,
                                                                "maxQuantity", 30),
                                                resourceItem(cinema)));

                upsertCombo(
                                owner,
                                comboRepository,
                                byName,
                                "Combo Mùa cao điểm 2026",
                                "Áp dụng theo thời gian hiệu lực cụ thể",
                                10,
                                new BigDecimal("500000"),
                                new BigDecimal("300000"),
                                List.of("FOOTBALL_FIELD", "MEETING_ROOM", "SPA_ROOM", "CINEMA_SCREEN"),
                                List.of(
                                                Map.of("itemType", "RULE", "name", "Hiệu lực mùa cao điểm", "validFrom",
                                                                "2026-01-01",
                                                                "validTo", "2026-12-31"),
                                                Map.of("itemType", "SERVICE", "name", "Ưu tiên check-in", "price", 0)));
        }

        private static Map<String, Object> resourceItem(Resource resource) {
                if (resource == null) {
                        return Map.of("itemType", "SERVICE", "name", "Resource seed placeholder", "price", 0);
                }
                return Map.of(
                                "itemType", "RESOURCE",
                                "itemId", resource.getId().toString(),
                                "name", resource.getName(),
                                "price", resource.getBasePrice());
        }

        private static void upsertCombo(
                        User owner,
                        ComboRepository comboRepository,
                        Map<String, Combo> byName,
                        String name,
                        String description,
                        int discountPercent,
                        BigDecimal minBookingAmount,
                        BigDecimal maxDiscountAmount,
                        List<String> applicableTypes,
                        List<Map<String, Object>> items) {
                Combo combo = byName.get(name);
                if (combo == null) {
                        combo = new Combo(name, description);
                        combo.setOwner(owner);
                }
                combo.setDescription(description);
                combo.setStatus("ACTIVE");
                combo.setDiscountPercent(discountPercent);
                combo.setMinBookingAmount(minBookingAmount);
                combo.setMaxDiscountAmount(maxDiscountAmount);
                combo.setApplicableResourceTypes(
                                applicableTypes != null ? new ArrayList<>(applicableTypes) : new ArrayList<>());
                combo.setItems(items != null ? new ArrayList<>(items) : new ArrayList<>());
                Combo saved = comboRepository.save(combo);
                byName.put(name, saved);
        }

        private static void createVarietyBookingIfMissing(
                        String marker,
                        Set<String> seedMarkers,
                        BookingRepository bookingRepository,
                        InvoiceRepository invoiceRepository,
                        User owner,
                        Resource resource,
                        String customerName,
                        String customerEmail,
                        String customerPhone,
                        LocalDateTime start,
                        LocalDateTime end,
                        String status,
                        String paymentStatus,
                        String paymentMode,
                        BigDecimal totalPrice,
                        BigDecimal paidAmount,
                        BigDecimal remainingAmount,
                        String paymentMethod) {
                if (seedMarkers.contains(marker)) {
                        return;
                }

                Booking booking = new Booking();
                booking.setResource(resource);
                booking.setStartTime(start);
                booking.setEndTime(end);
                booking.setCustomerName(customerName);
                booking.setCustomerEmail(customerEmail);
                booking.setCustomerPhone(customerPhone);
                booking.setPricingStrategy(
                                resource.getPricingStrategy() != null ? resource.getPricingStrategy() : "HOURLY");
                booking.setStatus(status);
                booking.setTotalPrice(totalPrice);
                booking.setPaymentMethod(paymentMethod);
                booking.setPaymentStatus(paymentStatus);
                booking.setPaymentMode(paymentMode);
                booking.setPaymentAmount(totalPrice);
                booking.setPaidAmount(paidAmount);
                booking.setDepositAmount(paidAmount);
                booking.setRemainingAmount(remainingAmount);
                booking.setOwner(owner);
                booking.setAppliedDecorators(List.of("ServiceFee: +50000đ"));
                booking.setNotes(marker);

                Booking saved = bookingRepository.save(booking);
                ensureSeedInvoice(invoiceRepository, saved);
        }

        private static void seedMultiDomainCatalog(User owner,
                        ResourceTypeRepository resourceTypeRepository,
                        ResourceRepository resourceRepository,
                        MaterialRepository materialRepository,
                        MaterialCategoryRepository materialCategoryRepository) {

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
                                                Map.of("key", "specialty", "label", "Chuyen khoa", "inputType",
                                                                "SELECT",
                                                                "required", true, "options",
                                                                List.of("Noi", "Ngoai", "Nhi", "Da lieu",
                                                                                "Tai mui hong", "Rang ham mat")),
                                                Map.of("key", "doctorName", "label", "Bac si phu trach", "inputType",
                                                                "TEXT", "required", true),
                                                Map.of("key", "consultationDurationMinutes", "label",
                                                                "Thoi luong kham (phut)", "inputType",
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
                                                Map.of("key", "equipment", "label", "Thiet bi", "inputType",
                                                                "MULTI_SELECT",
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
                                                Map.of("key", "technician", "label", "Ky thuat vien", "inputType",
                                                                "TEXT",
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
                                                Map.of("key", "lineCode", "label", "Ma day chuyen", "inputType", "TEXT",
                                                                "required", true),
                                                Map.of("key", "shift", "label", "Ca lam", "inputType", "SELECT",
                                                                "required", true, "options",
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
                                                Map.of("key", "dockCode", "label", "Ma cua kho", "inputType", "TEXT",
                                                                "required", true),
                                                Map.of("key", "maxTruckWeight", "label", "Tai trong toi da",
                                                                "inputType", "NUMBER", "required", false)),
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
                                                Map.of("key", "caseType", "label", "Loai vu viec", "inputType",
                                                                "SELECT", "required", true, "options",
                                                                List.of("Dan su", "Doanh nghiep", "Lao dong",
                                                                                "So huu tri tue")),
                                                Map.of("key", "consultant", "label", "Chuyen vien phu trach",
                                                                "inputType", "TEXT", "required", true)),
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
                                                Map.of("key", "projectName", "label", "Ten du an", "inputType", "TEXT",
                                                                "required", true),
                                                Map.of("key", "propertyType", "label", "Loai bat dong san", "inputType",
                                                                "SELECT", "required", true, "options",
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
                                                Map.of("key", "facilityType", "label", "Loai co so", "inputType",
                                                                "SELECT", "required", true, "options",
                                                                List.of("Nha kinh", "Kho lanh", "Khu uom")),
                                                Map.of("key", "temperatureControl", "label", "Co dieu khien nhiet",
                                                                "inputType", "BOOLEAN", "required", false)),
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
                                                Map.of("key", "eventType", "label", "Loai su kien", "inputType",
                                                                "SELECT", "required", true, "options",
                                                                List.of("Hoi nghi", "Liveshow", "Le cuoi", "Workshop")),
                                                Map.of("key", "crewLead", "label", "To truong dieu phoi", "inputType",
                                                                "TEXT", "required", false)),
                                "San khau B",
                                new BigDecimal("980000"));

                backfillResourceMedia(owner, resourceRepository);
                seedMaterialSamplesForCatalog(owner, resourceTypeRepository, resourceRepository, materialRepository,
                                materialCategoryRepository);

                System.out.println("Da cap nhat catalog da linh vuc ERP (core + module) thanh cong");
        }

        private static void backfillResourceMedia(User owner, ResourceRepository resourceRepository) {
                List<Resource> resources = resourceRepository.findByOwner_Id(owner.getId());
                for (Resource resource : resources) {
                        boolean changed = false;
                        if (resource.getImageUrl() == null || resource.getImageUrl().isBlank()) {
                                resource.setImageUrl("https://picsum.photos/seed/" + resource.getType().toLowerCase()
                                                + "-main/1200/800");
                                changed = true;
                        }

                        Map<String, Object> attrs = resource.getDynamicAttributes() != null
                                        ? new HashMap<>(resource.getDynamicAttributes())
                                        : new HashMap<>();
                        Object galleryObj = attrs.get("imageGallery");
                        if (!(galleryObj instanceof List<?> gallery) || gallery.isEmpty()) {
                                attrs.put("imageGallery", List.of(
                                                "https://picsum.photos/seed/" + resource.getType().toLowerCase()
                                                                + "-1/1200/800",
                                                "https://picsum.photos/seed/" + resource.getType().toLowerCase()
                                                                + "-2/1200/800",
                                                "https://picsum.photos/seed/" + resource.getType().toLowerCase()
                                                                + "-3/1200/800"));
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
                        MaterialRepository materialRepository,
                        MaterialCategoryRepository materialCategoryRepository) {
                List<Resource> resources = resourceRepository.findByOwner_Id(owner.getId());
                Map<String, Resource> firstResourceByType = new HashMap<>();
                for (Resource resource : resources) {
                        firstResourceByType.putIfAbsent(resource.getType(), resource);
                }

                Map<String, MaterialCategory> defaultCategories = ensureDefaultMaterialCategories(owner,
                                materialCategoryRepository);

                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType,
                                "CINEMA_SCREEN",
                                "Bắp rang bơ", "hộp", 2, "CONFIRM_REQUIRED", new BigDecimal("35000"),
                                "https://picsum.photos/seed/material-popcorn/800/600",
                                defaultCategories.get("Đồ uống"));
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType,
                                "CLINIC_ROOM",
                                "Khẩu trang y tế", "cái", 2, "AUTO_DEDUCT", new BigDecimal("3000"),
                                "https://picsum.photos/seed/material-mask/800/600",
                                defaultCategories.get("Vật tư y tế"));
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType,
                                "HOTEL_SUITE",
                                "Bộ amenities", "bộ", 1, "AUTO_DEDUCT", new BigDecimal("45000"),
                                "https://picsum.photos/seed/material-amenities/800/600",
                                defaultCategories.get("Vật tư phòng"));
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType,
                                "SPORT_COURT",
                                "Lưới thi đấu", "bộ", 1, "CONFIRM_REQUIRED", new BigDecimal("180000"),
                                "https://picsum.photos/seed/material-sport-net/800/600",
                                defaultCategories.get("Dụng cụ thể thao"));
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType,
                                "EVENT_STAGE",
                                "Micro không dây", "bộ", 1, "CONFIRM_REQUIRED", new BigDecimal("320000"),
                                "https://picsum.photos/seed/material-wireless-mic/800/600",
                                defaultCategories.get("Thiết bị hỗ trợ"));

                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType,
                                "MEETING_SUITE",
                                "Bút laser trình chiếu", "cái", 1, "CONFIRM_REQUIRED", new BigDecimal("210000"),
                                "https://picsum.photos/seed/material-laser-pointer/800/600",
                                defaultCategories.get("Vật tư xác nhận"));
                ensureMaterialForType(owner, resourceTypeRepository, materialRepository, firstResourceByType,
                                "HOTEL_SUITE",
                                "Áo choàng tắm cao cấp", "cái", 1, "CONFIRM_REQUIRED", new BigDecimal("125000"),
                                "https://picsum.photos/seed/material-bathrobe/800/600",
                                defaultCategories.get("Vật tư xác nhận"));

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
                        String imageUrl,
                        MaterialCategory category) {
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
                material.setMaterialCategory(category);
                material.setOwner(owner);
                materialRepository.save(material);
        }

        private static Map<String, MaterialCategory> ensureDefaultMaterialCategories(
                        User owner,
                        MaterialCategoryRepository materialCategoryRepository) {
                Map<String, MaterialCategory> categoriesByName = new HashMap<>();
                List<MaterialCategory> existing = materialCategoryRepository
                                .findByOwner_IdOrderBySortOrderAscNameAsc(owner.getId());
                for (MaterialCategory category : existing) {
                        categoriesByName.put(category.getName(), category);
                }

                upsertMaterialCategory(owner, materialCategoryRepository, categoriesByName,
                                "Đồ uống", "Nước uống, snack, thực phẩm nhẹ", "#1677ff", "🥤", 1);
                upsertMaterialCategory(owner, materialCategoryRepository, categoriesByName,
                                "Dụng cụ thể thao", "Bóng, lưới, phụ kiện luyện tập", "#52c41a", "⚽", 2);
                upsertMaterialCategory(owner, materialCategoryRepository, categoriesByName,
                                "Vật tư phòng", "Khăn, amenities, đồ dùng tiêu hao", "#722ed1", "🧴", 3);
                upsertMaterialCategory(owner, materialCategoryRepository, categoriesByName,
                                "Thiết bị hỗ trợ", "Micro, cáp, phụ kiện kỹ thuật", "#fa8c16", "🎤", 4);
                upsertMaterialCategory(owner, materialCategoryRepository, categoriesByName,
                                "Vật tư y tế", "Khẩu trang, găng tay, vật tư phòng khám", "#13c2c2", "🩺", 5);
                upsertMaterialCategory(owner, materialCategoryRepository, categoriesByName,
                                "Vật tư xác nhận", "Vật tư cần xác nhận sử dụng trước khi trừ", "#f5222d", "✅", 6);

                return categoriesByName;
        }

        private static void upsertMaterialCategory(
                        User owner,
                        MaterialCategoryRepository materialCategoryRepository,
                        Map<String, MaterialCategory> categoriesByName,
                        String name,
                        String description,
                        String color,
                        String icon,
                        int sortOrder) {
                MaterialCategory category = categoriesByName.get(name);
                if (category == null) {
                        category = new MaterialCategory();
                        category.setOwner(owner);
                }

                category.setName(name);
                category.setDescription(description);
                category.setColor(color);
                category.setIcon(icon);
                category.setSortOrder(sortOrder);

                MaterialCategory saved = materialCategoryRepository.save(category);
                categoriesByName.put(name, saved);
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
                String strategy = "HOURLY";
                if ("HOTEL_MODULE".equals(moduleCode)
                                || "EVENT_MODULE".equals(moduleCode)
                                || "TRANSPORT_MODULE".equals(moduleCode)) {
                        strategy = "DAILY";
                }
                type.setDefaultPricingStrategy(strategy);
                type.setStatus("ACTIVE");
                type.setAttributeSchema(attributeSchema);
                ResourceType savedType = resourceTypeRepository.save(type);

                boolean hasSample = !resourceRepository.findByTypeAndOwner_Id(code, owner.getId()).isEmpty();
                if (!hasSample) {
                        Resource sample = new Resource(sampleResourceName, code, samplePrice);
                        sample.setOwner(owner);
                        sample.setStatus("AVAILABLE");
                        sample.setPricingStrategy(strategy);
                        sample.setDescription("Tai nguyen mau cho module " + savedType.getModuleCode());
                        sample.setImageUrl("https://picsum.photos/seed/" + code.toLowerCase() + "-main/1200/800");
                        sample.setDynamicAttributes(buildSampleDynamicAttributes(code, domainGroup, moduleCode));
                        resourceRepository.save(sample);
                }
        }

        private static Map<String, Object> buildSampleDynamicAttributes(String code, String domainGroup,
                        String moduleCode) {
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
                        default -> attributes.put("contentSummary",
                                        "Module " + moduleCode + " san sang cho custom workflow");
                }

                return attributes;
        }

        // =========================================================
        // SEED GLOBAL RESOURCE TYPE TEMPLATES
        // =========================================================
        private void seedGlobalTemplates(com.booking.repository.ResourceTypeTemplateRepository repo) {
                System.out.println("Bat dau kiem tra va seed global resource type templates...");

                // ===== THE THAO =====
                ensureGlobalTemplate(repo, "San bong da (5 nguoi)", "SPORTS_MODULE", "SPORTS",
                                "TrophyOutlined", "#389e0d", "HOURLY",
                                "San bong da mini 5 vs 5, mat co nhan tao, co den",
                                List.of(
                                                Map.of("key", "surfaceType", "label", "Loai mat san", "inputType",
                                                                "select", "required", true,
                                                                "options",
                                                                List.of("Co nhan tao", "Co tu nhien", "Xi mang",
                                                                                "Dat nen")),
                                                Map.of("key", "area", "label", "Dien tich (m2)", "inputType", "number",
                                                                "required", false),
                                                Map.of("key", "hasLighting", "label", "Co den chieu sang", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "capacity", "label", "Suc chua toi da (nguoi)",
                                                                "inputType", "number", "required", false)));
                ensureGlobalTemplate(repo, "San bong da (7 nguoi)", "SPORTS_MODULE", "SPORTS",
                                "TrophyOutlined", "#237804", "HOURLY", "San bong da 7 vs 7, kich thuoc trung binh",
                                List.of(
                                                Map.of("key", "surfaceType", "label", "Loai mat san", "inputType",
                                                                "select", "required", true,
                                                                "options",
                                                                List.of("Co nhan tao", "Co tu nhien", "Xi mang")),
                                                Map.of("key", "area", "label", "Dien tich (m2)", "inputType", "number",
                                                                "required", false),
                                                Map.of("key", "hasLighting", "label", "Co den chieu sang", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "hasLocker", "label", "Co tu do", "inputType", "boolean",
                                                                "required", false)));
                ensureGlobalTemplate(repo, "San tennis", "SPORTS_MODULE", "SPORTS",
                                "TrophyOutlined", "#52c41a", "HOURLY", "San tennis tieu chuan, nen cung hoac dat nen",
                                List.of(
                                                Map.of("key", "courtType", "label", "Loai nen san", "inputType",
                                                                "select", "required", true,
                                                                "options",
                                                                List.of("Nen cung (Hard)", "Dat nen (Clay)",
                                                                                "Co (Grass)", "Tham (Carpet)")),
                                                Map.of("key", "hasLighting", "label", "Co den chieu sang", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "isIndoor", "label", "San trong nha", "inputType",
                                                                "boolean", "required", false)));
                ensureGlobalTemplate(repo, "San cau long / Pickleball", "SPORTS_MODULE", "SPORTS",
                                "TrophyOutlined", "#73d13d", "HOURLY",
                                "San cau long tieu chuan BWWF, nen go hoac epoxy",
                                List.of(
                                                Map.of("key", "floorType", "label", "Loai san", "inputType", "select",
                                                                "required", true,
                                                                "options", List.of("Go", "Epoxy", "Be tong", "Cao su")),
                                                Map.of("key", "hasLighting", "label", "Co den chieu sang", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "isAirCon", "label", "Co dieu hoa", "inputType",
                                                                "boolean", "required", false)));
                ensureGlobalTemplate(repo, "Ho boi", "SPORTS_MODULE", "SPORTS",
                                "TrophyOutlined", "#096dd9", "HOURLY",
                                "Ho boi co dinh hoac ngoai troi, tinh theo gio vao cua",
                                List.of(
                                                Map.of("key", "poolType", "label", "Loai ho", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Ho trong nha", "Ho ngoai troi", "Ho vo cuc",
                                                                                "Ho tre em")),
                                                Map.of("key", "laneCount", "label", "So lane boi", "inputType",
                                                                "number", "required", false),
                                                Map.of("key", "depthMeter", "label", "Do sau (m)", "inputType",
                                                                "number", "required", false)));

                // ===== LUU TRU =====
                ensureGlobalTemplate(repo, "Phong khach san tieu chuan", "HOTEL_MODULE", "HOSPITALITY",
                                "HomeOutlined", "#fa8c16", "DAILY", "Phong Standard, tinh gia theo dem",
                                List.of(
                                                Map.of("key", "roomClass", "label", "Hang phong", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Tieu chuan", "Cao cap", "Hang sang")),
                                                Map.of("key", "bedType", "label", "Loai giuong", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Single", "Double", "King", "Twin", "Queen")),
                                                Map.of("key", "maxGuest", "label", "So khach toi da", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "hasBalcony", "label", "Co ban cong", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "view", "label", "Huong nhin", "inputType", "select",
                                                                "required", false,
                                                                "options", List.of("Thanh pho", "Bien", "Nui", "Ho boi",
                                                                                "Vuon"))));
                ensureGlobalTemplate(repo, "Phong VIP / Suite", "HOTEL_MODULE", "HOSPITALITY",
                                "HomeOutlined", "#d46b08", "DAILY", "Phong Suite cao cap, dich vu rieng biet",
                                List.of(
                                                Map.of("key", "suiteType", "label", "Loai suite", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Junior Suite", "Senior Suite",
                                                                                "Presidential Suite", "Penthouse")),
                                                Map.of("key", "areaSqm", "label", "Dien tich (m2)", "inputType",
                                                                "number", "required", false),
                                                Map.of("key", "hasJacuzzi", "label", "Co bon tam Jacuzzi", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "hasKitchen", "label", "Co bep rieng", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "maxGuest", "label", "So khach toi da", "inputType",
                                                                "number", "required", true)));
                ensureGlobalTemplate(repo, "Homestay / Nha nghi", "HOTEL_MODULE", "HOSPITALITY",
                                "HomeOutlined", "#ffc53d", "DAILY", "Homestay phong rieng, khong gian am cung",
                                List.of(
                                                Map.of("key", "roomStyle", "label", "Phong cach phong", "inputType",
                                                                "select", "required", false,
                                                                "options",
                                                                List.of("Co dien", "Hien dai", "Vintage", "Bohemian",
                                                                                "Minimalist")),
                                                Map.of("key", "maxGuest", "label", "So khach toi da", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "hasBreakfast", "label", "Co bua sang", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "hasPetFriendly", "label", "Cho mang thu cung",
                                                                "inputType", "boolean", "required", false)));

                // ===== Y TE =====
                ensureGlobalTemplate(repo, "Phong kham chuyen khoa", "CLINIC_MODULE", "HEALTHCARE",
                                "MedicineBoxOutlined", "#13c2c2", "HOURLY", "Phong kham theo lich bac si chuyen khoa",
                                List.of(
                                                Map.of("key", "specialty", "label", "Chuyen khoa", "inputType",
                                                                "select", "required", true,
                                                                "options",
                                                                List.of("Noi", "Ngoai", "Nhi", "Da lieu",
                                                                                "Tai mui hong", "Rang ham mat",
                                                                                "San phu khoa", "Mat", "Tim mach")),
                                                Map.of("key", "doctorName", "label", "Bac si phu trach", "inputType",
                                                                "text", "required", true),
                                                Map.of("key", "durationMinutes", "label", "Thoi luong kham (phut)",
                                                                "inputType", "number", "required", false)));
                ensureGlobalTemplate(repo, "Phong vat ly tri lieu", "CLINIC_MODULE", "HEALTHCARE",
                                "MedicineBoxOutlined", "#08979c", "HOURLY", "Phong vat ly tri lieu, phuc hoi chuc nang",
                                List.of(
                                                Map.of("key", "therapyType", "label", "Loai tri lieu", "inputType",
                                                                "select", "required", true,
                                                                "options",
                                                                List.of("Vat ly tri lieu", "Phuc hoi chuc nang",
                                                                                "Tri lieu ngon ngu", "Cham cuu")),
                                                Map.of("key", "therapistName", "label", "Ky thuat vien", "inputType",
                                                                "text", "required", true),
                                                Map.of("key", "durationMinutes", "label", "Thoi luong (phut)",
                                                                "inputType", "number", "required", true)));
                ensureGlobalTemplate(repo, "Phong xet nghiem / Chup chieu", "CLINIC_MODULE", "HEALTHCARE",
                                "MedicineBoxOutlined", "#36cfc9", "HOURLY",
                                "Phong xet nghiem mau, nuoc tieu, sieu am, X-quang",
                                List.of(
                                                Map.of("key", "serviceType", "label", "Loai dich vu", "inputType",
                                                                "select", "required", true,
                                                                "options",
                                                                List.of("Xet nghiem mau", "Nuoc tieu", "Sieu am",
                                                                                "X-quang", "CT Scan", "MRI")),
                                                Map.of("key", "technicianName", "label", "Ky thuat vien", "inputType",
                                                                "text", "required", false),
                                                Map.of("key", "resultTimeHours", "label", "Tra ket qua sau (gio)",
                                                                "inputType", "number", "required", false)));

                // ===== DICH VU CA NHAN =====
                ensureGlobalTemplate(repo, "Phong spa / Massage", "SPA_MODULE", "PERSONAL_SERVICE",
                                "SkinOutlined", "#eb2f96", "HOURLY", "Phong spa, massage thu gian, cham soc da",
                                List.of(
                                                Map.of("key", "serviceType", "label", "Loai dich vu", "inputType",
                                                                "select", "required", true,
                                                                "options",
                                                                List.of("Massage toan than", "Massage mat",
                                                                                "Cham soc da", "Xong hoi", "Dep mat na",
                                                                                "Tay te bao chet")),
                                                Map.of("key", "therapist", "label", "Ky thuat vien", "inputType",
                                                                "text", "required", false),
                                                Map.of("key", "durationMinutes", "label", "Thoi luong (phut)",
                                                                "inputType", "number", "required", true)));
                ensureGlobalTemplate(repo, "Ghe cat toc / Salon", "SPA_MODULE", "PERSONAL_SERVICE",
                                "SkinOutlined", "#c41d7f", "HOURLY", "Ghe cat toc nam nu, dich vu toc chuyen nghiep",
                                List.of(
                                                Map.of("key", "serviceType", "label", "Dich vu", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Cat toc", "Uon", "Nhuom", "Phuc hoi toc",
                                                                                "Goi dau", "Duong toc")),
                                                Map.of("key", "stylistName", "label", "Tho cat", "inputType", "text",
                                                                "required", false),
                                                Map.of("key", "gender", "label", "Danh cho", "inputType", "select",
                                                                "required", false,
                                                                "options", List.of("Nam", "Nu", "Tre em", "Tat ca"))));
                ensureGlobalTemplate(repo, "Giuong nail / Lam dep", "SPA_MODULE", "PERSONAL_SERVICE",
                                "SkinOutlined", "#9e1068", "HOURLY", "Nail, mi, long may, cham soc tay chan",
                                List.of(
                                                Map.of("key", "serviceType", "label", "Dich vu", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Nail tay", "Nail chan", "Lam mi",
                                                                                "Tao long may", "Dap gel", "Ve nail")),
                                                Map.of("key", "artistName", "label", "Tho nail/mi", "inputType", "text",
                                                                "required", false),
                                                Map.of("key", "durationMinutes", "label", "Thoi luong uoc tinh (phut)",
                                                                "inputType", "number", "required", false)));

                // ===== GIAO DUC =====
                ensureGlobalTemplate(repo, "Phong hoc / Lop dao tao", "EDU_MODULE", "EDUCATION",
                                "ReadOutlined", "#faad14", "HOURLY", "Phong hoc nhom hoac 1-1, co bang, may tinh",
                                List.of(
                                                Map.of("key", "capacity", "label", "Suc chua (hoc vien)", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "subject", "label", "Mon hoc / Khoa hoc", "inputType",
                                                                "text", "required", false),
                                                Map.of("key", "level", "label", "Cap do", "inputType", "select",
                                                                "required", false,
                                                                "options",
                                                                List.of("Co ban", "Trung cap", "Nang cao",
                                                                                "Luyen thi")),
                                                Map.of("key", "hasProjector", "label", "Co may chieu", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "hasRecording", "label", "Co quay/ghi am", "inputType",
                                                                "boolean", "required", false)));
                ensureGlobalTemplate(repo, "Phong hoc nhac / Studio am nhac", "EDU_MODULE", "EDUCATION",
                                "ReadOutlined", "#d48806", "HOURLY", "Phong luyen nhac ca nhan hoac nhom nho",
                                List.of(
                                                Map.of("key", "instrument", "label", "Nhac cu", "inputType", "select",
                                                                "required", false,
                                                                "options",
                                                                List.of("Piano", "Guitar", "Violin", "Trong",
                                                                                "Kho co tong hop", "Thanh nhac")),
                                                Map.of("key", "isSoundproof", "label", "Co cach am", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "hasRecordingEquip", "label", "Co thiet bi thu am",
                                                                "inputType", "boolean", "required", false),
                                                Map.of("key", "teacherName", "label", "Giao vien", "inputType", "text",
                                                                "required", false)));
                ensureGlobalTemplate(repo, "Phong may tinh / Lab", "EDU_MODULE", "EDUCATION",
                                "ReadOutlined", "#a87b00", "HOURLY", "Phong may tinh thuc hanh, lap trinh, do hoa",
                                List.of(
                                                Map.of("key", "capacity", "label", "So may (ban)", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "softwareList", "label", "Phan mem cai san", "inputType",
                                                                "text", "required", false),
                                                Map.of("key", "hasInternet", "label", "Co Internet", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "osType", "label", "He dieu hanh", "inputType", "select",
                                                                "required", false,
                                                                "options",
                                                                List.of("Windows", "macOS", "Linux", "Dual-boot"))));

                // ===== DOANH NGHIEP =====
                ensureGlobalTemplate(repo, "Phong hop / Meeting room", "ENTERPRISE_MODULE", "CORPORATE",
                                "TeamOutlined", "#597ef7", "HOURLY", "Phong hop van phong, co may chieu, bang trang",
                                List.of(
                                                Map.of("key", "capacity", "label", "Suc chua (nguoi)", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "equipment", "label", "Thiet bi", "inputType",
                                                                "multi_select", "required", false,
                                                                "options",
                                                                List.of("TV", "Projector", "Mic", "Conference Cam",
                                                                                "Whiteboard", "Flip Chart")),
                                                Map.of("key", "hasVideoConference", "label", "Ho tro video call",
                                                                "inputType", "boolean", "required", false),
                                                Map.of("key", "approvalRequired", "label", "Can phe duyet", "inputType",
                                                                "boolean", "required", false)));
                ensureGlobalTemplate(repo, "Ban lam viec / Hot desk", "ENTERPRISE_MODULE", "CORPORATE",
                                "TeamOutlined", "#2f54eb", "HOURLY", "Ban lam viec co dinh hoac hot desk coworking",
                                List.of(
                                                Map.of("key", "deskType", "label", "Loai ban", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Hot desk", "Dedicated desk", "Private office",
                                                                                "Booth rieng")),
                                                Map.of("key", "hasMonitor", "label", "Co man hinh rieng", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "hasLocker", "label", "Co tu khoa", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "floor", "label", "Lầu / Khu vuc", "inputType", "text",
                                                                "required", false)));
                ensureGlobalTemplate(repo, "Phong brainstorm / Sang tao", "ENTERPRISE_MODULE", "CORPORATE",
                                "TeamOutlined", "#1d39c4", "HOURLY", "Phong nho thoai mai, bang trang nhieu, ghe sofa",
                                List.of(
                                                Map.of("key", "capacity", "label", "Suc chua (nguoi)", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "hasWhiteboard", "label", "So bang trang", "inputType",
                                                                "number", "required", false),
                                                Map.of("key", "atmosphere", "label", "Khong gian", "inputType",
                                                                "select", "required", false,
                                                                "options", List.of("Nang dong", "Yen tinh", "Mo",
                                                                                "Co cam hung"))));

                // ===== SU KIEN =====
                ensureGlobalTemplate(repo, "Hoi truong / San khau su kien", "EVENT_MODULE", "EVENTS",
                                "StarOutlined", "#d4380d", "DAILY", "Hoi truong lon, am thanh anh sang chuyen nghiep",
                                List.of(
                                                Map.of("key", "eventType", "label", "Loai su kien", "inputType",
                                                                "select", "required", true,
                                                                "options",
                                                                List.of("Hoi nghi", "Liveshow", "Le cuoi", "Workshop",
                                                                                "Nhac song", "Hoi thao", "Trien lam")),
                                                Map.of("key", "capacity", "label", "Suc chua (nguoi)", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "hasSoundSystem", "label", "He thong am thanh",
                                                                "inputType", "boolean", "required", false),
                                                Map.of("key", "hasLighting", "label", "Den san khau", "inputType",
                                                                "boolean", "required", false)));
                ensureGlobalTemplate(repo, "Phong tiec / Banquet Hall", "EVENT_MODULE", "EVENTS",
                                "StarOutlined", "#a8071a", "DAILY", "Phong tiec cuoi, sinh nhat, tiec cong ty",
                                List.of(
                                                Map.of("key", "partyType", "label", "Loai tiec", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Tiec cuoi", "Sinh nhat", "Tiec cong ty",
                                                                                "Tiec thoi noi", "Ky niem")),
                                                Map.of("key", "capacity", "label", "Suc chua (khach)", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "hasDecoration", "label", "Bao gom trang tri",
                                                                "inputType", "boolean", "required", false),
                                                Map.of("key", "hasCatering", "label", "Co dich vu an uong", "inputType",
                                                                "boolean", "required", false)));
                ensureGlobalTemplate(repo, "Phong trien lam / Exhibition", "EVENT_MODULE", "EVENTS",
                                "StarOutlined", "#cf1322", "DAILY", "Phong trung bay san pham, trien lam nghe thuat",
                                List.of(
                                                Map.of("key", "areaSqm", "label", "Dien tich (m2)", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "hasVitrine", "label", "Co tu trung bay", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "hasProjection", "label", "Co man chieu", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "exhibitType", "label", "Loai trung bay", "inputType",
                                                                "select", "required", false,
                                                                "options", List.of("San pham thuong mai", "Nghe thuat",
                                                                                "Bao tang", "Cong nghe"))));

                // ===== DU LICH & VAN CHUYEN =====
                ensureGlobalTemplate(repo, "Xe du lich / Dua don", "TRANSPORT_MODULE", "TRAVEL_TRANSPORT",
                                "CarOutlined", "#fa8c16", "DAILY", "Xe cho khach, dua don san bay, theo ngay",
                                List.of(
                                                Map.of("key", "vehicleType", "label", "Loai xe", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("4 cho", "7 cho", "16 cho", "29 cho",
                                                                                "45 cho")),
                                                Map.of("key", "route", "label", "Tuyen duong / Diem den", "inputType",
                                                                "text", "required", true),
                                                Map.of("key", "driverName", "label", "Tai xe", "inputType", "text",
                                                                "required", false),
                                                Map.of("key", "hasAC", "label", "Co dieu hoa", "inputType", "boolean",
                                                                "required", false)));
                ensureGlobalTemplate(repo, "Xe may / Xe dap cho thue", "TRANSPORT_MODULE", "TRAVEL_TRANSPORT",
                                "CarOutlined", "#d46b08", "DAILY", "Cho thue xe may, xe dap du lich theo ngay",
                                List.of(
                                                Map.of("key", "vehicleType", "label", "Loai xe", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Xe may so", "Xe may tay ga", "Xe dap the thao",
                                                                                "Xe dap dien")),
                                                Map.of("key", "brand", "label", "Hang xe", "inputType", "text",
                                                                "required", false),
                                                Map.of("key", "requiresDeposit", "label", "Yeu cau dat coc",
                                                                "inputType", "boolean", "required", false),
                                                Map.of("key", "requiresLicense", "label", "Can bang lai xe",
                                                                "inputType", "boolean", "required", false)));

                // ===== GIAI TRI =====
                ensureGlobalTemplate(repo, "Phong karaoke", null, "ENTERTAINMENT",
                                "CustomerServiceOutlined", "#1677ff", "HOURLY",
                                "Phong karaoke gia dinh, phong VIP, phong cho nhom",
                                List.of(
                                                Map.of("key", "roomType", "label", "Loai phong", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Phong nho (2-4 nguoi)",
                                                                                "Phong vua (5-8 nguoi)",
                                                                                "Phong lon (9-15 nguoi)", "Phong VIP")),
                                                Map.of("key", "systemBrand", "label", "He thong karaoke", "inputType",
                                                                "text", "required", false),
                                                Map.of("key", "hasFoodService", "label", "Co dich vu do an",
                                                                "inputType", "boolean", "required", false)));
                ensureGlobalTemplate(repo, "Phong game / Internet", null, "ENTERTAINMENT",
                                "CustomerServiceOutlined", "#0958d9", "HOURLY",
                                "May choi game, may tinh co hinh suat cao",
                                List.of(
                                                Map.of("key", "pcType", "label", "Cau hinh may", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("May thuong", "May gaming cao cap",
                                                                                "PlayStation", "Xbox", "VR Room")),
                                                Map.of("key", "hasHeadset", "label", "Co tai nghe", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "internetSpeed", "label", "Toc do mang (Mbps)",
                                                                "inputType", "number", "required", false)));
                ensureGlobalTemplate(repo, "Ban billiard / Bi-a", null, "ENTERTAINMENT",
                                "CustomerServiceOutlined", "#003eb3", "HOURLY", "Ban bi-a tiêu chuan 9-foot hoac pool",
                                List.of(
                                                Map.of("key", "tableType", "label", "Loai ban", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Pool (9 foot)", "Snooker (12 foot)", "Carom",
                                                                                "Mini pool")),
                                                Map.of("key", "condition", "label", "Tinh trang ban", "inputType",
                                                                "select", "required", false,
                                                                "options", List.of("Moi", "Tot", "Trung binh")),
                                                Map.of("key", "includeCue", "label", "Co gay bi kem", "inputType",
                                                                "boolean", "required", false)));

                // ===== AN UONG =====
                ensureGlobalTemplate(repo, "Ban an / Phong an nha hang", null, "FOOD_BEVERAGE",
                                "CoffeeOutlined", "#c41d7f", "HOURLY", "Ban an nha hang, tinh phi giu cho theo gio",
                                List.of(
                                                Map.of("key", "tableType", "label", "Loai ban", "inputType", "select",
                                                                "required", true,
                                                                "options",
                                                                List.of("Ban doi", "Ban nhom 4", "Ban nhom 6",
                                                                                "Ban tron", "Ban ngoai troi")),
                                                Map.of("key", "area", "label", "Khu vuc", "inputType", "select",
                                                                "required", false,
                                                                "options",
                                                                List.of("Trong nha", "Ngoai troi", "Co dieu hoa",
                                                                                "Tang 2", "Phong VIP")),
                                                Map.of("key", "capacity", "label", "Suc chua (nguoi)", "inputType",
                                                                "number", "required", true)));
                ensureGlobalTemplate(repo, "Phong VIP nha hang / Tiec rieng", null, "FOOD_BEVERAGE",
                                "CoffeeOutlined", "#9e165f", "HOURLY", "Phong an rieng biet, tiec gia dinh, hop mat",
                                List.of(
                                                Map.of("key", "capacity", "label", "Suc chua (nguoi)", "inputType",
                                                                "number", "required", true),
                                                Map.of("key", "hasAV", "label", "Co man chieu / TV", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "hasKaraoke", "label", "Co karaoke", "inputType",
                                                                "boolean", "required", false),
                                                Map.of("key", "minimumOrder", "label", "Order toi thieu (VND)",
                                                                "inputType", "number", "required", false)));

                System.out.println(
                                "Hoan tat seed - Hien co " + repo.findByIsGlobalTrue().size() + " global templates.");
        }

        private void ensureGlobalTemplate(
                        com.booking.repository.ResourceTypeTemplateRepository repo,
                        String name, String moduleCode, String domainGroup,
                        String icon, String color, String pricingStrategy,
                        String description, List<Map<String, Object>> schema) {
                if (!repo.existsByNameAndIsGlobalTrue(name)) {
                        com.booking.entity.ResourceTypeTemplate t = new com.booking.entity.ResourceTypeTemplate(name,
                                        moduleCode, domainGroup);
                        t.setIcon(icon);
                        t.setColor(color);
                        t.setDefaultPricingStrategy(pricingStrategy);
                        t.setDescription(description);
                        t.setAttributeSchema(schema);
                        repo.save(t);
                        System.out.println("  + Template: " + name);
                }
        }
}
