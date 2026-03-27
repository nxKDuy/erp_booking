package com.booking.service.pricing.decorator.resolver;

import com.booking.service.pricing.decorator.PriceDecorator;

import java.util.Optional;

public interface DecoratorResolver {
    Optional<PriceDecorator> resolve(String token);
}
