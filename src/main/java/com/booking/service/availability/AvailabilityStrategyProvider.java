package com.booking.service.availability;

import com.booking.entity.Resource;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class AvailabilityStrategyProvider {

    private final Map<String, AvailabilityStrategy> strategies;

    public AvailabilityStrategyProvider(List<AvailabilityStrategy> strategyList) {
        this.strategies = strategyList.stream()
                .collect(Collectors.toMap(AvailabilityStrategy::getCode, Function.identity()));
    }

    public AvailabilityStrategy select(Resource resource) {
        String configured = extractConfiguredStrategy(resource);
        if (configured != null && strategies.containsKey(configured)) {
            return strategies.get(configured);
        }

        return Optional.ofNullable(strategies.get("STRICT"))
                .orElseThrow(() -> new IllegalStateException("Thiếu strategy STRICT"));
    }

    private String extractConfiguredStrategy(Resource resource) {
        if (resource == null || resource.getDynamicAttributes() == null)
            return null;
        Object value = resource.getDynamicAttributes().get("availabilityStrategy");
        return value != null ? String.valueOf(value).toUpperCase() : null;
    }

}
