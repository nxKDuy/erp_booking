package com.booking.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.HashMap;
import java.util.Map;

/**
 * Controller xử lý trang chủ
 * 
 * @author Dynamic Booking Team
 * @version 1.0
 */
@RestController
public class HomeController {

    /**
     * GET / hoặc /api - Trang chủ API
     */
    @GetMapping({ "/", "" })
    public Map<String, Object> home() {
        Map<String, Object> response = new HashMap<>();
        response.put("message", "🚀 Dynamic Booking Core Engine API");
        response.put("version", "1.0.0");
        response.put("status", "running");

        Map<String, String> endpoints = new HashMap<>();
        endpoints.put("Resources API", "GET /api/resources");
        endpoints.put("Create Resource", "POST /api/resources");
        endpoints.put("Bookings API", "GET /api/bookings");
        endpoints.put("Create Booking", "POST /api/bookings");

        response.put("endpoints", endpoints);
        response.put("documentation", "http://localhost:8080/api");

        return response;
    }

    /**
     * GET /health - Health check
     */
    @GetMapping("/health")
    public Map<String, String> health() {
        Map<String, String> response = new HashMap<>();
        response.put("status", "UP");
        response.put("service", "Dynamic Booking Core Engine");
        return response;
    }
}
