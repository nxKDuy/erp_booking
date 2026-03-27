package com.booking;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Main Application Class - Điểm khởi động của ứng dụng Dynamic Booking Core
 * Engine
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@SpringBootApplication
public class DynamicBookingApplication {

    public static void main(String[] args) {
        SpringApplication.run(DynamicBookingApplication.class, args);
        System.out.println("=".repeat(60));
        System.out.println("He thong Dynamic Booking Core Engine da khoi dong thanh cong!");
        System.out.println("API Base URL: http://127.0.0.1:8081/api");
        System.out.println("=".repeat(60));
    }
}
