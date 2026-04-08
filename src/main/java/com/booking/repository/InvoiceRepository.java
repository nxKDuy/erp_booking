package com.booking.repository;

import com.booking.entity.Invoice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface InvoiceRepository extends JpaRepository<Invoice, UUID> {

    @Query("SELECT i FROM Invoice i WHERE i.booking.id = :bookingId")
    Optional<Invoice> findByBookingId(UUID bookingId);

    List<Invoice> findAllByOrderByCreatedAtDesc();

    List<Invoice> findByStatusOrderByCreatedAtDesc(String status);

    @Query("SELECT COUNT(i) > 0 FROM Invoice i WHERE i.booking.id = :bookingId")
    boolean existsByBookingId(UUID bookingId);

    @Query("SELECT i FROM Invoice i WHERE i.invoiceNumber = :number")
    Optional<Invoice> findByInvoiceNumber(String number);
}
