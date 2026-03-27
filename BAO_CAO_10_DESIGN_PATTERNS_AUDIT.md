# BÁO CÁO CHỨNG MINH 10 DESIGN PATTERN (BẢN BÁO CÁO CHI TIẾT)

Ngày cập nhật: 2026-03-26  
Phạm vi: backend `src/main/java`, test `src/test/java`, frontend `frontend/src`

### Cập nhật mới (đa lĩnh vực - module context)
- Booking request đã được chuẩn hóa dữ liệu module chuyên biệt qua `moduleContext` (JSON) thay vì chỉ nhúng vào `notes`.
- Backend lưu `moduleContext` ở cột `bookings.module_context` (JSONB) qua migration `V7__add_module_context_to_bookings.sql`.
- `BookingModulePolicyService` đã validate sâu theo module từ payload cấu trúc (ví dụ: `CINEMA_MODULE` bắt buộc `showSlotKey`, `seatLabel`, `ticketCount`).
- Frontend `BookingManagement` gửi `moduleContext` có cấu trúc và tách cấu hình field module sang utility độc lập.

---

## 1. Mục tiêu báo cáo

Tài liệu này chứng minh hệ thống Booking đang áp dụng **10 Design Pattern** ở mức vận hành thực tế, không chỉ đặt tên class.  
Mỗi pattern đều được trình bày theo cấu trúc báo cáo kỹ thuật:

1) Bối cảnh và vấn đề cần giải quyết  
2) Lý do chọn pattern (so với cách làm khác)  
3) Vị trí mã nguồn áp dụng  
4) Luồng gọi hàm thực tế (runtime flow)  
5) Mã nguồn minh họa có chú thích  
6) Lợi ích và trade-off

---

## 2. Tổng quan 10 pattern trong hệ thống

| STT | Pattern | Mục tiêu chính | Vị trí lõi |
|---|---|---|---|
| 1 | Strategy | Hoán đổi thuật toán theo ngữ cảnh runtime | `service/pricing`, `service/availability`, `service/payment` |
| 2 | Factory Method | Tạo `Booking` theo rule khác nhau (hourly/daily) | `service/factory` |
| 3 | Observer | Tách side-effect khỏi luồng chính | `event/observer`, `BookingService`, `RegistrationService` |
| 4 | Decorator | Cộng/trừ phụ phí theo chuỗi | `service/pricing/decorator` |
| 5 | Composite | Mô hình combo dịch vụ dạng cây | `service/composite` |
| 6 | Adapter | Chuẩn hóa callback VNPay về model nội bộ | `service/payment/VnpayCallbackAdapter` |
| 7 | Template Method | Khung check availability dùng chung + hook riêng | `service/availability/AbstractAvailabilityStrategy` |
| 8 | Chain of Responsibility | Parse danh sách decorator token theo chuỗi resolver | `service/pricing/decorator/resolver` |
| 9 | Facade | Một điểm vào orchestration booking | `service/BookingFacadeService` |
| 10 | Command | Đóng gói thao tác trạng thái booking | `service/command` |

---

## 3. Phân tích chi tiết từng pattern

## 3.1 Strategy Pattern

### Bối cảnh
Hệ thống có nhiều thuật toán thay đổi theo nghiệp vụ:
- Tính giá theo giờ/ngày.
- Kiểm tra availability theo strict/buffer/capacity.
- Tính kế hoạch thanh toán theo full/deposit.

Nếu viết `if/else` tập trung trong một service sẽ gây phình code, khó mở rộng, khó test.

### Lý do áp dụng
- Cần thay đổi thuật toán theo cấu hình runtime (`strategyCode`, `dynamicAttributes`, payment mode).
- Cần thêm chiến lược mới mà không sửa flow cũ (Open/Closed).

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/pricing/PricingService.java`
- `src/main/java/com/booking/service/availability/AvailabilityStrategyProvider.java`
- `src/main/java/com/booking/service/payment/PaymentPlanStrategyProvider.java`

### Luồng runtime
1. `BookingService#createBooking` nhận request.
2. `AvailabilityStrategyProvider.select(resource)` chọn strategy availability.
3. `PricingService#getStrategy(strategyCode)` chọn strategy pricing.
4. Strategy cụ thể thực hiện thuật toán.

