package com.booking.service;

import com.booking.dto.BookingRequest;
import com.booking.dto.AvailabilityCheckRequest;
import com.booking.entity.Booking;
import com.booking.entity.Role;
import com.booking.entity.Resource;
import com.booking.entity.ResourceType;
import com.booking.entity.SystemLog;
import com.booking.entity.User;
import com.booking.event.BookingCancelledEvent;
import com.booking.event.BookingCompletedEvent;
import com.booking.event.BookingSuccessEvent;
import com.booking.event.observer.BookingObserver;
import com.booking.repository.BookingRepository;
import com.booking.repository.ResourceTypeRepository;
import com.booking.repository.SystemLogRepository;
import com.booking.service.factory.BookingFactory;
import com.booking.service.factory.BookingFactoryProvider;
import com.booking.service.availability.AvailabilityCheckResult;
import com.booking.service.availability.AvailabilityStrategy;
import com.booking.service.availability.AvailabilityStrategyProvider;
import com.booking.service.pricing.PricingService;
import com.booking.service.pricing.decorator.PriceDecorator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Service xử lý business logic cho Booking
 * 
 * Kết hợp:
 * - Strategy Pattern (tính giá)
 * - Decorator Pattern (phụ phí)
 * - Observer Pattern (thông báo sau khi booking)
 * - Factory Method Pattern (khởi tạo booking theo loại)
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@Service
@Transactional
public class BookingService {

    private static final Logger logger = LoggerFactory.getLogger(BookingService.class);

    private final BookingRepository bookingRepository;
    private final ResourceService resourceService;
    private final PricingService pricingService;
    private final ComboService comboService;
    private final AvailabilityStrategyProvider availabilityStrategyProvider;
    private final BookingFactoryProvider bookingFactoryProvider;
    private final List<BookingObserver> observers;
    private final OwnerScopeService ownerScopeService;
    private final ResourceTypeRepository resourceTypeRepository;
    private final BookingModulePolicyService bookingModulePolicyService;
    private final MaterialService materialService;
    private final SystemLogRepository systemLogRepository;
    private final InvoiceService invoiceService;
    private final CurrentUserService currentUserService;

    @Autowired
    public BookingService(
            BookingRepository bookingRepository,
            ResourceService resourceService,
            PricingService pricingService,
            ComboService comboService,
            AvailabilityStrategyProvider availabilityStrategyProvider,
            BookingFactoryProvider bookingFactoryProvider,
            List<BookingObserver> observers,
            OwnerScopeService ownerScopeService,
            ResourceTypeRepository resourceTypeRepository,
            BookingModulePolicyService bookingModulePolicyService,
            MaterialService materialService,
            SystemLogRepository systemLogRepository,
            InvoiceService invoiceService,
            CurrentUserService currentUserService) {
        this.bookingRepository = bookingRepository;
        this.resourceService = resourceService;
        this.pricingService = pricingService;
        this.comboService = comboService;
        this.availabilityStrategyProvider = availabilityStrategyProvider;
        this.bookingFactoryProvider = bookingFactoryProvider;
        this.observers = observers;
        this.ownerScopeService = ownerScopeService;
        this.resourceTypeRepository = resourceTypeRepository;
        this.bookingModulePolicyService = bookingModulePolicyService;
        this.materialService = materialService;
        this.systemLogRepository = systemLogRepository;
        this.invoiceService = invoiceService;
        this.currentUserService = currentUserService;
    }

