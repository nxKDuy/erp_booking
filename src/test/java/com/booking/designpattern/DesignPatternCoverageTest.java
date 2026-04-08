package com.booking.designpattern;

import com.booking.dto.BookingRequest;
import com.booking.dto.RegisterRequest;
import com.booking.entity.Booking;
import com.booking.entity.Resource;
import com.booking.entity.Role;
import com.booking.entity.User;
import com.booking.event.observer.RegistrationObserver;
import com.booking.repository.RoleRepository;
import com.booking.repository.UserRepository;
import com.booking.service.BookingFacadeService;
import com.booking.service.BookingService;
import com.booking.service.RegistrationService;
import com.booking.service.availability.AbstractAvailabilityStrategy;
import com.booking.service.availability.AvailabilityCheckResult;
import com.booking.service.command.BookingCommand;
import com.booking.service.command.BookingCommandExecutor;
import com.booking.service.factory.BookingFactory;
import com.booking.service.factory.BookingFactoryProvider;
import com.booking.service.payment.VnpayCallbackAdapter;
import com.booking.service.payment.VnpayCallbackData;
import com.booking.service.pricing.PricingService;
import com.booking.service.pricing.PricingStrategy;
import com.booking.service.pricing.decorator.PriceDecorator;
import com.booking.service.pricing.decorator.ServiceFeeDecorator;
import com.booking.service.pricing.decorator.VATDecorator;
import com.booking.service.pricing.decorator.resolver.DecoratorResolverChain;
import com.booking.service.pricing.decorator.resolver.ServiceFeeDecoratorResolver;
import com.booking.service.pricing.decorator.resolver.VatDecoratorResolver;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class DesignPatternCoverageTest {

    @Test
    void strategyPattern_pricingServiceSelectsStrategyByCode() {
        PricingStrategy hourly = mock(PricingStrategy.class);
        PricingService pricingService = new PricingService(Map.of("HOURLY", hourly));

        PricingStrategy selected = pricingService.getStrategy("hourly");

        assertSame(hourly, selected);
    }

    @Test
    void factoryMethodPattern_providerReturnsCorrectFactory() {
        BookingFactory hourlyFactory = mock(BookingFactory.class);
        BookingFactoryProvider provider = new BookingFactoryProvider(Map.of("HOURLY_FACTORY", hourlyFactory));

        BookingFactory selected = provider.getFactory("hourly");

        assertSame(hourlyFactory, selected);
    }

    @Test
    void observerPattern_registrationServiceNotifiesObserversAfterRegister() {
        UserRepository userRepository = mock(UserRepository.class);
        RoleRepository roleRepository = mock(RoleRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        RegistrationObserver observer = mock(RegistrationObserver.class);

        when(userRepository.existsByUsername("new_user")).thenReturn(false);
        // Không cần mock existsByEmail — kiểm tra email đã bị loại khỏi RegisterService
        // (mỗi lần đăng ký tạo tenant UUID mới, email không thể trùng trong cùng tenant)
        when(roleRepository.findByName("ROLE_ADMIN")).thenReturn(Optional.of(new Role("ROLE_ADMIN")));
        when(passwordEncoder.encode("secret123")).thenReturn("encoded-secret123");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(observer.getObserverName()).thenReturn("TestObserver");

        RegistrationService service = new RegistrationService();
        ReflectionTestUtils.setField(service, "userRepository", userRepository);
        ReflectionTestUtils.setField(service, "roleRepository", roleRepository);
        ReflectionTestUtils.setField(service, "passwordEncoder", passwordEncoder);
        ReflectionTestUtils.setField(service, "observers", List.of(observer));

        RegisterRequest request = new RegisterRequest();
        request.setUsername("new_user");
        request.setPassword("secret123");
        request.setConfirmPassword("secret123");
        request.setEmail("new_user@mail.com");

        User result = service.register(request);

        assertEquals("new_user", result.getUsername());
        verify(observer, times(1)).onUserRegistered(any());
    }

    @Test
    void decoratorPattern_vatDecoratorAddsTax() {
        VATDecorator vatDecorator = new VATDecorator(new BigDecimal("0.10"));

        BigDecimal result = vatDecorator.decorate(new BigDecimal("100000"));

        assertEquals(new BigDecimal("110000.00"), result);
    }

    @Test
    void compositePattern_comboCalculatesRecursivePriceWithDiscount() {
        com.booking.service.composite.ComboComponent combo = new com.booking.service.composite.ComboComponent("Combo A",
                "Test", 10);
        combo.add(new com.booking.service.composite.ServiceItem("Item 1", new BigDecimal("100000")));
        combo.add(new com.booking.service.composite.ServiceItem("Item 2", new BigDecimal("50000")));

        BigDecimal result = combo.calculatePrice();

        assertEquals(new BigDecimal("135000.00"), result);
        assertTrue(combo.isComposite());
    }

    @Test
    void adapterPattern_vnpayCallbackAdapterMapsExternalPayloadToInternalModel() {
        VnpayCallbackAdapter adapter = new VnpayCallbackAdapter();

        VnpayCallbackData data = adapter.adapt(Map.of(
                "vnp_TxnRef", "TXN-001",
                "vnp_ResponseCode", "00",
                "vnp_TransactionStatus", "00",
                "vnp_TransactionNo", "VN123",
                "vnp_Amount", "2500000",
                "vnp_SecureHash", "abc123"));

        assertEquals("TXN-001", data.getTxnRef());
        assertEquals(2500000L, data.getAmount());
        assertEquals("00", data.getResponseCode());
    }

    @Test
    void templateMethodPattern_abstractAvailabilityStrategyRunsCommonValidation() {
        class TestStrategy extends AbstractAvailabilityStrategy {
            boolean doCheckCalled = false;

            @Override
            public String getCode() {
                return "TEST";
            }

            @Override
            protected AvailabilityCheckResult doCheck(Resource resource, LocalDateTime startTime,
                    LocalDateTime endTime) {
                doCheckCalled = true;
                return new AvailabilityCheckResult(true, getCode(), "OK", 0, 1);
            }
        }

        TestStrategy strategy = new TestStrategy();
        AvailabilityCheckResult invalid = strategy.check(null, LocalDateTime.now(), LocalDateTime.now().plusHours(1));
        assertFalse(invalid.isAvailable());
        assertFalse(strategy.doCheckCalled);

        Resource resource = new Resource();
        resource.setName("R1");
        AvailabilityCheckResult valid = strategy.check(resource, LocalDateTime.now(), LocalDateTime.now().plusHours(2));
        assertTrue(valid.isAvailable());
        assertTrue(strategy.doCheckCalled);
    }

    @Test
    void chainOfResponsibilityPattern_resolvesDecoratorsByTokenChain() {
        VATDecorator vatDecorator = new VATDecorator();
        ServiceFeeDecorator serviceFeeDecorator = new ServiceFeeDecorator();

        DecoratorResolverChain chain = new DecoratorResolverChain(List.of(
                new VatDecoratorResolver(vatDecorator),
                new ServiceFeeDecoratorResolver(serviceFeeDecorator)));

        List<PriceDecorator> decorators = chain.resolveAll(List.of("VAT", "ServiceFee", "UNKNOWN"));

        assertEquals(2, decorators.size());
        assertEquals("VAT 10%", decorators.get(0).getDescription());
    }

    @Test
    void facadePattern_bookingFacadeOrchestratesDecoratorResolutionAndDelegation() {
        BookingService bookingService = mock(BookingService.class);
        VATDecorator vatDecorator = new VATDecorator();
        DecoratorResolverChain resolverChain = mock(DecoratorResolverChain.class);

        BookingRequest request = new BookingRequest();
        request.setDecorators(List.of("VAT"));

        List<PriceDecorator> resolved = List.of(vatDecorator);
        when(resolverChain.resolveAll(eq(List.of("VAT")))).thenReturn(resolved);

        Booking expectedBooking = new Booking();
        expectedBooking.setId(UUID.randomUUID());
        when(bookingService.createBooking(eq(request), eq(resolved))).thenReturn(expectedBooking);

        // Constructor hiện tại chỉ nhận 2 tham số sau khi bỏ auto-apply mặc định
        BookingFacadeService facade = new BookingFacadeService(bookingService, resolverChain);
        Booking result = facade.createBooking(request);

        assertSame(expectedBooking, result);
        verify(resolverChain, times(1)).resolveAll(eq(List.of("VAT")));
        verify(bookingService, times(1)).createBooking(eq(request), eq(resolved));
    }

    @Test
    void facadePattern_bookingFacadeRespectsEmptyDecoratorList() {
        // Khi user không chọn phụ phí (list rỗng), Facade KHÔNG được tự động thêm fee
        BookingService bookingService = mock(BookingService.class);
        DecoratorResolverChain resolverChain = mock(DecoratorResolverChain.class);

        BookingRequest request = new BookingRequest();
        request.setDecorators(List.of());   // user chọn không phụ phí

        Booking expectedBooking = new Booking();
        expectedBooking.setId(UUID.randomUUID());
        when(bookingService.createBooking(eq(request), eq(List.of()))).thenReturn(expectedBooking);

        BookingFacadeService facade = new BookingFacadeService(bookingService, resolverChain);
        Booking result = facade.createBooking(request);

        assertSame(expectedBooking, result);
        // resolverChain.resolveAll KHÔNG được gọi khi list rỗng
        verify(resolverChain, never()).resolveAll(any());
        verify(bookingService, times(1)).createBooking(eq(request), eq(List.of()));
    }

    @Test
    void commandPattern_executorDispatchesToConcreteCommandByCode() {
        BookingCommand confirm = mock(BookingCommand.class);
        BookingCommand cancel = mock(BookingCommand.class);
        UUID bookingId = UUID.randomUUID();

        when(confirm.getCode()).thenReturn("CONFIRM");
        when(cancel.getCode()).thenReturn("CANCEL");

        Booking booking = new Booking();
        booking.setId(bookingId);
        when(confirm.execute(eq(bookingId), any())).thenReturn(booking);

        BookingCommandExecutor executor = new BookingCommandExecutor(List.of(confirm, cancel));
        Booking result = executor.execute("confirm", bookingId, "ok");

        assertEquals(bookingId, result.getId());
        ArgumentCaptor<String> reasonCaptor = ArgumentCaptor.forClass(String.class);
        verify(confirm, times(1)).execute(eq(bookingId), reasonCaptor.capture());
        assertEquals("ok", reasonCaptor.getValue());
    }
}
