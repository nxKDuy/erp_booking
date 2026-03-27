package com.booking.service.pricing.decorator.resolver;

import com.booking.service.pricing.decorator.PriceDecorator;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Component
public class DecoratorResolverChain {

    private final List<DecoratorResolver> resolvers;

    public DecoratorResolverChain(List<DecoratorResolver> resolvers) {
        this.resolvers = resolvers;
    }

    public List<PriceDecorator> resolveAll(List<String> tokens) {
        List<PriceDecorator> result = new ArrayList<>();
        if (tokens == null || tokens.isEmpty()) {
            return result;
        }

        for (String token : tokens) {
            for (DecoratorResolver resolver : resolvers) {
                var resolved = resolver.resolve(token);
                if (resolved.isPresent()) {
                    result.add(resolved.get());
                    break;
                }
            }
        }

        return result;
    }
}
