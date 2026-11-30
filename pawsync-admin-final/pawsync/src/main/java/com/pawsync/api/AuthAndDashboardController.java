package com.pawsync.api;

import com.pawsync.domain.entity.TenantEntity;
import com.pawsync.domain.enums.EntityStatus;
import com.pawsync.repository.TenantRepository;
import com.pawsync.repository.UserRepository;
import com.pawsync.security.AuthProperties;
import com.pawsync.security.AuthenticatedUser;
import com.pawsync.security.AuthenticatedUserResolver;
import com.pawsync.security.JwtTokenService;
import com.pawsync.service.PlatformApplicationService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api")
public class AuthAndDashboardController {

    private final AuthProperties authProperties;
    private final JwtTokenService tokenService;
    private final AuthenticatedUserResolver userResolver;
    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final PlatformApplicationService appService;

    public AuthAndDashboardController(
            AuthProperties authProperties,
            JwtTokenService tokenService,
            AuthenticatedUserResolver userResolver,
            UserRepository userRepository,
            TenantRepository tenantRepository,
            PlatformApplicationService appService
    ) {
        this.authProperties = authProperties;
        this.tokenService = tokenService;
        this.userResolver = userResolver;
        this.userRepository = userRepository;
        this.tenantRepository = tenantRepository;
        this.appService = appService;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        return Map.of("status", "ok");
    }

    @GetMapping("/auth/oidc/config")
    public Map<String, Object> oidcConfig() {
        Map<String, String> tenantNames = tenantRepository.findAll().stream()
                .collect(Collectors.toMap(TenantEntity::getId, TenantEntity::getName));

        List<Map<String, Object>> accounts = "okta".equalsIgnoreCase(authProperties.getMode())
                ? List.of()
                : userRepository.findByStatusOrderByEmailAsc(EntityStatus.ACTIVE).stream()
                    .map(u -> Map.<String, Object>of(
                            "oktaSubject", u.getOktaSubject(),
                            "email", u.getEmail(),
                            "name", u.getName(),
                            "role", u.getRole().name(),
                            "tenantName", tenantNames.getOrDefault(u.getTenantId(), u.getTenantId())
                    ))
                    .toList();

        return Map.of(
                "mode", authProperties.getMode(),
                "issuer", authProperties.getOkta().getIssuer(),
                "clientId", authProperties.getOkta().getClientId(),
                "accounts", accounts
        );
    }

    public record TokenRequest(String email) {}

    @PostMapping("/auth/oidc/token")
    public JwtTokenService.TokenResponse issueToken(@RequestBody TokenRequest req) {
        return tokenService.issueLocalOidcToken(req.email());
    }

    @GetMapping("/me")
    public Map<String, Object> me(@AuthenticationPrincipal Jwt jwt) {
        AuthenticatedUser ctx = userResolver.resolve(jwt);
        return Map.of(
                "userId", ctx.userId(),
                "tenantId", ctx.tenantId(),
                "tenantName", ctx.tenantName(),
                "tenantTimezone", ctx.tenantTimezone().getId(),
                "role", ctx.role().name(),
                "email", ctx.email(),
                "name", ctx.name(),
                "oktaSubject", ctx.oktaSubject()
        );
    }

    @GetMapping("/dashboard")
    public Map<String, Object> dashboard(@AuthenticationPrincipal Jwt jwt) {
        return appService.getDashboardSummary(userResolver.resolve(jwt));
    }
}
