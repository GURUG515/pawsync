package com.pawsync.security;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.pawsync.api.error.ApiException;
import com.pawsync.domain.entity.UserEntity;
import com.pawsync.domain.enums.EntityStatus;
import com.pawsync.repository.UserRepository;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Date;
import java.util.List;

@Service
public class JwtTokenService {

    private final com.pawsync.security.AuthProperties props;
    private final UserRepository userRepository;
    private final SecretKey signingKey;

    public JwtTokenService(com.pawsync.security.AuthProperties props, UserRepository userRepository) {
        this.props = props;
        this.userRepository = userRepository;
        byte[] secretBytes;
        if (props.getJwtSigningSecret() != null && props.getJwtSigningSecret().length() >= 32) {
            secretBytes = props.getJwtSigningSecret().getBytes(StandardCharsets.UTF_8);
        } else {
            secretBytes = new byte[32];
            new SecureRandom().nextBytes(secretBytes);
        }
        this.signingKey = new SecretKeySpec(secretBytes, "HmacSHA256");
    }

    public SecretKey getSigningKey() {
        return signingKey;
    }

    public record TokenResponse(String accessToken, long expiresIn) {}

    public TokenResponse issueLocalOidcToken(String email) {
        if ("okta".equalsIgnoreCase(props.getMode())) {
            throw ApiException.forbidden("Local OIDC simulator is disabled when AUTH_MODE=okta");
        }
        UserEntity user = userRepository.findByEmailIgnoreCase(email)
                .filter(u -> u.getStatus() == EntityStatus.ACTIVE)
                .orElseThrow(() -> ApiException.unauthorized("Unknown or inactive OIDC directory user"));

        long expiresIn = 8 * 3600L;
        Instant now = Instant.now();

        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(user.getOktaSubject())
                .issuer("urn:pawsync:local-oidc")
                .audience(props.getOkta().getAudience())
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plusSeconds(expiresIn)))
                .claim("email", user.getEmail())
                .claim("name", user.getName())
                .claim("scp", List.of("openid", "profile", "email"))
                .build();

        try {
            SignedJWT signedJWT = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
            signedJWT.sign(new MACSigner(signingKey));
            return new TokenResponse(signedJWT.serialize(), expiresIn);
        } catch (JOSEException e) {
            throw new IllegalStateException("Failed to sign local OIDC JWT", e);
        }
    }
}
