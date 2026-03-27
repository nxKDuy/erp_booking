package com.booking.service.pricing.decorator.resolver;

import com.booking.service.pricing.decorator.PriceDecorator;
import com.booking.service.pricing.decorator.ServiceFeeDecorator;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
public class ServiceFeeDecoratorResolver implements DecoratorResolver {

    private final ServiceFeeDecorator serviceFeeDecorator;

    public ServiceFeeDecoratorResolver(ServiceFeeDecorator serviceFeeDecorator) {
        this.serviceFeeDecorator = serviceFeeDecorator;
    }

    @Override
    public Optional<PriceDecorator> resolve(String token) {
        if ("ServiceFee".equalsIgnoreCase(token) || "Service Fee".equalsIgnoreCase(token)) {
            return Optional.of(serviceFeeDecorator);
        }
        return Optional.empty();
    }
}
