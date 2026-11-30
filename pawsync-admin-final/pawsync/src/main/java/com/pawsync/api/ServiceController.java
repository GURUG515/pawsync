package com.pawsync.api;

import com.pawsync.domain.enums.EntityStatus;
import com.pawsync.security.AuthenticatedUser;
import com.pawsync.security.AuthenticatedUserResolver;
import com.pawsync.service.PlatformApplicationService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/services")
public class ServiceController {

    private final AuthenticatedUserResolver userResolver;
    private final PlatformApplicationService appService;

    public ServiceController(AuthenticatedUserResolver userResolver, PlatformApplicationService appService) {
        this.userResolver = userResolver;
        this.appService = appService;
    }

    public record ServiceUpsertRequest(
            String name,
            String description,
            String category,
            Integer durationMinutes,
            BigDecimal price,
            EntityStatus status,
            List<String> assignedStaffIds
    ) {}

    @GetMapping
    public Map<String, Object> list(@AuthenticationPrincipal Jwt jwt) {
        AuthenticatedUser ctx = userResolver.resolve(jwt);
        return Map.of("items", appService.listServices(ctx));
    }

    @GetMapping("/{id}")
    public PlatformApplicationService.ServiceDto getById(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return appService.getServiceById(userResolver.resolve(jwt), id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PlatformApplicationService.ServiceDto create(@AuthenticationPrincipal Jwt jwt, @RequestBody ServiceUpsertRequest req) {
        AuthenticatedUser ctx = userResolver.requireAdmin(jwt);
        return appService.createService(
                ctx,
                req.name(),
                req.description(),
                req.category(),
                req.durationMinutes() != null ? req.durationMinutes() : 0,
                req.price(),
                req.status(),
                req.assignedStaffIds()
        );
    }

    @PutMapping("/{id}")
    public PlatformApplicationService.ServiceDto update(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String id,
            @RequestBody ServiceUpsertRequest req
    ) {
        AuthenticatedUser ctx = userResolver.requireAdmin(jwt);
        return appService.updateService(
                ctx,
                id,
                req.name(),
                req.description(),
                req.category(),
                req.durationMinutes(),
                req.price(),
                req.status(),
                req.assignedStaffIds()
        );
    }

    @DeleteMapping("/{id}")
    public PlatformApplicationService.ServiceDto deactivate(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return appService.deactivateService(userResolver.requireAdmin(jwt), id);
    }

    @PostMapping("/{serviceId}/staff/{staffId}")
    public Map<String, String> assignStaff(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String serviceId,
            @PathVariable String staffId
    ) {
        appService.assignStaffToService(userResolver.requireAdmin(jwt), serviceId, staffId);
        return Map.of("serviceId", serviceId, "staffId", staffId);
    }

    @DeleteMapping("/{serviceId}/staff/{staffId}")
    public Map<String, Boolean> removeStaff(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String serviceId,
            @PathVariable String staffId
    ) {
        appService.removeStaffFromService(userResolver.requireAdmin(jwt), serviceId, staffId);
        return Map.of("removed", true);
    }

    @GetMapping("/{serviceId}/available-staff")
    public Map<String, Object> availableStaff(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String serviceId,
            @RequestParam Instant startAt
    ) {
        AuthenticatedUser ctx = userResolver.resolve(jwt);
        PlatformApplicationService.ServiceDto svc = appService.getServiceById(ctx, serviceId);
        List<PlatformApplicationService.StaffDto> eligible = appService.getEligibleStaffForSlot(ctx, serviceId, startAt);
        return Map.of(
                "service", svc,
                "startAt", startAt,
                "endAt", startAt.plusSeconds(svc.durationMinutes() * 60L),
                "eligibleStaff", eligible
        );
    }
}