    /**
     * Tạo booking mới với đầy đủ pattern
     * 
     * @param request         Thông tin booking
     * @param priceDecorators Danh sách decorators (VAT, ServiceFee...)
     * @return Booking đã tạo
     */
    public Booking createBooking(BookingRequest request, List<PriceDecorator> priceDecorators) {
        validateBookingRequest(request);

        // Bước 1: Lấy resource
        UUID resourceId = UUID.fromString(request.getResourceId());
        Resource resource = resourceService.getResourceByIdForUpdate(resourceId);

        ResourceType resourceType = resourceTypeRepository
                .findByCodeAndOwner_Id(resource.getType(), ownerScopeService.getScopedOwnerId())
                .orElse(null);

        bookingModulePolicyService.validateBooking(resource, resourceType, request);

        // Bước 1.1: Validate tồn kho vật tư AUTO_DEDUCT
        materialService.validateMaterialStockForBooking(resource, request.getModuleContext());

        // Bước 2: Kiểm tra khả dụng bằng Strategy Pattern
        AvailabilityStrategy availabilityStrategy = availabilityStrategyProvider.select(resource);
        AvailabilityCheckResult availability = availabilityStrategy.check(resource, request.getStartTime(),
                request.getEndTime());
        if (!availability.isAvailable()) {
            throw new RuntimeException(availability.getMessage());
        }

        // Bước 3: Tính giá sử dụng Strategy Pattern
        String strategy = request.getPricingStrategy() != null
                ? request.getPricingStrategy()
                : "HOURLY";

        BigDecimal basePrice;
        if (resourceType != null && "CINEMA_MODULE".equals(resourceType.getModuleCode())) {
            basePrice = calculateCinemaBasePrice(resource, request.getModuleContext());
        } else {
            basePrice = pricingService.calculatePrice(
                    resource,
                    request.getStartTime(),
                    request.getEndTime(),
                    strategy);
        }

        logger.info("Giá gốc (Strategy {}): {} VNĐ", strategy, basePrice);

        // Bước 3.1: Áp combo (nếu có) tại backend để đảm bảo đúng điều kiện và chống
        // giảm giá phi lý
        BigDecimal priceAfterCombo = basePrice;
        if (request.getComboId() != null && !request.getComboId().isBlank()) {
            UUID comboId = UUID.fromString(request.getComboId());
            int durationMinutes = (int) Math.max(1,
                    ChronoUnit.MINUTES.between(request.getStartTime(), request.getEndTime()));
            int bookingQuantity = resolveComboQuantity(request.getModuleContext());
            priceAfterCombo = comboService.applyComboDiscount(
                    comboId,
                    resource.getType(),
                    basePrice,
                    durationMinutes,
                    bookingQuantity);
            logger.info("Áp combo {} => {} VNĐ", comboId, priceAfterCombo);
        }

        // Bước 3.2: Tính chi phí vật tư và cộng vào bill
        BigDecimal materialFee = materialService.calculateMaterialFee(resource, request.getModuleContext());
        BigDecimal priceWithMaterial = priceAfterCombo.add(materialFee);
        if (materialFee.compareTo(BigDecimal.ZERO) > 0) {
            logger.info("Chi phí vật tư: {} VNĐ => Tổng sau vật tư: {} VNĐ", materialFee, priceWithMaterial);
        }

        // Bước 4: Áp dụng Decorators (VAT, Service Fee...) trên giá đã gồm vật tư
        BigDecimal finalPrice = priceWithMaterial;
        List<String> appliedDecorators = new java.util.ArrayList<>();
        if (priceAfterCombo.compareTo(basePrice) < 0) {
            BigDecimal comboDiscount = basePrice.subtract(priceAfterCombo);
            appliedDecorators.add("ComboDiscount: -" + comboDiscount.setScale(0, java.math.RoundingMode.HALF_UP) + "đ");
        }
        if (materialFee.compareTo(BigDecimal.ZERO) > 0) {
            // Ghi vật tư vào decorator list để hiển thị trên bill
            List<Map<String, Object>> materialLines = materialService.getMaterialBillLines(resource,
                    request.getModuleContext());
            for (Map<String, Object> line : materialLines) {
                appliedDecorators.add(String.format("Vật tư - %s (%s×%s): +%sđ",
                        line.get("name"),
                        line.get("quantity"),
                        line.get("unit"),
                        line.get("subtotal")));
            }
        }
        if (priceDecorators != null && !priceDecorators.isEmpty()) {
            for (PriceDecorator decorator : priceDecorators) {
                BigDecimal before = finalPrice;
                finalPrice = decorator.decorate(finalPrice);
                BigDecimal surcharge = finalPrice.subtract(before);
                String sign = surcharge.compareTo(BigDecimal.ZERO) >= 0 ? "+" : "";
                appliedDecorators.add(decorator.getDescription() + ": " + sign
                        + surcharge.setScale(0, java.math.RoundingMode.HALF_UP) + "đ");
                logger.info("Sau khi áp dụng {}: {} VNĐ",
                        decorator.getDescription(), finalPrice);
            }
        }

        // Bước 5: Tạo Booking entity sử dụng Factory Method Pattern
        BookingFactory factory = bookingFactoryProvider.getFactory(strategy);
        Booking booking = factory.createBooking(request, resource, finalPrice, appliedDecorators);
        booking.setBaseBookingFee(basePrice);
        booking.setMaterialFee(materialFee);
        booking.setModuleContext(request.getModuleContext() == null ? new HashMap<>() : request.getModuleContext());
        booking.setOwner(ownerScopeService.getScopedOwner());
        // Ghi nhận cọc thỏa thuận (nếu có)
        if (request.getDepositAmount() != null && request.getDepositAmount().compareTo(java.math.BigDecimal.ZERO) > 0) {
            booking.setDepositAmount(request.getDepositAmount());
            booking.setPaymentMode("DEPOSIT");
        }
        User creator = currentUserService.getCurrentUser().orElse(null);
        if (creator == null) {
            try {
                creator = ownerScopeService.getCurrentUser();
            } catch (Exception ignored) {
                // không có SecurityContext hợp lệ
            }
        }
        if (creator != null) {
            booking.setCreatedByUserId(creator.getId());
            booking.setCreatedByDisplayName(CurrentUserService.displayName(creator));
        }
        logger.info("✅ Factory '{}' đã tạo booking object", factory.getType());

        // Bước 6: Lưu vào database
        Booking savedBooking = bookingRepository.save(booking);
        logger.info("✅ Đã tạo booking #{}", savedBooking.getId());
        saveBookingActionLog(savedBooking, "BookingCreated", "Tao moi booking", "SUCCESS");

        // Bước 6.1: Tạo DRAFT Invoice tự động (Observer Pattern - Invoice lifecycle)
        try {
            invoiceService.createOrUpdateDraftInvoice(savedBooking);
        } catch (Exception e) {
            logger.warn("Không thể tạo draft invoice cho booking {}: {}", savedBooking.getId(), e.getMessage());
        }

        // Bước 7: Thông báo cho observers (Observer Pattern)
        notifyObservers(savedBooking);

        return savedBooking;
    }

