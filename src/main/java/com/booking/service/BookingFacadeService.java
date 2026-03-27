package com.booking.service;

import com.booking.dto.AvailabilityCheckRequest;
import com.booking.dto.BookingRequest;
import com.booking.entity.Booking;
import com.booking.service.availability.AvailabilityCheckResult;
import com.booking.service.pricing.decorator.PriceDecorator;
import com.booking.service.pricing.decorator.ServiceFeeDecorator;
import com.booking.service.pricing.decorator.VATDecorator;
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
    private final VATDecorator vatDecorator;
    private final ServiceFeeDecorator serviceFeeDecorator;
    private final DecoratorResolverChain decoratorResolverChain;

    public BookingFacadeService(BookingService bookingService,
                                VATDecorator vatDecorator,
                                ServiceFeeDecorator serviceFeeDecorator,
                                DecoratorResolverChain decoratorResolverChain) {
        this.bookingService = bookingService;
        this.vatDecorator = vatDecorator;
        this.serviceFeeDecorator = serviceFeeDecorator;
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
        if (requestDecorators != null && !requestDecorators.isEmpty()) {
            return decoratorResolverChain.resolveAll(requestDecorators);
        }

        return List.of(serviceFeeDecorator, vatDecorator);
    }
}
