package com.pawsync.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "pawsync.auth")
public class AuthProperties {
    private String mode = "local-oidc-simulator";
    private String jwtSigningSecret = "";
    private Okta okta = new Okta();

    public String getMode() { return mode; }
    public void setMode(String mode) { this.mode = mode; }
    public String getJwtSigningSecret() { return jwtSigningSecret; }
    public void setJwtSigningSecret(String jwtSigningSecret) { this.jwtSigningSecret = jwtSigningSecret; }
    public Okta getOkta() { return okta; }
    public void setOkta(Okta okta) { this.okta = okta; }

    public static class Okta {
        private String issuer;
        private String audience = "api://default";
        private String clientId;

        public String getIssuer() { return issuer; }
        public void setIssuer(String issuer) { this.issuer = issuer; }
        public String getAudience() { return audience; }
        public void setAudience(String audience) { this.audience = audience; }
        public String getClientId() { return clientId; }
        public void setClientId(String clientId) { this.clientId = clientId; }
    }
}