### Mã nguồn minh họa có chú thích
```java
// Context: PricingService chỉ điều phối, không hard-code công thức
public BigDecimal calculatePrice(Resource resource,
        LocalDateTime startTime,
        LocalDateTime endTime,
        String strategyCode) {

    PricingStrategy strategy = getStrategy(strategyCode); // Chọn thuật toán theo runtime code
    return strategy.calculatePrice(resource, startTime, endTime); // Giao cho Strategy thực thi
}
```

### Lợi ích
- Tách bạch thuật toán và orchestration.
- Dễ unit test từng strategy độc lập.

### Trade-off
- Tăng số class.
- Cần provider quản lý map strategy rõ ràng.

---

## 3.2 Factory Method Pattern

### Bối cảnh
Tạo `Booking` theo `HOURLY` và `DAILY` có rule khác nhau:
- Hourly có `minHours/maxHours`.
- Daily có giới hạn số ngày.

Nếu `BookingService` tự `new Booking` + tự validate toàn bộ thì vi phạm SRP.

### Lý do áp dụng
- Gom rule khởi tạo object theo từng loại vào factory riêng.
- `BookingService` phụ thuộc interface `BookingFactory`, không phụ thuộc concrete class.

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/factory/BookingFactory.java`
- `src/main/java/com/booking/service/factory/BookingFactoryProvider.java`
- `src/main/java/com/booking/service/factory/HourlyBookingFactory.java`
- `src/main/java/com/booking/service/factory/DailyBookingFactory.java`

### Luồng runtime
1. `BookingService#createBooking` xác định `strategy`.
2. `BookingFactoryProvider#getFactory(strategy)` lấy factory tương ứng.
3. `factory.createBooking(...)` tạo object `Booking` theo rule đặc thù.

### Mã nguồn minh họa có chú thích
```java
// BookingService: không new Booking trực tiếp
BookingFactory factory = bookingFactoryProvider.getFactory(strategy);
Booking booking = factory.createBooking(request, resource, finalPrice, appliedDecorators);
booking.setOwner(ownerScopeService.getScopedOwner());
```

```java
// HourlyBookingFactory: rule riêng theo giờ
@Override
public Booking createBooking(BookingRequest request, Resource resource,
        BigDecimal calculatedPrice, List<String> appliedDecorators) {
    validate(request, resource); // Validate min/max giờ ngay trong factory này

    Booking booking = new Booking();
    booking.setPricingStrategy("HOURLY");
    booking.setTotalPrice(calculatedPrice);
    booking.setAppliedDecorators(appliedDecorators);
    return booking;
}
```

### Lợi ích
- Rule tạo object tập trung, rõ trách nhiệm.
- Thêm loại factory mới không sửa `BookingService`.

### Trade-off
- Cần giữ contract factory ổn định.

---

## 3.3 Observer Pattern

### Bối cảnh
Sau khi tạo/hủy/hoàn thành booking, hệ thống cần side-effect:
- gửi email,
- log,
- trừ vật tư,
- analytics.

Không nên buộc transaction chính phụ thuộc các side-effect này.

### Lý do áp dụng
- Subject (BookingService / RegistrationService) phát sự kiện.
- Observer xử lý độc lập, giảm coupling.

### Mã nguồn áp dụng
- `src/main/java/com/booking/event/observer/BookingObserver.java`
- `src/main/java/com/booking/event/observer/MaterialDeductionObserver.java`
- `src/main/java/com/booking/event/observer/EmailNotificationObserver.java`
- `src/main/java/com/booking/service/BookingService.java`

### Luồng runtime
1. `BookingService` lưu booking thành công.
2. Tạo `BookingSuccessEvent`/`BookingCancelledEvent`/`BookingCompletedEvent`.
3. Duyệt danh sách observers và gọi handler tương ứng.

