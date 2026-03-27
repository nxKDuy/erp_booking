package com.booking.service.availability;

public class AvailabilityCheckResult {
    private final boolean available;
    private final String strategyCode;
    private final String message;
    private final long overlappingCount;
    private final int maxCapacity;

    public AvailabilityCheckResult(boolean available, String strategyCode, String message, long overlappingCount,
            int maxCapacity) {
        this.available = available;
        this.strategyCode = strategyCode;
        this.message = message;
        this.overlappingCount = overlappingCount;
        this.maxCapacity = maxCapacity;
    }

    public boolean isAvailable() {
        return available;
    }

    public String getStrategyCode() {
        return strategyCode;
    }

    public String getMessage() {
        return message;
    }

    public long getOverlappingCount() {
        return overlappingCount;
    }

    public int getMaxCapacity() {
        return maxCapacity;
    }
}