    private void validateBookingRequest(BookingRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("Booking request không được null");
        }
        if (request.getResourceId() == null || request.getResourceId().isBlank()) {
            throw new IllegalArgumentException("ResourceId không được để trống");
        }
        try {
            UUID.fromString(request.getResourceId());
        } catch (Exception ex) {
            throw new IllegalArgumentException("ResourceId không hợp lệ");
        }
        if (request.getStartTime() == null || request.getEndTime() == null) {
            throw new IllegalArgumentException("Thời gian bắt đầu/kết thúc không được để trống");
        }
        if (!request.getEndTime().isAfter(request.getStartTime())) {
            throw new IllegalArgumentException("Thời gian kết thúc phải sau thời gian bắt đầu");
        }
        if (request.getCustomerName() == null || request.getCustomerName().isBlank()) {
            throw new IllegalArgumentException("Tên khách hàng không được để trống");
        }
    }

    /**
     * Thông báo cho tất cả observers
     */
    private void notifyObservers(Booking booking) {
        BookingSuccessEvent event = new BookingSuccessEvent(booking);

        logger.info("📢 Thông báo sự kiện BookingSuccess đến {} observers", observers.size());

        for (BookingObserver observer : observers) {
            try {
                logger.info("  → Gọi observer: {}", observer.getObserverName());
                observer.onBookingSuccess(event);
            } catch (Exception e) {
                logger.error("❌ Lỗi khi gọi observer {}: {}",
                        observer.getObserverName(), e.getMessage());
            }
        }
    }

    /**
     * Lấy tất cả booking của user hiện tại
     */
    public List<Booking> getAllBookings() {
        return bookingRepository.findByOwner_IdOrderByCreatedAtDesc(ownerScopeService.getScopedOwnerId());
    }

    /**
     * Lấy booking theo ID
     */
    public Booking getBookingById(UUID id) {
        return bookingRepository.findById(Objects.requireNonNull(id, "ID không được null"))
                .orElseThrow(() -> new RuntimeException("Không tìm thấy booking với ID: " + id));
    }

    /**
     * Hủy booking + thông báo cho observers để phục hồi kho
     */
    public Booking cancelBooking(UUID id) {
        return cancelBooking(id, null);
    }

    /**
     * Hủy booking với lý do + thông báo cho observers để phục hồi kho
     *
     * @param id     ID booking
     * @param reason Lý do hủy
     * @return Booking đã hủy
     */
    public Booking cancelBooking(UUID id, String reason) {
        return cancelBookingWithDeposit(id, reason, null);
    }

    /**
     * Hủy booking, tuỳ chọn giữ lại một phần cọc.
     * 
     * @param id            ID booking
     * @param reason        Lý do hủy
     * @param retainDeposit Số tiền cọc giữ lại (null = hoàn toàn bộ)
     */
    public Booking cancelBookingWithDeposit(UUID id, String reason, java.math.BigDecimal retainDeposit) {
        ownerScopeService.requireOperator();
        Booking booking = getBookingById(id);

        if ("CANCELLED".equals(booking.getStatus())) {
            throw new RuntimeException("Booking đã bị hủy trước đó");
        }
        if ("COMPLETED".equals(booking.getStatus())) {
            throw new RuntimeException("Không thể hủy booking đã hoàn thành");
        }

        booking.setStatus("CANCELLED");
        booking.setCancelledAt(java.time.LocalDateTime.now());
        if (reason != null && !reason.isBlank()) {
            booking.setCancellationReason(reason.trim());
        }
        User canceller = currentUserService.getCurrentUser().orElse(null);
        if (canceller == null) {
            try {
                canceller = ownerScopeService.getCurrentUser();
            } catch (Exception ignored) {
            }
        }
        if (canceller != null) {
            booking.setCancelledByUserId(canceller.getId());
            booking.setCancelledByDisplayName(CurrentUserService.displayName(canceller));
        }
        Booking savedBooking = bookingRepository.save(booking);

        logger.info("Đã hủy booking #{} | Lý do: {} | Giữ cọc: {}", id, reason != null ? reason : "Không có",
                retainDeposit);
        saveBookingActionLog(savedBooking, "BookingCancelled", reason == null ? "Huy booking" : reason, "SUCCESS");

        // Hủy hóa đơn, ghi nhận tiền cọc
        try {
            invoiceService.cancelInvoice(savedBooking, retainDeposit, reason);
        } catch (Exception e) {
            logger.warn("Không thể hủy invoice cho booking {}: {}", savedBooking.getId(), e.getMessage());
        }

        // Thông báo observers để phục hồi inventory
        notifyObserversCancelled(savedBooking, reason);

        return savedBooking;
    }

    /**
     * Thông báo cho observers khi booking bị hủy (Observer Pattern)
     */
    private void notifyObserversCancelled(Booking booking, String reason) {
        BookingCancelledEvent event = new BookingCancelledEvent(booking, reason);

        logger.info("📢 Thông báo sự kiện BookingCancelled đến {} observers", observers.size());

        for (BookingObserver observer : observers) {
            try {
                logger.info("  → Gọi observer: {} (cancel)", observer.getObserverName());
                observer.onBookingCancelled(event);
            } catch (Exception e) {
                logger.error("❌ Lỗi khi gọi observer {} (cancel): {}",
                        observer.getObserverName(), e.getMessage());
            }
        }
    }

    /**
     * Xác nhận booking
     */
    public Booking confirmBooking(UUID id) {
        ownerScopeService.requireOperator();
        Booking booking = getBookingById(id);
        booking.setStatus("CONFIRMED");
        Booking savedBooking = bookingRepository.save(booking);
        saveBookingActionLog(savedBooking, "BookingConfirmed", "Xac nhan booking", "SUCCESS");
        // Cập nhật DRAFT invoice khi booking được xác nhận
        try {
            invoiceService.createOrUpdateDraftInvoice(savedBooking);
        } catch (Exception e) {
            logger.warn("Không thể cập nhật invoice cho booking {}: {}", savedBooking.getId(), e.getMessage());
        }
        return savedBooking;
    }

    /**
     * Hoàn thành booking + thông báo cho observers (trigger trừ vật tư)
     *
     * Khi booking chuyển sang COMPLETED:
     * - MaterialDeductionObserver tự động xử lý vật tư tiêu hao
     * - Vật tư AUTO_DEDUCT → trừ stock ngay
     * - Vật tư CONFIRM_REQUIRED → tạo log chờ xác nhận
     */
    public Booking completeBooking(UUID id) {
        ownerScopeService.requireOperator();
        Booking booking = getBookingById(id);

        if ("COMPLETED".equals(booking.getStatus())) {
            throw new RuntimeException("Booking đã được hoàn thành trước đó");
        }
        if ("CANCELLED".equals(booking.getStatus())) {
            throw new RuntimeException("Không thể hoàn thành booking đã bị hủy");
        }

        booking.setStatus("COMPLETED");
        Booking savedBooking = bookingRepository.save(booking);

        logger.info("✅ Đã hoàn thành booking #{}", savedBooking.getId());
        saveBookingActionLog(savedBooking, "BookingCompleted", "Hoan thanh booking", "SUCCESS");

        // Xuất hóa đơn chính thức (ISSUED) khi booking hoàn thành
        try {
            invoiceService.issueInvoice(savedBooking);
        } catch (Exception e) {
            logger.warn("Không thể xuất invoice cho booking {}: {}", savedBooking.getId(), e.getMessage());
        }

        // Thông báo observers (Observer Pattern) → MaterialDeductionObserver sẽ trừ vật
        // tư
        notifyObserversCompleted(savedBooking);

        return savedBooking;
    }

    /**
     * Thông báo cho observers khi booking hoàn thành (Observer Pattern)
     */
    private void notifyObserversCompleted(Booking booking) {
        BookingCompletedEvent event = new BookingCompletedEvent(booking);

        logger.info("📢 Thông báo sự kiện BookingCompleted đến {} observers", observers.size());

        for (BookingObserver observer : observers) {
            try {
                logger.info("  → Gọi observer: {} (completed)", observer.getObserverName());
                observer.onBookingCompleted(event);
            } catch (Exception e) {
                logger.error("❌ Lỗi khi gọi observer {} (completed): {}",
                        observer.getObserverName(), e.getMessage());
            }
        }
    }

    /**
     * Lấy booking theo resource (scope theo owner)
     */
    public List<Booking> getBookingsByResource(UUID resourceId) {
        List<Booking> bookings = bookingRepository.findByResource_IdAndOwner_Id(resourceId,
                ownerScopeService.getScopedOwnerId());
        // Force initialize lazy-loaded resource
        bookings.forEach(booking -> {
            if (booking.getResource() != null) {
                booking.getResource().getName(); // Trigger lazy loading
            }
        });
        return bookings;
    }

    /**
     * Lấy booking theo email (scope theo owner)
     */
    public List<Booking> getBookingsByEmail(String email) {
        return bookingRepository.findByOwner_IdAndCustomerEmail(ownerScopeService.getScopedOwnerId(), email);
    }

    /**
     * Xóa booking vĩnh viễn khỏi database
     */
    public void deleteBooking(UUID id) {
        ownerScopeService.requireAdmin();
        Booking booking = getBookingById(id);
        bookingRepository.delete(booking);
        logger.info("Deleted booking: {}", id);
    }

    @Transactional(readOnly = true)
    public AvailabilityCheckResult checkAvailability(AvailabilityCheckRequest request) {
        if (request == null || request.getResourceId() == null || request.getResourceId().isBlank()) {
            throw new IllegalArgumentException("ResourceId không hợp lệ");
        }
        if (request.getStartTime() == null || request.getEndTime() == null
                || !request.getEndTime().isAfter(request.getStartTime())) {
            throw new IllegalArgumentException("Khoảng thời gian không hợp lệ");
        }

        UUID resourceId = UUID.fromString(request.getResourceId());
        Resource resource = resourceService.getResourceById(resourceId);
        AvailabilityStrategy strategy = availabilityStrategyProvider.select(resource);
        return strategy.check(resource, request.getStartTime(), request.getEndTime());
    }

    private BigDecimal calculateCinemaBasePrice(Resource resource, Map<String, Object> moduleContext) {
        int ticketCount = readInt(moduleContext, "ticketCount", 1);
        BigDecimal ticketPrice = resolveCinemaTicketPrice(resource, moduleContext);
        return ticketPrice.multiply(BigDecimal.valueOf(Math.max(1, ticketCount)));
    }

    private BigDecimal resolveCinemaTicketPrice(Resource resource, Map<String, Object> moduleContext) {
        String showSlotKey = readText(moduleContext, "showSlotKey");
        if (showSlotKey != null && resource.getDynamicAttributes() != null) {
            Object rawShowSlots = resource.getDynamicAttributes().get("showSlots");
            if (rawShowSlots instanceof List<?> showSlots) {
                for (Object item : showSlots) {
                    if (!(item instanceof Map<?, ?> rawMap)) {
                        continue;
                    }
                    String key = rawMap.get("key") == null ? null : String.valueOf(rawMap.get("key"));
                    if (key == null || !showSlotKey.equals(key)) {
                        continue;
                    }
                    BigDecimal slotPrice = toBigDecimal(rawMap.get("ticketPrice"));
                    if (slotPrice != null && slotPrice.compareTo(BigDecimal.ZERO) > 0) {
                        return slotPrice;
                    }
                }
            }
        }

        if (resource.getDynamicAttributes() != null) {
            BigDecimal defaultTicketPrice = toBigDecimal(resource.getDynamicAttributes().get("defaultTicketPrice"));
            if (defaultTicketPrice != null && defaultTicketPrice.compareTo(BigDecimal.ZERO) > 0) {
                return defaultTicketPrice;
            }
        }
        return resource.getBasePrice() == null ? BigDecimal.ZERO : resource.getBasePrice();
    }

    private void saveBookingActionLog(Booking booking, String event, String message, String status) {
        try {
            User actor = ownerScopeService.getCurrentUser();
            String roleName = actor.getRoles().stream().map(Role::getName)
                    .filter(r -> r != null && ("ROLE_ADMIN".equals(r) || "ROLE_STAFF".equals(r)))
                    .findFirst()
                    .orElse("ROLE_USER");

            SystemLog log = new SystemLog(
                    "BOOKING",
                    "BookingService",
                    event,
                    message,
                    status);
            log.setBookingId(booking.getId());
            if (booking.getOwner() != null) {
                log.setOwner(booking.getOwner());
            }

            Map<String, Object> details = new HashMap<>();
            details.put("action", event);
            details.put("actorUsername", actor.getUsername());
            details.put("actorRole", roleName);
            details.put("resourceName", booking.getResource() != null ? booking.getResource().getName() : null);
            details.put("customerName", booking.getCustomerName());
            log.setDetails(details);
            systemLogRepository.save(log);
        } catch (Exception ex) {
            logger.warn("Không ghi được action log cho booking {}: {}", booking.getId(), ex.getMessage());
        }
    }

    private String readText(Map<String, Object> context, String key) {
        if (context == null || key == null) {
            return null;
        }
        Object value = context.get(key);
        return value == null ? null : String.valueOf(value).trim();
    }

    private int readInt(Map<String, Object> context, String key, int defaultValue) {
        if (context == null || key == null) {
            return defaultValue;
        }
        Object value = context.get(key);
        if (value instanceof Number number) {
            return number.intValue();
        }
        if (value != null) {
            try {
                return Integer.parseInt(String.valueOf(value).trim());
            } catch (NumberFormatException ignored) {
                return defaultValue;
            }
        }
        return defaultValue;
    }

    private BigDecimal toBigDecimal(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof BigDecimal decimal) {
            return decimal;
        }
        if (value instanceof Number number) {
            return BigDecimal.valueOf(number.doubleValue());
        }
        try {
            return new BigDecimal(String.valueOf(value).trim());
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private int resolveComboQuantity(Map<String, Object> moduleContext) {
        if (moduleContext == null || moduleContext.isEmpty()) {
            return 1;
        }

        int[] candidates = new int[] {
                readInt(moduleContext, "ticketCount", -1),
                readInt(moduleContext, "quantity", -1),
                readInt(moduleContext, "attendeeCount", -1),
                readInt(moduleContext, "participantCount", -1),
                readInt(moduleContext, "seatCount", -1)
        };

        for (int value : candidates) {
            if (value > 0) {
                return value;
            }
        }
        return 1;
    }
}