### Mã nguồn minh họa có chú thích
```java
private void notifyObservers(Booking booking) {
    BookingSuccessEvent event = new BookingSuccessEvent(booking);

    for (BookingObserver observer : observers) {
        try {
            observer.onBookingSuccess(event); // Observer tự xử lý side-effect riêng
        } catch (Exception e) {
            logger.error("Observer {} lỗi: {}", observer.getObserverName(), e.getMessage());
            // Không làm fail luồng chính vì lỗi side-effect
        }
    }
}
```

### Lợi ích
- Tách nghiệp vụ chính và side-effect.
- Dễ thêm observer mới.

### Trade-off
- Cần quản trị thứ tự observer và idempotency.

---

## 3.4 Decorator Pattern

### Bối cảnh
Giá cuối cùng có thể gồm nhiều lớp phụ phí/khuyến mãi:
- VAT,
- Service Fee,
- Peak/Holiday,
- combo discount hiển thị tách biệt.

Một hàm tính giá khổng lồ sẽ khó bảo trì.

### Lý do áp dụng
- Mỗi biến đổi giá là một decorator độc lập.
- Cho phép chồng nhiều lớp theo runtime.

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/pricing/decorator/PriceDecorator.java`
- `VATDecorator`, `ServiceFeeDecorator`, ...
- Điểm dùng: `BookingService#createBooking`

### Mã nguồn minh họa có chú thích
```java
BigDecimal finalPrice = priceAfterCombo;
if (priceDecorators != null && !priceDecorators.isEmpty()) {
    for (PriceDecorator decorator : priceDecorators) {
        BigDecimal before = finalPrice;
        finalPrice = decorator.decorate(finalPrice); // Mỗi lớp bọc thêm logic giá
        BigDecimal surcharge = finalPrice.subtract(before);
        appliedDecorators.add(decorator.getDescription() + ": " + surcharge + "đ");
    }
}
```

### Lợi ích
- Linh hoạt, composable.
- Dễ test từng lớp phí.

### Trade-off
- Cần chuẩn hóa thứ tự decorator để tránh sai số tài chính.

---

## 3.5 Composite Pattern

### Bối cảnh
Combo dịch vụ có cấu trúc cây:
- leaf: dịch vụ đơn,
- composite: combo chứa leaf/combo con.

### Lý do áp dụng
- Cần gọi thống nhất `calculatePrice()` cho cả leaf và composite.
- Cần hỗ trợ đệ quy nhiều cấp combo.

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/composite/ServiceComponent.java`
- `ServiceItem.java` (Leaf)
- `ComboComponent.java` (Composite)

### Mã nguồn minh họa có chú thích
```java
@Override
public BigDecimal calculatePrice() {
    BigDecimal totalPrice = BigDecimal.ZERO;
    for (ServiceComponent child : children) {
        totalPrice = totalPrice.add(child.calculatePrice()); // Đệ quy qua toàn cây
    }

    if (discountPercent > 0) {
        BigDecimal discountRate = BigDecimal.valueOf(discountPercent)
                .divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
        totalPrice = totalPrice.subtract(totalPrice.multiply(discountRate));
    }

    return totalPrice.setScale(2, RoundingMode.HALF_UP);
}
```

### Lợi ích
- Xử lý thống nhất object đơn và object tổ hợp.

### Trade-off
- Cần tránh tạo cycle khi build cây combo.

---

## 3.6 Adapter Pattern

### Bối cảnh
VNPay callback dùng schema ngoài hệ thống (`vnp_*`) khác model nội bộ.

### Lý do áp dụng
- Cô lập giao diện bên thứ ba trước khi đưa vào domain/payment flow.

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/payment/VnpayCallbackAdapter.java`
- `src/main/java/com/booking/service/payment/VnpayCallbackData.java`
- Điểm dùng: `PaymentService#processVnpayIpn`, `verifyVnpayReturn`

