package com.booking.service;

import com.booking.dto.AvailabilityCheckRequest;
import com.booking.dto.BookingRequest;
import com.booking.entity.Booking;
import com.booking.service.availability.AvailabilityCheckResult;
import com.booking.service.pricing.decorator.PriceDecorator;
import com.booking.service.pricing.decorator.resolver.DecoratorResolverChain;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Facade Pattern:
 * Cung cấp API nghiệp vụ mức cao cho luồng booking,
 * ẩn chi tiết assemble decorators + availability check + create booking.
 */
@Service
public class BookingFacadeService {

    private final BookingService bookingService;
    private final DecoratorResolverChain decoratorResolverChain;

    public BookingFacadeService(BookingService bookingService,
                                DecoratorResolverChain decoratorResolverChain) {
        this.bookingService = bookingService;
        this.decoratorResolverChain = decoratorResolverChain;
    }

    public Booking createBooking(BookingRequest request) {
        List<PriceDecorator> decorators = resolveDecorators(request.getDecorators());
        return bookingService.createBooking(request, decorators);
    }

    public AvailabilityCheckResult checkAvailability(AvailabilityCheckRequest request) {
        return bookingService.checkAvailability(request);
    }

    private List<PriceDecorator> resolveDecorators(List<String> requestDecorators) {
        // Nếu null -> không có field decorators trong request (API cũ) -> không áp phí mặc định
        if (requestDecorators == null) {
            return List.of();
        }
        // Nếu rỗng -> frontend gửi [] tức là không chọn phụ phí nào -> tôn trọng quyết định user
        if (requestDecorators.isEmpty()) {
            return List.of();
        }
        // Có decorators cụ thể -> resolve theo danh sách
        return decoratorResolverChain.resolveAll(requestDecorators);
    }
}
