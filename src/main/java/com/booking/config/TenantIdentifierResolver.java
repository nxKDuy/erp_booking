package com.booking.config;

import com.booking.security.TenantContext;
import org.hibernate.context.spi.CurrentTenantIdentifierResolver;
import org.springframework.stereotype.Component;

@Component
public class TenantIdentifierResolver implements CurrentTenantIdentifierResolver<String> {

    @Override
    public String resolveCurrentTenantIdentifier() {
        String tenantId = TenantContext.getTenantId();
        // If no tenant is present, return a default one to avoid Hibernate errors
        return tenantId != null ? tenantId : "DEFAULT_TENANT";
    }

    @Override
    public boolean validateExistingCurrentSessions() {
        return true;
    }
}