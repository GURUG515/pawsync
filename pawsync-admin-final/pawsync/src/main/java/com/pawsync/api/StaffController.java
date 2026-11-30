package com.pawsync.api;

import com.pawsync.domain.enums.EntityStatus;
import com.pawsync.domain.service.AvailabilityCalculator;
import com.pawsync.security.AuthenticatedUser;
import com.pawsync.security.AuthenticatedUserResolver;
import com.pawsync.service.PlatformApplicationService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class StaffController {

    private final AuthenticatedUserResolver userResolver;
    private final PlatformApplicationService appService;

    public StaffController(AuthenticatedUserResolver userResolver, PlatformApplicationService appService) {
        this.userResolver = userResolver;
        this.appService = appService;
    }

    public record StaffUpsertRequest(
            String name,
            String email,
            String phone,
            String roleTitle,
            EntityStatus status,
            List<String> assignedServiceIds
    ) {}

    public record ReplaceAvailabilityRequest(List<AvailabilityCalculator.WindowInput> windows) {}

    @GetMapping("/staff")
    public Map<String, Object> list(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("items", appService.listStaff(userResolver.resolve(jwt)));
    }

    @GetMapping("/staff/{id}")
    public PlatformApplicationService.StaffDto getById(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return appService.getStaffById(userResolver.resolve(jwt), id);
    }

    @PostMapping("/staff")
    @ResponseStatus(HttpStatus.CREATED)
    public PlatformApplicationService.StaffDto create(@AuthenticationPrincipal Jwt jwt, @RequestBody StaffUpsertRequest req) {
        AuthenticatedUser ctx = userResolver.requireAdmin(jwt);
        return appService.createStaff(ctx, req.name(), req.email(), req.phone(), req.roleTitle(), req.status(), req.assignedServiceIds());
    }

    @PutMapping("/staff/{id}")
    public PlatformApplicationService.StaffDto update(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String id,
            @RequestBody StaffUpsertRequest req
    ) {
        AuthenticatedUser ctx = userResolver.requireAdmin(jwt);
        return appService.updateStaff(ctx, id, req.name(), req.email(), req.phone(), req.roleTitle(), req.status(), req.assignedServiceIds());
    }

    @GetMapping("/availability")
    public Map<String, Object> listAllAvailability(@AuthenticationPrincipal Jwt jwt) {
        return Map.of("items", appService.listAllAvailability(userResolver.resolve(jwt)));
    }

    @GetMapping("/staff/{id}/availability")
    public Map<String, Object> getAvailability(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        return Map.of("items", appService.getStaffAvailability(userResolver.resolve(jwt), id));
    }

    @PutMapping("/staff/{id}/availability")
    public Map<String, Object> replaceAvailability(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable String id,
            @RequestBody ReplaceAvailabilityRequest req
    ) {
        return Map.of("items", appService.replaceStaffAvailability(userResolver.requireAdmin(jwt), id, req.windows()));
    }
}
