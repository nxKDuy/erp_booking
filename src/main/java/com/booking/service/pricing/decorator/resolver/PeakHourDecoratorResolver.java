package com.booking.service.pricing.decorator.resolver;

import com.booking.service.pricing.decorator.PeakHourDecorator;
import com.booking.service.pricing.decorator.PriceDecorator;
import org.springframework.stereotype.Component;

import java.util.Optional;

@Component
public class PeakHourDecoratorResolver implements DecoratorResolver {

    private final PeakHourDecorator peakHourDecorator;

    public PeakHourDecoratorResolver(PeakHourDecorator peakHourDecorator) {
        this.peakHourDecorator = peakHourDecorator;
    }

    @Override
    public Optional<PriceDecorator> resolve(String token) {
        if ("PeakHour".equalsIgnoreCase(token) || "Peak Hour".equalsIgnoreCase(token)) {
            return Optional.of(peakHourDecorator);
        }
        return Optional.empty();
    }
}
