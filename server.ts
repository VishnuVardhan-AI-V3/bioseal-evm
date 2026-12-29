import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  createMfaChallenge,
  getSessionFromRequest,
  isStaffRole,
  requireRole,
  revokeSession,
  verifyMfaAndCreateSession,
} from './server/auth';
import {
  appendAuditLog,
  clearCustodianApprovals,
  createManualReferral,
  decryptAndComputeTally,
  enrollVoter,
  getAuditLogEntries,
  getBallotsEncryptedOnly,
  getDecryptedVotersForEnrollmentOfficer,
  getPilotCustodianEscrowShares,
  getPublicOverview,
  getReferrals,
  getVoterSummariesForEnrollment,
  identifyVoterByFingerprint,
  initializeElectionData,
  processCastVote,
  resolveReferral,
  setPollingStatus,
  simulateDeviceFailureOrSwap,
  submitCustodianApproval,
  toggleNetworkStatus,
  toggleSimulatedTamper,
  verifyAuditChain,
} from './server/store';
import type { FingerSlot, ReferralCase } from './src/types';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Initialize isolated Voter DB, Ballot DB, Audit Log & Split-Key Vault on boot
initializeElectionData(false);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers (compatible with AI Studio preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // -------------------------------------------------------------------------
  // Public Overview & Election Metadata (Zero PII, Zero Unencrypted Votes)
  // -------------------------------------------------------------------------
  app.get('/api/overview', (_req: Request, res: Response) => {
    try {
      res.json(getPublicOverview());
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // -------------------------------------------------------------------------
  // Staff Authentication (Server-issued one-time MFA + Bearer token in memory)
  // -------------------------------------------------------------------------
  app.post('/api/auth/mfa/request', (req: Request, res: Response) => {
    const role = req.body?.role;
    if (!isStaffRole(role)) {
      res.status(400).json({ error: 'Valid staff role is required.' });
      return;
    }
    const challenge = createMfaChallenge(role);
    appendAuditLog({
      event_type: 'STAFF_MFA_REQUESTED',
      severity: 'info',
      actor_role: role,
      summary: `Issued one-time 6-digit MFA challenge for ${challenge.roleLabel}.`,
    });
    res.json(challenge);
  });

  app.post('/api/auth/mfa/verify', (req: Request, res: Response) => {
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!challengeId || !code) {
      res.status(400).json({ error: 'Challenge ID and 6-digit code are required.' });
      return;
    }
    const result = verifyMfaAndCreateSession(challengeId, code);
    if ('error' in result) {
      res.status(401).json({ error: result.error });
      return;
    }
    appendAuditLog({
      event_type: 'STAFF_SIGN_IN',
      severity: 'info',
      actor_role: result.role,
      summary: `${result.displayName} authenticated via MFA.`,
    });
    res.json({
      token: result.token,
      role: result.role,
      displayName: result.displayName,
      expiresAt: new Date(result.expiresAt).toISOString(),
    });
  });

  app.get('/api/auth/session', (req: Request, res: Response) => {
    const session = getSessionFromRequest(req);
    if (!session) {
      res.json({ session: null });
      return;
    }
    res.json({
      session: {
        role: session.role,
        displayName: session.displayName,
        expiresAt: new Date(session.expiresAt).toISOString(),
      },
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const session = getSessionFromRequest(req);
    if (session) {
      appendAuditLog({
        event_type: 'STAFF_SIGN_OUT',
        severity: 'info',
        actor_role: session.role,
        summary: `${session.displayName} signed out cleanly.`,
      });
    }
    revokeSession(req);
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Voter Kiosk Flow (FR-04..FR-11: Blind 1:N match + Client-encrypted ballot)
  // -------------------------------------------------------------------------
  app.post('/api/vote/identify', (req: Request, res: Response) => {
    const { stationId, fingerSignal, deviceIdOverride, livenessDetected } = req.body ?? {};
    if (typeof stationId !== 'string' || typeof fingerSignal !== 'string') {
      res.status(400).json({ error: 'stationId and fingerSignal are required.' });
      return;
    }
    const result = identifyVoterByFingerprint({
      stationId,
      fingerSignal,
      deviceIdOverride: typeof deviceIdOverride === 'string' ? deviceIdOverride : undefined,
      livenessDetected: typeof livenessDetected === 'boolean' ? livenessDetected : true,
    });
    res.json(result);
  });

  app.post('/api/vote/cast', (req: Request, res: Response) => {
    const {
      stationId,
      encryptedBallotBase64,
      fingerSignal,
      altToken,
      deviceIdOverride,
      livenessDetected,
      simulateInterrupt,
    } = req.body ?? {};

    if (typeof stationId !== 'string' || typeof encryptedBallotBase64 !== 'string') {
      res.status(400).json({ error: 'stationId and encryptedBallotBase64 are required.' });
      return;
    }

    const result = processCastVote({
      stationId,
      encryptedBallotBase64,
      fingerSignal: typeof fingerSignal === 'string' ? fingerSignal : undefined,
      altToken: typeof altToken === 'string' ? altToken : undefined,
      deviceIdOverride: typeof deviceIdOverride === 'string' ? deviceIdOverride : undefined,
      livenessDetected: typeof livenessDetected === 'boolean' ? livenessDetected : true,
      simulateInterrupt: Boolean(simulateInterrupt),
    });

    res.json(result);
  });

  // -------------------------------------------------------------------------
  // Enrollment Officer Routes (Voter DB ONLY — NO access to Ballot DB)
  // -------------------------------------------------------------------------
  app.get(
    '/api/enrollment/voters',
    requireRole(['enrollment_officer']),
    (_req: Request, res: Response) => {
      res.json({ voters: getDecryptedVotersForEnrollmentOfficer() });
    }
  );

  app.post(
    '/api/enrollment/voters',
    requireRole(['enrollment_officer']),
    (req: Request, res: Response) => {
      const { voter_id, name, date_of_birth, address, constituency_id, fingerScans } = req.body ?? {};
      if (
        typeof voter_id !== 'string' ||
        typeof name !== 'string' ||
        typeof date_of_birth !== 'string' ||
        typeof address !== 'string' ||
        typeof constituency_id !== 'string' ||
        !Array.isArray(fingerScans)
      ) {
        res.status(400).json({ error: 'Invalid enrollment payload.' });
        return;
      }

      const validScans = fingerScans
        .filter(
          (f: unknown): f is { fingerSlot: FingerSlot; fingerSignal: string } =>
            typeof f === 'object' &&
            f !== null &&
            typeof (f as Record<string, unknown>).fingerSlot === 'string' &&
            typeof (f as Record<string, unknown>).fingerSignal === 'string' &&
            String((f as Record<string, unknown>).fingerSignal).trim().length >= 3
        );

      const outcome = enrollVoter({
        voter_id,
        name,
        date_of_birth,
        address,
        constituency_id,
        fingerScans: validScans,
      });

      if (!outcome.ok) {
        const status = outcome.code === 'DUPLICATE_FINGERPRINT' || outcome.code === 'DUPLICATE_ID' ? 409 : 400;
        res.status(status).json(outcome);
        return;
      }
      res.status(201).json(outcome);
    }
  );

  // -------------------------------------------------------------------------
  // Polling Officer Routes (Referrals, Alt Tokens, Device Swap — NO ballot choice)
  // -------------------------------------------------------------------------
  app.get(
    '/api/polling/referrals',
    requireRole(['polling_officer']),
    (_req: Request, res: Response) => {
      res.json({ referrals: getReferrals() });
    }
  );

  app.post(
    '/api/polling/referrals',
    requireRole(['polling_officer']),
    (req: Request, res: Response) => {
      const stationId = typeof req.body?.stationId === 'string' ? req.body.stationId : '';
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'damaged_fingerprint';
      const allowedReasons: ReferralCase['reason'][] = [
        'no_match_after_3_attempts',
        'damaged_fingerprint',
        'device_escalation',
      ];
      if (!stationId || !allowedReasons.includes(reason as ReferralCase['reason'])) {
        res.status(400).json({ error: 'Valid stationId and reason required.' });
        return;
      }
      const outcome = createManualReferral(stationId, reason as ReferralCase['reason']);
      if (!outcome.ok) {
        res.status(400).json(outcome);
        return;
      }
      res.status(201).json(outcome);
    }
  );

  app.post(
    '/api/polling/referrals/:id/resolve',
    requireRole(['polling_officer']),
    (req: Request, res: Response) => {
      const action = req.body?.action;
      const note = typeof req.body?.note === 'string' ? req.body.note : '';
      if (action !== 'approve_alt_token' && action !== 'reject') {
        res.status(400).json({ error: 'Invalid resolution action.' });
        return;
      }
      const outcome = resolveReferral(req.params.id, action, note);
      if (!outcome.ok) {
        res.status(400).json(outcome);
        return;
      }
      res.json(outcome);
    }
  );

  app.post(
    '/api/polling/device',
    requireRole(['polling_officer', 'system_admin']),
    (req: Request, res: Response) => {
      const stationId = typeof req.body?.stationId === 'string' ? req.body.stationId : '';
      const action = req.body?.action;
      if (!stationId || (action !== 'fail' && action !== 'swap_standby')) {
        res.status(400).json({ error: 'Valid stationId and action (fail | swap_standby) required.' });
        return;
      }
      const session = getSessionFromRequest(req)!;
      const outcome = simulateDeviceFailureOrSwap(stationId, action, session.role);
      if (!outcome.ok) {
        res.status(400).json(outcome);
        return;
      }
      res.json(outcome);
    }
  );

  // -------------------------------------------------------------------------
  // System Admin Routes (Opaque Encrypted Ballots, Masked Voter DB, Audit Log)
  // CANNOT decrypt ballots!
  // -------------------------------------------------------------------------
  app.get(
    '/api/admin/databases',
    requireRole(['system_admin']),
    (_req: Request, res: Response) => {
      res.json({
        voterDbMasked: getVoterSummariesForEnrollment(),
        ballotDbEncrypted: getBallotsEncryptedOnly(),
        credentialsIsolated: true,
        voterDbEngine: 'AES-256-GCM (data/voter_db/voters.enc.json)',
        ballotDbEngine: 'RSA-OAEP-256 + HMAC-SHA256 (data/ballot_db/ballots.enc.json)',
      });
    }
  );

  app.get(
    '/api/admin/audit',
    requireRole(['system_admin', 'election_authority']),
    (_req: Request, res: Response) => {
      res.json(getAuditLogEntries());
    }
  );

  app.get(
    '/api/admin/audit/verify',
    requireRole(['system_admin', 'election_authority']),
    (_req: Request, res: Response) => {
      res.json(verifyAuditChain());
    }
  );

  app.post(
    '/api/admin/network',
    requireRole(['system_admin']),
    (req: Request, res: Response) => {
      const online = Boolean(req.body?.online);
      const session = getSessionFromRequest(req)!;
      res.json(toggleNetworkStatus(online, session.role));
    }
  );

  app.post(
    '/api/admin/tamper-test',
    requireRole(['system_admin']),
    (req: Request, res: Response) => {
      const enable = Boolean(req.body?.enable);
      res.json(toggleSimulatedTamper(enable));
    }
  );

  // -------------------------------------------------------------------------
  // Election Authority Routes (Polling Control & 2-of-3 Threshold Tally Ceremony)
  // -------------------------------------------------------------------------
  app.post(
    '/api/authority/polling-status',
    requireRole(['election_authority']),
    (req: Request, res: Response) => {
      const status = req.body?.status;
      if (status !== 'open' && status !== 'closed') {
        res.status(400).json({ error: 'status must be "open" or "closed".' });
        return;
      }
      res.json(setPollingStatus(status));
    }
  );

  app.get(
    '/api/authority/custodian-escrow',
    requireRole(['election_authority']),
    (_req: Request, res: Response) => {
      // Controlled pilot escrow helper so evaluators can exercise real 2-of-3 Shamir math
      res.json({ custodians: getPilotCustodianEscrowShares() });
    }
  );

  app.post(
    '/api/authority/custodian-approve',
    requireRole(['election_authority']),
    (req: Request, res: Response) => {
      const custodianId = typeof req.body?.custodianId === 'string' ? req.body.custodianId : '';
      const share = typeof req.body?.share === 'string' ? req.body.share : '';
      const outcome = submitCustodianApproval(custodianId, share);
      if (!outcome.ok) {
        res.status(400).json(outcome);
        return;
      }
      res.json(outcome);
    }
  );

  app.post(
    '/api/authority/custodian-reset',
    requireRole(['election_authority']),
    (_req: Request, res: Response) => {
      res.json(clearCustodianApprovals());
    }
  );

  app.post(
    '/api/authority/decrypt-tally',
    requireRole(['election_authority']),
    (_req: Request, res: Response) => {
      const outcome = decryptAndComputeTally();
      if (!outcome.ok) {
        res.status(400).json(outcome);
        return;
      }
      res.json(outcome);
    }
  );

  app.post(
    '/api/authority/reset-pilot',
    requireRole(['election_authority']),
    (_req: Request, res: Response) => {
      initializeElectionData(true);
      res.json({ ok: true, overview: getPublicOverview() });
    }
  );

  // Explicit 404 for unknown API paths
  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // -------------------------------------------------------------------------
  // Vite Middleware (Dev) or Static Dist (Production)
  // -------------------------------------------------------------------------
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CivicSeal EVM server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
