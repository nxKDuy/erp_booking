package com.booking.service.pricing.decorator.resolver;

import com.booking.service.pricing.decorator.PriceDecorator;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.Optional;

@Component
public class CustomAmountDecoratorResolver implements DecoratorResolver {

    @Override
    public Optional<PriceDecorator> resolve(String token) {
        if (token == null || !token.contains(":")) {
            return Optional.empty();
        }

        try {
            String[] parts = token.split(":", 2);
            String name = parts[0].trim();
            BigDecimal amount = new BigDecimal(parts[1].trim());
            return Optional.of(new PriceDecorator() {
                @Override
                public BigDecimal decorate(BigDecimal basePrice) {
                    return basePrice.add(amount);
                }

                @Override
                public String getDescription() {
                    return name;
                }
            });
        } catch (Exception ex) {
            return Optional.empty();
        }
    }
}
