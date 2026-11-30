package com.pawsync.security;

import com.pawsync.domain.enums.Role;
import java.time.ZoneId;

public record AuthenticatedUser(
        String userId,
        String tenantId,
        String tenantName,
        ZoneId tenantTimezone,
        Role role,
        String email,
        String name,
        String oktaSubject
) {}
