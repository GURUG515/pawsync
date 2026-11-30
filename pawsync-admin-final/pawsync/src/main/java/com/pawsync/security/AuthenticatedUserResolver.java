package com.pawsync.security;

import com.pawsync.api.error.ApiException;
import com.pawsync.domain.entity.TenantEntity;
import com.pawsync.domain.entity.UserEntity;
import com.pawsync.domain.enums.EntityStatus;
import com.pawsync.domain.enums.Role;
import com.pawsync.repository.TenantRepository;
import com.pawsync.repository.UserRepository;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.time.ZoneId;

@Component
public class AuthenticatedUserResolver {

    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;

    public AuthenticatedUserResolver(UserRepository userRepository, TenantRepository tenantRepository) {
        this.userRepository = userRepository;
        this.tenantRepository = tenantRepository;
    }

    public AuthenticatedUser resolve(Jwt jwt) {
        if (jwt == null) {
            throw ApiException.unauthorized("Missing OIDC JWT");
        }
        String subject = jwt.getSubject();
        String email = jwt.getClaimAsString("email");

        UserEntity user = (subject != null ? userRepository.findByOktaSubject(subject) : java.util.Optional.<UserEntity>empty())
                .or(() -> email != null ? userRepository.findByEmailIgnoreCase(email) : java.util.Optional.empty())
                .orElseThrow(() -> ApiException.unauthorized("OIDC user is not provisioned"));

        if (user.getStatus() != EntityStatus.ACTIVE) {
            throw ApiException.unauthorized("User account is inactive");
        }

        TenantEntity tenant = tenantRepository.findById(user.getTenantId())
                .orElseThrow(() -> ApiException.unauthorized("Tenant context missing"));

        return new AuthenticatedUser(
                user.getId(),
                tenant.getId(),
                tenant.getName(),
                ZoneId.of(tenant.getTimezone()),
                user.getRole(),
                user.getEmail(),
                user.getName(),
                user.getOktaSubject()
        );
    }

    public AuthenticatedUser requireAdmin(Jwt jwt) {
        AuthenticatedUser ctx = resolve(jwt);
        if (ctx.role() != Role.TENANT_ADMIN) {
            throw ApiException.forbidden("Requires TENANT_ADMIN role");
        }
        return ctx;
    }
}
