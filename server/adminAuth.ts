import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { AdminAuthStatus } from '../shared/types.ts';

interface AdminSession {
  token: string;
  createdAt: number;
  expiresAt: number;
}

interface LoginAttemptState {
  count: number;
  resetAt: number;
}

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export class AdminAuthManager {
  // Claimed fallback hash (only used when process.env.ADMIN_PASSCODE is unset)
  private claimedHash: string | null = null;
  private claimedSalt: string | null = null;
  private sessions = new Map<string, AdminSession>();
  private attempts = new Map<string, LoginAttemptState>();

  private getEnvPasscode(): string {
    return (process.env.ADMIN_PASSCODE ?? '').trim();
  }

  public getStatus(): AdminAuthStatus {
    const envCode = this.getEnvPasscode();
    if (envCode.length > 0) {
      return { configured: true, needsSetup: false, source: 'env' };
    }
    if (this.claimedHash && this.claimedSalt) {
      return { configured: true, needsSetup: false, source: 'claimed' };
    }
    return { configured: false, needsSetup: true, source: 'none' };
  }

  private hashPasscode(passcode: string, saltHex: string): Buffer {
    return crypto.scryptSync(passcode, Buffer.from(saltHex, 'hex'), 64);
  }

  private safeEqualStrings(a: string, b: string): boolean {
    const bufA = crypto.createHash('sha256').update(a).digest();
    const bufB = crypto.createHash('sha256').update(b).digest();
    return crypto.timingSafeEqual(bufA, bufB);
  }

  private checkRateLimit(key: string): boolean {
    const now = Date.now();
    const state = this.attempts.get(key);
    if (!state || now > state.resetAt) {
      this.attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
      return true;
    }
    if (state.count >= MAX_ATTEMPTS) {
      return false;
    }
    state.count += 1;
    return true;
  }

  private resetRateLimit(key: string): void {
    this.attempts.delete(key);
  }

  private issueSession(): AdminSession {
    this.pruneExpiredSessions();
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const session: AdminSession = {
      token,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
    };
    this.sessions.set(token, session);
    return session;
  }

  private pruneExpiredSessions(): void {
    const now = Date.now();
    for (const [token, session] of this.sessions.entries()) {
      if (now >= session.expiresAt) {
        this.sessions.delete(token);
      }
    }
  }

  public setupFirstAdmin(passcode: string): { ok: true; session: AdminSession } | { ok: false; status: number; error: string } {
    const status = this.getStatus();
    if (!status.needsSetup) {
      return { ok: false, status: 409, error: 'Admin passcode is already configured.' };
    }
    const clean = passcode.trim();
    if (clean.length < 8 || clean.length > 128) {
      return { ok: false, status: 400, error: 'Passcode must be between 8 and 128 characters.' };
    }
    const saltHex = crypto.randomBytes(16).toString('hex');
    const derived = this.hashPasscode(clean, saltHex);
    this.claimedSalt = saltHex;
    this.claimedHash = derived.toString('hex');
    return { ok: true, session: this.issueSession() };
  }

  public login(passcode: string, clientKey: string): { ok: true; session: AdminSession } | { ok: false; status: number; error: string } {
    if (!this.checkRateLimit(clientKey)) {
      return { ok: false, status: 429, error: 'Too many attempts. Please wait a few minutes and try again.' };
    }
    const status = this.getStatus();
    if (status.needsSetup) {
      return { ok: false, status: 409, error: 'Admin passcode has not been set up yet.' };
    }

    const clean = passcode.trim();
    if (!clean) {
      return { ok: false, status: 400, error: 'Passcode is required.' };
    }

    let valid = false;
    const envCode = this.getEnvPasscode();
    if (envCode.length > 0) {
      valid = this.safeEqualStrings(clean, envCode);
    } else if (this.claimedHash && this.claimedSalt) {
      const derived = this.hashPasscode(clean, this.claimedSalt);
      const stored = Buffer.from(this.claimedHash, 'hex');
      valid = derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
    }

    if (!valid) {
      return { ok: false, status: 401, error: 'Incorrect admin passcode.' };
    }

    this.resetRateLimit(clientKey);
    return { ok: true, session: this.issueSession() };
  }

  public verifyToken(token: string | undefined): boolean {
    if (!token) return false;
    this.pruneExpiredSessions();
    const session = this.sessions.get(token);
    return Boolean(session && Date.now() < session.expiresAt);
  }

  public revokeToken(token: string | undefined): void {
    if (!token) return;
    this.sessions.delete(token);
  }

  public requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;
    if (!this.verifyToken(token)) {
      res.status(401).json({ error: 'Admin session expired or unauthorized.' });
      return;
    }
    next();
  };
}
