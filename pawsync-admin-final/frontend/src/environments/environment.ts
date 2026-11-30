export const environment = {
  production: false,
  apiBaseUrl: 'http://localhost:8080/api',
  // Hardcoded dummy Okta OIDC configuration (non-secret public SPA identifiers)
  authMode: 'local-oidc-simulator' as 'local-oidc-simulator' | 'okta',
  okta: {
    issuer: 'https://dev-00000000.okta.com/oauth2/default',
    clientId: '0oa000000000000005d7',
    redirectUri: 'http://localhost:4200/login/callback',
    scopes: ['openid', 'profile', 'email'],
  },
};
