import type {
  AuditLogEntry,
  AuthSession,
  BallotRecordPublic,
  CastVoteResponse,
  DecryptedVoterProfile,
  ElectionOverviewResponse,
  FingerSlot,
  PublicVoterSummary,
  ReferralCase,
  TallyResult,
  UserRole,
} from '../types';
import { staticDemo } from './staticDemo';

function isStaticDemo(): boolean {
  return (
    import.meta.env.VITE_STATIC_DEMO === 'true' ||
    (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io'))
  );
}

// In-memory auth token ONLY (never stored in localStorage/sessionStorage per security best practice)
let activeToken: string | null = null;

export function setAuthToken(token: string | null): void {
  activeToken = token;
}

export function getAuthToken(): string | null {
  return activeToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (activeToken) {
    headers.Authorization = `Bearer ${activeToken}`;
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = (data as { error?: string }).error || `Request failed (${res.status})`;
    const err = new Error(errMsg) as Error & { status?: number; payload?: unknown };
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

// ---------------------------------------------------------------------------
// FR-10: Real Client-Side RSA-OAEP-SHA256 Ballot Encryption via Web Crypto API
// Votes are encrypted with fresh randomness BEFORE leaving the local polling kiosk!
// ---------------------------------------------------------------------------

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function encryptBallotLocally(
  partyId: string,
  publicKeyJwk: JsonWebKey
): Promise<{ encryptedBase64: string; nonceHex: string }> {
  const cryptoKey = await window.crypto.subtle.importKey(
    'jwk',
    publicKeyJwk,
    {
      name: 'RSA-OAEP',
      hash: 'SHA-256',
    },
    false,
    ['encrypt']
  );

  // Fresh 128-bit cryptographic randomness ensures two votes for the same party
  // ALWAYS produce completely different ciphertexts (PRD Section 10).
  const nonceBytes = new Uint8Array(16);
  window.crypto.getRandomValues(nonceBytes);
  const nonceHex = Array.from(nonceBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const payload = JSON.stringify({ partyId, nonce: nonceHex });
  const encoded = new TextEncoder().encode(payload);

  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: 'RSA-OAEP' },
    cryptoKey,
    encoded
  );

  return {
    encryptedBase64: bytesToBase64(new Uint8Array(cipherBuffer)),
    nonceHex,
  };
}

// ---------------------------------------------------------------------------
// Typed API Endpoints
// ---------------------------------------------------------------------------

export const api = {
  getOverview: () =>
    isStaticDemo()
      ? staticDemo.getOverview()
      : apiFetch<ElectionOverviewResponse>('/api/overview'),

  requestMfa: (role: Exclude<UserRole, 'voter'>) =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.requestMfa(role))
      : apiFetch<{
          challengeId: string;
          pilotVerificationCode: string;
          expiresAt: string;
          roleLabel: string;
        }>('/api/auth/mfa/request', {
          method: 'POST',
          body: JSON.stringify({ role }),
        }),

  verifyMfa: (challengeId: string, code: string) =>
    isStaticDemo()
      ? Promise.resolve().then(() => staticDemo.verifyMfa(challengeId, code))
      : apiFetch<AuthSession>('/api/auth/mfa/verify', {
          method: 'POST',
          body: JSON.stringify({ challengeId, code }),
        }),

  logout: () =>
    isStaticDemo()
      ? Promise.resolve({ ok: true })
      : apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  identifyVoter: (payload: {
    stationId: string;
    fingerSignal: string;
    deviceIdOverride?: string;
    livenessDetected?: boolean;
  }) =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.identifyVoter(payload))
      : apiFetch<import('../types').IdentifyVoterResponse>('/api/vote/identify', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  castVote: (payload: {
    stationId: string;
    encryptedBallotBase64: string;
    fingerSignal?: string;
    altToken?: string;
    deviceIdOverride?: string;
    livenessDetected?: boolean;
    simulateInterrupt?: boolean;
  }) =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.castVote(payload))
      : apiFetch<CastVoteResponse>('/api/vote/cast', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  getEnrollmentVoters: () =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.getEnrollmentVoters())
      : apiFetch<{ voters: DecryptedVoterProfile[] }>('/api/enrollment/voters'),

  enrollVoter: (payload: {
    voter_id: string;
    name: string;
    date_of_birth: string;
    address: string;
    constituency_id: string;
    fingerScans: Array<{ fingerSlot: FingerSlot; fingerSignal: string }>;
  }) =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.enrollVoter(payload))
      : apiFetch<{ ok: boolean; error?: string; code?: string; duplicateVoterId?: string }>(
          '/api/enrollment/voters',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          }
        ),

  getReferrals: () =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.getReferrals())
      : apiFetch<{ referrals: ReferralCase[] }>('/api/polling/referrals'),

  createManualReferral: (stationId: string, reason: ReferralCase['reason']) =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.createManualReferral(stationId, reason))
      : apiFetch<{ ok: boolean; referral: ReferralCase }>('/api/polling/referrals', {
          method: 'POST',
          body: JSON.stringify({ stationId, reason }),
        }),

  resolveReferral: (id: string, action: 'approve_alt_token' | 'reject', note: string) =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.resolveReferral(id, action, note))
      : apiFetch<{ ok: boolean; issuedAltToken?: string; referral: ReferralCase }>(
          `/api/polling/referrals/${encodeURIComponent(id)}/resolve`,
          {
            method: 'POST',
            body: JSON.stringify({ action, note }),
          }
        ),

  controlDevice: (stationId: string, action: 'fail' | 'swap_standby') =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.controlDevice(stationId, action))
      : apiFetch<{ ok: boolean; message: string }>('/api/polling/device', {
          method: 'POST',
          body: JSON.stringify({ stationId, action }),
        }),

  getAdminDatabases: () =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.getAdminDatabases())
      : apiFetch<{
          voterDbMasked: PublicVoterSummary[];
          ballotDbEncrypted: BallotRecordPublic[];
          credentialsIsolated: boolean;
          voterDbEngine: string;
          ballotDbEngine: string;
        }>('/api/admin/databases'),

  getAuditLog: () =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.getAuditLog())
      : apiFetch<{
          entries: AuditLogEntry[];
          chain: { intact: boolean; brokenAtSeq: number | null; totalEntries: number };
        }>('/api/admin/audit'),

  verifyAuditChain: () =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.verifyAuditChain())
      : apiFetch<{ intact: boolean; brokenAtSeq: number | null; totalEntries: number }>(
          '/api/admin/audit/verify'
        ),

  toggleNetwork: (online: boolean) =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.toggleNetwork(online))
      : apiFetch<{ ok: boolean; networkOnline: boolean }>('/api/admin/network', {
          method: 'POST',
          body: JSON.stringify({ online }),
        }),

  toggleTamperTest: (enable: boolean) =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.toggleTamperTest(enable))
      : apiFetch<{ ok: boolean; message: string; tamperedCount: number }>('/api/admin/tamper-test', {
          method: 'POST',
          body: JSON.stringify({ enable }),
        }),

  setPollingStatus: (status: 'open' | 'closed') =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.setPollingStatus(status))
      : apiFetch<{ ok: boolean; pollingStatus: 'open' | 'closed' }>('/api/authority/polling-status', {
          method: 'POST',
          body: JSON.stringify({ status }),
        }),

  getCustodianEscrow: () =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.getCustodianEscrow())
      : apiFetch<{
          custodians: Array<{
            id: string;
            name: string;
            title: string;
            shareIndex: number;
            shareFingerprint: string;
            shareValue: string;
          }>;
        }>('/api/authority/custodian-escrow'),

  approveCustodianShare: (custodianId: string, share: string) =>
    isStaticDemo()
      ? Promise.resolve().then(() => staticDemo.approveCustodianShare(custodianId, share))
      : apiFetch<{ ok: boolean; approvalsCount: number }>('/api/authority/custodian-approve', {
          method: 'POST',
          body: JSON.stringify({ custodianId, share }),
        }),

  resetCustodianApprovals: () =>
    isStaticDemo()
      ? Promise.resolve(staticDemo.resetCustodianApprovals())
      : apiFetch<{ ok: boolean }>('/api/authority/custodian-reset', { method: 'POST' }),

  decryptTally: () =>
    isStaticDemo()
      ? staticDemo.decryptTally()
      : apiFetch<{ ok: boolean; tally: TallyResult }>('/api/authority/decrypt-tally', {
          method: 'POST',
        }),

  resetPilot: () =>
    isStaticDemo()
      ? staticDemo.resetPilot()
      : apiFetch<{ ok: boolean; overview: ElectionOverviewResponse }>('/api/authority/reset-pilot', {
          method: 'POST',
        }),
};
