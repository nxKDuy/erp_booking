package com.booking.service.command;

import com.booking.entity.Booking;

import java.util.UUID;

public interface BookingCommand {
    String getCode();

    Booking execute(UUID bookingId, String reason);
}
