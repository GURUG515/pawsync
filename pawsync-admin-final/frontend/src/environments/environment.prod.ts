export const environment = {
  production: true,
  apiBaseUrl: '/api',
  authMode: 'local-oidc-simulator' as 'local-oidc-simulator' | 'okta',
  okta: {
    issuer: 'https://dev-00000000.okta.com/oauth2/default',
    clientId: '0oa000000000000005d7',
    redirectUri: '/login/callback',
    scopes: ['openid', 'profile', 'email'],
  },
};
