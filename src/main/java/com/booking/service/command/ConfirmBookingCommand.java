package com.booking.service.command;

import com.booking.entity.Booking;
import com.booking.service.BookingService;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class ConfirmBookingCommand implements BookingCommand {

    private final BookingService bookingService;

    public ConfirmBookingCommand(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @Override
    public String getCode() {
        return "CONFIRM";
    }

    @Override
    public Booking execute(UUID bookingId, String reason) {
        return bookingService.confirmBooking(bookingId);
    }
}
