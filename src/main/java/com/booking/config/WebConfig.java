package com.booking.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.nio.file.Paths;

/**
 * Expose uploaded files via /uploads/**
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    @Value("${app.upload.dir:uploads/resources}")
    private String uploadDir;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String legacyUploadRoot = toFileLocation("uploads");
        String uploadPath = toFileLocation(uploadDir);

        registry.addResourceHandler("/uploads/**")
                .addResourceLocations(legacyUploadRoot);

        registry.addResourceHandler("/uploads/resources/**")
                .addResourceLocations(uploadPath);
    }

    private String toFileLocation(String dir) {
        String location = Paths.get(dir).toAbsolutePath().normalize().toUri().toString();
        return location.endsWith("/") ? location : location + "/";
    }
}
