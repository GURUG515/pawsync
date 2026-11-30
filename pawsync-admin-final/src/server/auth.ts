import crypto from 'crypto';
import type Database from 'better-sqlite3';
import type { NextFunction, Request, Response } from 'express';
import * as jose from 'jose';
import { AuthenticatedContext, Role } from '../domain/types';
import { forbidden, unauthorized } from './errors';

export interface OidcProviderConfig {
  mode: 'okta' | 'local-oidc-simulator';
  issuer: string | null;
  clientId: string | null;
}

interface UserRow {
  id: string;
  tenant_id: string;
  okta_subject: string;
  email: string;
  name: string;
  role: Role;
  status: 'ACTIVE' | 'INACTIVE';
  tenant_name: string;
  tenant_timezone: string;
}

export class AuthService {
  private readonly db: Database.Database;
  private readonly oktaIssuer: string | undefined;
  private readonly oktaAudience: string;
  private readonly jwks: ReturnType<typeof jose.createRemoteJWKSet> | null;
  private readonly localSecret: Uint8Array;

  constructor(db: Database.Database) {
    this.db = db;
    this.oktaIssuer = process.env.OKTA_ISSUER?.trim() || undefined;
    this.oktaAudience = process.env.OKTA_AUDIENCE?.trim() || 'api://default';

    if (this.oktaIssuer) {
      const normalized = this.oktaIssuer.replace(/\/$/, '');
      this.jwks = jose.createRemoteJWKSet(new URL(`${normalized}/v1/keys`));
    } else {
      this.jwks = null;
    }

    const envSecret = process.env.JWT_SIGNING_SECRET?.trim();
    const secretBytes = envSecret
      ? Buffer.from(envSecret, 'utf8')
      : crypto.randomBytes(32);
    this.localSecret = new Uint8Array(secretBytes);
  }

  getConfig(): OidcProviderConfig {
    return {
      mode: this.oktaIssuer ? 'okta' : 'local-oidc-simulator',
      issuer: this.oktaIssuer ?? 'https://dev-00000000.okta.com/oauth2/default',
      clientId: process.env.OKTA_CLIENT_ID?.trim() || '0oa000000000000005d7',
    };
  }

  listAvailableOidcAccounts(): Array<{
    oktaSubject: string;
    email: string;
    name: string;
    role: Role;
    tenantName: string;
  }> {
    if (this.oktaIssuer) {
      return [];
    }
    const rows = this.db
      .prepare(
        `SELECT u.okta_subject, u.email, u.name, u.role, t.name AS tenant_name
         FROM users u
         JOIN tenants t ON t.id = u.tenant_id
         WHERE u.status = 'ACTIVE'
         ORDER BY t.name ASC, u.role DESC`
      )
      .all() as Array<{
      okta_subject: string;
      email: string;
      name: string;
      role: Role;
      tenant_name: string;
    }>;

    return rows.map((r) => ({
      oktaSubject: r.okta_subject,
      email: r.email,
      name: r.name,
      role: r.role,
      tenantName: r.tenant_name,
    }));
  }

  /**
   * Simulates an Okta OIDC token issuance for pre-provisioned directory identities
   * when OKTA_ISSUER is not configured in the environment.
   * Notice: NO passwords, NO tenantId parameter accepted from client — tenant context
   * is resolved strictly from the database user directory on every request.
   */
  async issueLocalOidcToken(email: string): Promise<{ accessToken: string; expiresIn: number }> {
    if (this.oktaIssuer) {
      throw forbidden('Local OIDC token issuance is disabled when OKTA_ISSUER is configured');
    }

    const user = this.db
      .prepare(
        `SELECT u.id, u.tenant_id, u.okta_subject, u.email, u.name, u.role, u.status
         FROM users u
         WHERE LOWER(u.email) = LOWER(?) AND u.status = 'ACTIVE'`
      )
      .get(email) as
      | {
          id: string;
          tenant_id: string;
          okta_subject: string;
          email: string;
          name: string;
          role: Role;
          status: string;
        }
      | undefined;

    if (!user) {
      throw unauthorized('Unknown or inactive OIDC directory user');
    }

    const expiresIn = 3600 * 8;
    const accessToken = await new jose.SignJWT({
      sub: user.okta_subject,
      email: user.email,
      name: user.name,
      scp: ['openid', 'profile', 'email'],
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setIssuer('urn:pawsync:local-oidc')
      .setAudience(this.oktaAudience)
      .setIssuedAt()
      .setExpirationTime(`${expiresIn}s`)
      .sign(this.localSecret);

    return { accessToken, expiresIn };
  }

  async verifyBearerToken(token: string): Promise<AuthenticatedContext> {
    let payload: jose.JWTPayload;

    try {
      if (this.oktaIssuer && this.jwks) {
        const verified = await jose.jwtVerify(token, this.jwks, {
          issuer: this.oktaIssuer,
          audience: this.oktaAudience,
        });
        payload = verified.payload;
      } else {
        const verified = await jose.jwtVerify(token, this.localSecret, {
          issuer: 'urn:pawsync:local-oidc',
          audience: this.oktaAudience,
        });
        payload = verified.payload;
      }
    } catch {
      throw unauthorized('Invalid or expired OIDC access token');
    }

    const subject = typeof payload.sub === 'string' ? payload.sub : null;
    const emailClaim = typeof payload.email === 'string' ? payload.email : null;

    if (!subject && !emailClaim) {
      throw unauthorized('Token missing required OIDC subject claim');
    }

    const userRow = (
      subject
        ? this.db
            .prepare(
              `SELECT u.id, u.tenant_id, u.okta_subject, u.email, u.name, u.role, u.status,
                      t.name AS tenant_name, t.timezone AS tenant_timezone
               FROM users u
               JOIN tenants t ON t.id = u.tenant_id
               WHERE u.okta_subject = ?`
            )
            .get(subject)
        : undefined
    ) as UserRow | undefined;

    const resolved =
      userRow ??
      (emailClaim
        ? (this.db
            .prepare(
              `SELECT u.id, u.tenant_id, u.okta_subject, u.email, u.name, u.role, u.status,
                      t.name AS tenant_name, t.timezone AS tenant_timezone
               FROM users u
               JOIN tenants t ON t.id = u.tenant_id
               WHERE LOWER(u.email) = LOWER(?)`
            )
            .get(emailClaim) as UserRow | undefined)
        : undefined);

    if (!resolved || resolved.status !== 'ACTIVE') {
      throw unauthorized('Authenticated OIDC identity is not provisioned or active');
    }

    return {
      userId: resolved.id,
      tenantId: resolved.tenant_id,
      tenantName: resolved.tenant_name,
      tenantTimezone: resolved.tenant_timezone,
      role: resolved.role,
      email: resolved.email,
      name: resolved.name,
      oktaSubject: resolved.okta_subject,
    };
  }
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

export function createAuthMiddleware(authService: AuthService) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const header = req.headers.authorization;
      if (!header || !header.startsWith('Bearer ')) {
        throw unauthorized('Missing Authorization Bearer token');
      }
      const token = header.slice('Bearer '.length).trim();
      if (!token) {
        throw unauthorized('Empty Bearer token');
      }
      req.auth = await authService.verifyBearerToken(token);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(unauthorized());
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      next(forbidden(`Requires role: ${allowedRoles.join(' or ')}`));
      return;
    }
    next();
  };
}