### Mã nguồn minh họa có chú thích
```java
public VnpayCallbackData adapt(Map<String, String> params) {
    VnpayCallbackData data = new VnpayCallbackData();
    data.setTxnRef(params.get("vnp_TxnRef"));
    data.setResponseCode(params.getOrDefault("vnp_ResponseCode", "99"));
    data.setTransactionStatus(params.getOrDefault("vnp_TransactionStatus", "99"));
    data.setTransactionNo(params.get("vnp_TransactionNo"));

    String amountRaw = params.getOrDefault("vnp_Amount", "0");
    try {
        data.setAmount(Long.parseLong(amountRaw));
    } catch (NumberFormatException ex) {
        data.setAmount(0L); // Chặn lỗi parse lan vào domain
    }
    return data;
}
```

### Lợi ích
- Gateway đổi field -> sửa adapter, không phá domain code.

### Trade-off
- Adapter phải test kỹ vì liên quan nghiệp vụ tiền.

---

## 3.7 Template Method Pattern

### Bối cảnh
Mọi availability strategy đều cần cùng một bước kiểm tra đầu vào cơ bản.

### Lý do áp dụng
- Định nghĩa skeleton check chung ở abstract class.
- Subclass chỉ override phần thuật toán khác nhau (`doCheck`).

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/availability/AbstractAvailabilityStrategy.java`
- `StrictNoOverlapAvailabilityStrategy`, `BufferTimeAvailabilityStrategy`, `CapacityAvailabilityStrategy`

### Mã nguồn minh họa có chú thích
```java
@Override
public final AvailabilityCheckResult check(Resource resource, LocalDateTime startTime, LocalDateTime endTime) {
    if (resource == null) {
        return new AvailabilityCheckResult(false, getCode(), "Resource không hợp lệ", 0, 1);
    }
    if (startTime == null || endTime == null || !endTime.isAfter(startTime)) {
        return new AvailabilityCheckResult(false, getCode(), "Khoảng thời gian không hợp lệ", 0, 1);
    }
    return doCheck(resource, startTime, endTime); // Hook method cho subclass
}
```

### Lợi ích
- Chuẩn hóa hành vi chung, giảm duplicate validation.

### Trade-off
- Nếu skeleton quá chặt sẽ hạn chế biến thể strategy đặc biệt.

---

## 3.8 Chain of Responsibility Pattern

### Bối cảnh
Request có thể gửi danh sách token decorator linh hoạt từ UI/API.

### Lý do áp dụng
- Token được xử lý qua chuỗi resolver; resolver nào nhận diện được thì tạo decorator.
- Tránh `switch-case` lớn trong một lớp.

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/pricing/decorator/resolver/DecoratorResolverChain.java`
- Các resolver con theo từng token.

### Mã nguồn minh họa có chú thích
```java
public List<PriceDecorator> resolveAll(List<String> tokens) {
    List<PriceDecorator> result = new ArrayList<>();

    for (String token : tokens) {
        for (DecoratorResolver resolver : resolvers) {
            var resolved = resolver.resolve(token);
            if (resolved.isPresent()) {
                result.add(resolved.get()); // Dừng ở resolver đầu tiên match token
                break;
            }
        }
    }
    return result;
}
```

### Lợi ích
- Mở rộng token/resolver mới mà không sửa chain core.

### Trade-off
- Cần quy ước thứ tự resolver rõ ràng.

---

## 3.9 Facade Pattern

### Bối cảnh
Controller không nên biết chi tiết assemble decorator + gọi service con.

### Lý do áp dụng
- Cần một API nghiệp vụ mức cao cho use-case booking.
- Giảm coupling của tầng presentation với tầng domain.

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/BookingFacadeService.java`
- Điểm gọi: `BookingController#createBooking`

### Mã nguồn minh họa có chú thích
```java
public Booking createBooking(BookingRequest request) {
    List<PriceDecorator> decorators = resolveDecorators(request.getDecorators());
    return bookingService.createBooking(request, decorators); // Ẩn chi tiết orchestration bên trong facade
}
```

### Lợi ích
- Controller gọn, dễ bảo trì API.

### Trade-off
- Nếu không kiểm soát phạm vi, facade có thể trở thành "god service".

---

## 3.10 Command Pattern

### Bối cảnh
Các hành động trạng thái booking (`CONFIRM`, `CANCEL`, `COMPLETE`...) có thể mở rộng dần.

