import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import type { UserRole } from '../src/types';

export interface ActiveSession {
  token: string;
  role: UserRole;
  displayName: string;
  createdAt: number;
  expiresAt: number;
}

interface PendingMfaChallenge {
  challengeId: string;
  role: Exclude<UserRole, 'voter'>;
  code: string;
  expiresAt: number;
  attempts: number;
}

const ROLE_LABELS: Record<Exclude<UserRole, 'voter'>, string> = {
  enrollment_officer: 'Enrollment Officer (Registrar)',
  polling_officer: 'Polling Officer (Station Lead)',
  system_admin: 'System Administrator (Infra)',
  election_authority: 'Election Authority (Commission)',
};

const sessions = new Map<string, ActiveSession>();
const mfaChallenges = new Map<string, PendingMfaChallenge>();

const SESSION_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MFA_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function isStaffRole(value: unknown): value is Exclude<UserRole, 'voter'> {
  return (
    value === 'enrollment_officer' ||
    value === 'polling_officer' ||
    value === 'system_admin' ||
    value === 'election_authority'
  );
}

export function createMfaChallenge(role: Exclude<UserRole, 'voter'>): {
  challengeId: string;
  pilotVerificationCode: string;
  expiresAt: string;
  roleLabel: string;
} {
  // Clean expired challenges
  const now = Date.now();
  for (const [id, ch] of mfaChallenges.entries()) {
    if (ch.expiresAt < now) mfaChallenges.delete(id);
  }

  const challengeId = crypto.randomUUID();
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = now + MFA_TTL_MS;

  mfaChallenges.set(challengeId, {
    challengeId,
    role,
    code,
    expiresAt,
    attempts: 0,
  });

  return {
    challengeId,
    pilotVerificationCode: code,
    expiresAt: new Date(expiresAt).toISOString(),
    roleLabel: ROLE_LABELS[role],
  };
}

export function verifyMfaAndCreateSession(
  challengeId: string,
  submittedCode: string
): ActiveSession | { error: string } {
  const challenge = mfaChallenges.get(challengeId);
  if (!challenge) {
    return { error: 'MFA challenge expired or invalid. Please request a new code.' };
  }
  if (Date.now() > challenge.expiresAt) {
    mfaChallenges.delete(challengeId);
    return { error: 'MFA code has expired. Please request a new code.' };
  }

  challenge.attempts += 1;
  if (challenge.attempts > 5) {
    mfaChallenges.delete(challengeId);
    return { error: 'Too many invalid attempts. Please request a new MFA code.' };
  }

  const expected = Buffer.from(challenge.code, 'utf8');
  const received = Buffer.from(submittedCode.trim(), 'utf8');
  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
    return { error: 'Incorrect verification code. Please check the 6-digit code and try again.' };
  }

  mfaChallenges.delete(challengeId);

  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const session: ActiveSession = {
    token,
    role: challenge.role,
    displayName: ROLE_LABELS[challenge.role],
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  sessions.set(token, session);
  return session;
}

export function getSessionFromRequest(req: Request): ActiveSession | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export function revokeSession(req: Request): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return;
  const token = authHeader.slice(7).trim();
  sessions.delete(token);
}

export function requireRole(allowedRoles: Array<Exclude<UserRole, 'voter'>>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const session = getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({
        error: 'Staff authentication required. Please sign in with your authorized role.',
      });
      return;
    }
    if (!allowedRoles.includes(session.role as Exclude<UserRole, 'voter'>)) {
      res.status(403).json({
        error: `Access denied. Role "${session.role}" does not have permission for this database or operation.`,
      });
      return;
    }
    (req as Request & { authSession?: ActiveSession }).authSession = session;
    next();
  };
}
