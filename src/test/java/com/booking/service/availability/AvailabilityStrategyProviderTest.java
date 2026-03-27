package com.booking.service.availability;

import com.booking.entity.Resource;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertSame;

class AvailabilityStrategyProviderTest {

    private static class StubStrategy implements AvailabilityStrategy {
        private final String code;

        StubStrategy(String code) {
            this.code = code;
        }

        @Override
        public String getCode() {
            return code;
        }

        @Override
        public AvailabilityCheckResult check(Resource resource, java.time.LocalDateTime startTime,
                java.time.LocalDateTime endTime) {
            return new AvailabilityCheckResult(true, code, "ok", 0, 1);
        }
    }

    @Test
    void shouldDefaultToStrictWhenNoExplicitAvailabilityStrategy() {
        AvailabilityStrategy strict = new StubStrategy("STRICT");
        AvailabilityStrategy capacity = new StubStrategy("CAPACITY");
        AvailabilityStrategyProvider provider = new AvailabilityStrategyProvider(List.of(strict, capacity));

        Resource resource = new Resource("Phòng họp A", "MEETING_ROOM", new BigDecimal("500000"));
        resource.setDynamicAttributes(Map.of("maxCapacity", 20));

        AvailabilityStrategy selected = provider.select(resource);

        assertSame(strict, selected);
    }
}
