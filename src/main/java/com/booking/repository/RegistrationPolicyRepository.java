package com.booking.repository;

import com.booking.entity.RegistrationPolicy;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface RegistrationPolicyRepository extends JpaRepository<RegistrationPolicy, Long> {
}
