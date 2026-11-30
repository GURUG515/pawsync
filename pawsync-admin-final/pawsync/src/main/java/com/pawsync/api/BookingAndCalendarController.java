package com.pawsync.api;

import com.pawsync.domain.enums.BookingStatus;
import com.pawsync.security.AuthenticatedUser;
import com.pawsync.security.AuthenticatedUserResolver;
import com.pawsync.service.PlatformApplicationService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class BookingAndCalendarController {

    private final AuthenticatedUserResolver userResolver;
    private final PlatformApplicationService appService;

    public BookingAndCalendarController(AuthenticatedUserResolver userResolver, PlatformApplicationService appService) {
        this.userResolver = userResolver;
        this.appService = appService;
    }

    public record CreateBookingRequest(
            String serviceId,
            String staffId,
            Instant startAt,
            String customerName,
            String customerPhone,
            String petName,
            String petBreed,
            String notes
    ) {}

    public record CancelBookingRequest(String reason) {}

    @GetMapping("/calendar/slots")
    public Map<String, Object> calendarSlots(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam LocalDate startDate,
            @RequestParam(defaultValue = "7") int days,
            @RequestParam String serviceId,
            @RequestParam(required = false) String staffId
    ) {
        return appService.getCalendarSlots(userResolver.resolve(jwt), startDate, days, serviceId, staffId);
    }

    @GetMapping("/bookings")
    public Map<String, Object> listBookings(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @RequestParam(required = false) String serviceId,
            @RequestParam(required = false) String staffId,
            @RequestParam(required = false) BookingStatus status
    ) {
        return Map.of("items", appService.listBookings(userResolver.resolve(jwt), from, to, serviceId, staffId, status));
    }

    @GetMapping("/bookings/{id}")
    public PlatformApplicationService.BookingDto getBooking(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return appService.getBookingById(userResolver.resolve(jwt), id);
    }

    @PostMapping("/bookings")
    @ResponseStatus(HttpStatus.CREATED)
    public PlatformApplicationService.BookingDto createBooking(
            @AuthenticationPrincipal Jwt jwt,
            @RequestBody CreateBookingRequest req
    ) {
        AuthenticatedUser ctx = userResolver.resolve(jwt);
        return appService.createBooking(
                ctx,
                req.serviceId(),
                req.staffId(),
                req.startAt(),
                req.customerName(),
                req.customerPhone(),
                req.petName(),
                req.petBreed(),
                req.notes()
        );
    }

    @PostMapping("/bookings/{id}/cancel")
    public PlatformApplicationService.BookingDto cancelBooking(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String id,
            @RequestBody(required = false) CancelBookingRequest req
    ) {
        return appService.cancelBooking(userResolver.resolve(jwt), id, req != null ? req.reason() : null);
    }

    @PostMapping("/bookings/{id}/complete")
    public PlatformApplicationService.BookingDto completeBooking(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String id
    ) {
        return appService.completeBooking(userResolver.resolve(jwt), id);
    }
}
