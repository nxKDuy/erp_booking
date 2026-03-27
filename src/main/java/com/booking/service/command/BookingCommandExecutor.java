package com.booking.service.command;

import com.booking.entity.Booking;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Component
public class BookingCommandExecutor {

    private final Map<String, BookingCommand> commands;

    public BookingCommandExecutor(List<BookingCommand> commandList) {
        this.commands = commandList.stream()
                .collect(Collectors.toMap(c -> c.getCode().toUpperCase(), Function.identity()));
    }

    public Booking execute(String code, UUID bookingId, String reason) {
        String normalizedCode = code == null ? "" : code.trim().toUpperCase();
        BookingCommand command = commands.get(normalizedCode);
        if (command == null) {
            throw new IllegalArgumentException("Unsupported booking command: " + code);
        }
        return command.execute(bookingId, reason);
    }
}