### Lý do áp dụng
- Mỗi action đóng gói thành command object.
- Executor chỉ lookup + execute theo code.

### Mã nguồn áp dụng
- `src/main/java/com/booking/service/command/BookingCommand.java`
- `ConfirmBookingCommand`, `CancelBookingCommand`
- `BookingCommandExecutor.java`

### Mã nguồn minh họa có chú thích
```java
public Booking execute(String code, UUID bookingId, String reason) {
    String normalizedCode = code == null ? "" : code.trim().toUpperCase();
    BookingCommand command = commands.get(normalizedCode); // Registry lookup

    if (command == null) {
        throw new IllegalArgumentException("Unsupported booking command: " + code);
    }

    return command.execute(bookingId, reason); // Thực thi command cụ thể
}
```

### Lợi ích
- Thêm lệnh mới không sửa executor.

### Trade-off
- Cần chuẩn hóa quyền/idempotency theo từng command.

---

## 4. Luồng end-to-end tạo booking và điểm chạm pattern

```text
BookingController#createBooking
  -> BookingFacadeService#createBooking                          [Facade]
     -> resolveDecorators(tokens)                                [Chain]
     -> BookingService#createBooking
        -> validateBookingRequest
        -> ResourceService#getResourceById
        -> BookingModulePolicyService#validateBooking            [Policy object bổ trợ]
        -> AvailabilityStrategyProvider#select                   [Strategy]
        -> AbstractAvailabilityStrategy#check                    [Template Method]
        -> PricingService#calculatePrice                         [Strategy]
        -> apply PriceDecorator loop                             [Decorator]
        -> BookingFactoryProvider#getFactory                     [Factory Method]
        -> BookingFactory#createBooking                          [Factory Method]
        -> bookingRepository.save
        -> notifyObservers                                       [Observer]
```

---

## 5. Cập nhật kiến trúc mới liên quan đa lĩnh vực (2026-03-26)

Ngoài 10 pattern cốt lõi ở trên, hệ thống đã bổ sung các lớp policy/validation để phục vụ ERP đa lĩnh vực:

- `ResourceModuleValidationService`: validate schema + rule theo `moduleCode` khi tạo/sửa resource.
- `BookingModulePolicyService`: enforce chính sách đặt lịch theo từng module ngay lúc tạo booking.
- `ModuleCatalogController`: cung cấp catalog module/lĩnh vực cho UI quản trị.

Các phần này là mở rộng theo hướng Domain Policy, chạy song song với 10 pattern chính đã audit.

---

## 6. Checklist đánh giá “pattern thật”

- Có interface/abstract đóng vai trò pattern rõ ràng.
- Có ít nhất một điểm gọi runtime trong luồng nghiệp vụ thật.
- Có lợi ích kỹ thuật đo được (mở rộng, giảm coupling, testability).
- Không chỉ là đặt tên lớp theo pattern mà thiếu hành vi thực thi.

---

## 7. Dấu vết kiểm thử nên duy trì

- `src/test/java/com/booking/designpattern/DesignPatternCoverageTest.java`
- `src/test/java/com/booking/service/factory/BookingFactoryTest.java`
- `src/test/java/com/booking/service/availability/StrictNoOverlapAvailabilityStrategyTest.java`

Khuyến nghị bổ sung thêm test:
- `ResourceModuleValidationServiceTest`
- `BookingModulePolicyServiceTest`

để khóa regression cho nghiệp vụ đa lĩnh vực vừa triển khai.

---

## 8. Kết luận

Hệ thống hiện đáp ứng đủ chứng minh 10 design pattern theo tiêu chí báo cáo kỹ thuật:
- Có mặt kiến trúc,
- Có mặt runtime,
- Có giá trị thực tiễn,
- Có khả năng mở rộng.

Đặc biệt sau bản cập nhật mới, kiến trúc đã tiến thêm một bước cho bài toán **đa lĩnh vực ERP booking**: quy tắc module không còn rải rác mà được gom theo policy service chuyên trách, dễ kiểm soát và dễ mở rộng thêm domain mới.
