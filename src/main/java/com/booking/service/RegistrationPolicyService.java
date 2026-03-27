package com.booking.service;

import com.booking.entity.RegistrationPolicy;
import com.booking.repository.RegistrationPolicyRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class RegistrationPolicyService {

    private static final Long POLICY_ID = 1L;

    private final RegistrationPolicyRepository registrationPolicyRepository;

    @Value("${app.registration.public-enabled:false}")
    private boolean defaultPublicRegistrationEnabled;

    @Value("${app.registration.invite-code:}")
    private String defaultRegistrationInviteCode;

    public RegistrationPolicyService(RegistrationPolicyRepository registrationPolicyRepository) {
        this.registrationPolicyRepository = registrationPolicyRepository;
    }

    public RegistrationPolicy getPolicy() {
        return registrationPolicyRepository.findById(POLICY_ID)
                .orElseGet(() -> {
                    RegistrationPolicy policy = new RegistrationPolicy();
                    policy.setId(POLICY_ID);
                    policy.setPublicEnabled(defaultPublicRegistrationEnabled);
                    policy.setInviteCode(normalizeInviteCode(defaultRegistrationInviteCode));
                    policy.setUpdatedBy("system");
                    return registrationPolicyRepository.save(policy);
                });
    }

    public RegistrationPolicy updatePolicy(boolean publicEnabled, String inviteCode, String updatedBy) {
        RegistrationPolicy policy = getPolicy();
        policy.setPublicEnabled(publicEnabled);
        policy.setInviteCode(normalizeInviteCode(inviteCode));
        policy.setUpdatedBy(updatedBy == null ? "system" : updatedBy);
        return registrationPolicyRepository.save(policy);
    }

    private String normalizeInviteCode(String inviteCode) {
        if (inviteCode == null) {
            return null;
        }
        String trimmed = inviteCode.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
