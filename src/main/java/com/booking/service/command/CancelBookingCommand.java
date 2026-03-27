package com.booking.service.command;

import com.booking.entity.Booking;
import com.booking.service.BookingService;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class CancelBookingCommand implements BookingCommand {

    private final BookingService bookingService;

    public CancelBookingCommand(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @Override
    public String getCode() {
        return "CANCEL";
    }

    @Override
    public Booking execute(UUID bookingId, String reason) {
        return bookingService.cancelBooking(bookingId, reason);
    }
}
