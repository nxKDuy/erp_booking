package com.booking.service.pricing.decorator.resolver;

import com.booking.service.pricing.decorator.PriceDecorator;
import com.booking.service.pricing.decorator.VATDecorator;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
public class VatDecoratorResolver implements DecoratorResolver {

    private final VATDecorator vatDecorator;

    public VatDecoratorResolver(VATDecorator vatDecorator) {
        this.vatDecorator = vatDecorator;
    }

    @Override
    public Optional<PriceDecorator> resolve(String token) {
        if ("VAT".equalsIgnoreCase(token)) {
            return Optional.of(vatDecorator);
        }
        return Optional.empty();
    }
}
