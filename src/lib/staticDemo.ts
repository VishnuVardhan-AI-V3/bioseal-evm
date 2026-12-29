import type {
  AuditLogEntry,
  AuthSession,
  BallotRecordPublic,
  BiometricDevice,
  CastVoteResponse,
  Constituency,
  DecryptedVoterProfile,
  ElectionOverviewResponse,
  FingerSlot,
  IdentifyVoterResponse,
  PartyOption,
  PollingStation,
  PublicVoterSummary,
  ReferralCase,
  SampleFingerFixture,
  TallyResult,
  UserRole,
} from '../types';

type StaffRole = Exclude<UserRole, 'voter'>;

const ROLE_LABELS: Record<StaffRole, string> = {
  enrollment_officer: 'Enrollment Officer',
  polling_officer: 'Polling Officer',
  system_admin: 'System Admin',
  election_authority: 'Election Authority',
};

interface DemoVoter extends DecryptedVoterProfile {
  fingerSignals: Record<string, string>;
}

interface DemoBallot {
  ballot_id: string;
  constituency_id: string;
  encrypted_vote: string;
  integrity_code: string;
  encryption_scheme: string;
  tampered?: boolean;
}

const CONSTITUENCIES: Constituency[] = [
  {
    id: 'CONST-MAIN',
    name: 'Unified Polling Booth — All Voters',
    code: 'B01',
    region: 'Central Zone',
    stationIds: ['STN-B01'],
  },
];

const PARTIES: PartyOption[] = [
  {
    id: 'PTY-CANOPY',
    code: 'A',
    shortName: 'Canopy Alliance',
    color: '#1B4332',
    symbol: 'leaf',
    name: {
      en: 'Canopy Civic Alliance',
      hi: 'कैनोपी नागरिक गठबंधन',
      te: 'కానోపీ పౌర కూటమి',
    },
    manifestoLine: {
      en: 'Environmental stewardship & local water security',
      hi: 'पर्यावरण संरक्षण एवं स्थानीय जल सुरक्षा',
      te: 'పర్యావరణ పరిరక్షణ & స్థానిక నీటి భద్రత',
    },
  },
  {
    id: 'PTY-BRIDGE',
    code: 'B',
    shortName: 'Civic Bridge',
    color: '#2C4A5E',
    symbol: 'bridge',
    name: {
      en: 'Civic Bridge Party',
      hi: 'सिविक ब्रिज पार्टी',
      te: 'సివిక్ బ్రిడ్జ్ పార్టీ',
    },
    manifestoLine: {
      en: 'Public transit, clinics & rural connectivity',
      hi: 'सार्वजनिक परिवहन, स्वास्थ्य एवं ग्रामीण संपर्क',
      te: 'ప్రజా రవాణా, వైద్యం & గ్రామీణ అనుసంధానం',
    },
  },
  {
    id: 'PTY-BEACON',
    code: 'C',
    shortName: 'Commons Beacon',
    color: '#8F5B12',
    symbol: 'beacon',
    name: {
      en: 'Commons Beacon Front',
      hi: 'कॉमन्स बीकन मोर्चा',
      te: 'కామన్స్ బీకన్ ఫ్రంట్',
    },
    manifestoLine: {
      en: 'Transparent budgets & public school investment',
      hi: 'पारदर्शी बजट एवं सार्वजनिक विद्यालय सुधार',
      te: 'పారదర్శక బడ్జెట్ & ప్రభుత్వ పాఠశాలల అభివృద్ధి',
    },
  },
  {
    id: 'PTY-WHEEL',
    code: 'D',
    shortName: 'Guild & Progress',
    color: '#5B4636',
    symbol: 'wheel',
    name: {
      en: 'Artisan & Progress Party',
      hi: 'कारीगर एवं प्रगति दल',
      te: 'కార్మిక & ప్రగతి పార్టీ',
    },
    manifestoLine: {
      en: 'Small enterprise credit & skilled employment',
      hi: 'लघु उद्योग ऋण एवं कौशल रोजगार',
      te: 'చిన్న వ్యాపార రుణాలు & నైపుణ్య ఉపాధి',
    },
  },
  {
    id: 'PTY-LAMP',
    code: 'E',
    shortName: 'Heritage Forum',
    color: '#6E3B3B',
    symbol: 'lamp',
    name: {
      en: 'Citizens Heritage Forum',
      hi: 'नागरिक विरासत मंच',
      te: 'పౌర వారసత్వ వేదిక',
    },
    manifestoLine: {
      en: 'Civic libraries, elder care & neighborhood safety',
      hi: 'नागरिक पुस्तकालय, वरिष्ठ देखभाल एवं सुरक्षा',
      te: 'పౌర గ్రంథాలయాలు, వృద్ధుల సంరక్షణ & భద్రత',
    },
  },
  {
    id: 'PTY-NOTA',
    code: 'F',
    shortName: 'NOTA',
    color: '#535D57',
    symbol: 'nota',
    name: {
      en: 'None of the Above (NOTA)',
      hi: 'उपरोक्त में से कोई नहीं (नोटा)',
      te: 'పైవేవీ కావు (నోటా)',
    },
    manifestoLine: {
      en: 'Formal abstention recorded anonymously',
      hi: 'गुमनाम रूप से औपचारिक असहमति दर्ज करें',
      te: 'గోప్యంగా తటస్థ ఓటు నమోదు చేయండి',
    },
  },
];

const CUSTODIANS_BASE = [
  {
    id: 'CUST-1',
    name: 'Justice Meera Rao',
    title: 'Chief Electoral Commissioner',
    shareIndex: 1,
    shareFingerprint: 'SHAMIR-1-9F4A',
    shareValue: 'DEMO-SHARE-1-CEC-9F4A',
  },
  {
    id: 'CUST-2',
    name: 'Dr. Arvind Kulkarni',
    title: 'Independent Cryptographic Auditor',
    shareIndex: 2,
    shareFingerprint: 'SHAMIR-2-3C8E',
    shareValue: 'DEMO-SHARE-2-AUD-3C8E',
  },
  {
    id: 'CUST-3',
    name: 'Ananya Deshmukh',
    title: 'Civic Observer Representative',
    shareIndex: 3,
    shareFingerprint: 'SHAMIR-3-7B1D',
    shareValue: 'DEMO-SHARE-3-CIV-7B1D',
  },
];

const DEMO_FIXTURES: SampleFingerFixture[] = [
  {
    label: 'Aarav Sharma (Eligible)',
    description: 'Registered voter — right thumb minutiae match',
    voterId: 'VOT-1001',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-SIG-AARAV-RT-01',
    category: 'eligible',
  },
  {
    label: 'Priya Nair (Eligible)',
    description: 'Registered voter — right index minutiae match',
    voterId: 'VOT-1002',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_index',
    fingerSignal: 'FP-SIG-PRIYA-RI-02',
    category: 'eligible',
  },
  {
    label: 'Rohan Verma (Already Voted)',
    description: 'Tests duplicate-vote prevention on Voter DB',
    voterId: 'VOT-1003',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-SIG-ROHAN-RT-03',
    category: 'already_voted',
  },
  {
    label: 'Unregistered Citizen',
    description: 'Triggers no-match & 3-attempt officer referral',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-SIG-UNKNOWN-99',
    category: 'unregistered',
  },
  {
    label: 'Damaged / Worn Print',
    description: 'Simulates unreadable print requiring alternate token',
    fingerSlot: 'left_thumb',
    fingerSignal: 'FP-SIG-DAMAGED-00',
    category: 'damaged',
  },
];

function pseudoHex(seed: string, length = 16): string {
  let h1 = 0xdeadbeef ^ seed.length;
  let h2 = 0x41c6ce57 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    const ch = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const combined =
    (Math.abs(h1).toString(16).padStart(8, '0') +
      Math.abs(h2).toString(16).padStart(8, '0') +
      Math.abs(h1 ^ h2).toString(16).padStart(8, '0')).repeat(4);
  return combined.slice(0, length);
}

function maskName(name: string): string {
  return name
    .split(' ')
    .map((part) => (part.length <= 1 ? '*' : `${part[0]}${'*'.repeat(Math.min(4, part.length - 1))}`))
    .join(' ');
}

function randomId(prefix: string): string {
  const bytes = new Uint8Array(6);
  window.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `${prefix}-${hex}`;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

class StaticDemoStore {
  private keyPairPromise: Promise<{ publicKeyJwk: JsonWebKey; privateKey: CryptoKey }> | null = null;
  private pollingStatus: 'open' | 'closed' = 'open';
  private networkOnline = true;
  private stations: PollingStation[] = [];
  private devices: BiometricDevice[] = [];
  private voters: DemoVoter[] = [];
  private ballots: DemoBallot[] = [];
  private auditLog: AuditLogEntry[] = [];
  private referrals: ReferralCase[] = [];
  private altTokens = new Set<string>();
  private custodianApprovals = new Set<string>();
  private tally: TallyResult | null = null;
  private duplicateAttemptsBlocked = 1;
  private failedAttempts = 0;
  private mfaChallenges = new Map<string, { role: StaffRole; code: string }>();

  constructor() {
    this.reset();
  }

  private async ensureKeys(): Promise<{ publicKeyJwk: JsonWebKey; privateKey: CryptoKey }> {
    if (!this.keyPairPromise) {
      this.keyPairPromise = (async () => {
        const kp = await window.crypto.subtle.generateKey(
          {
            name: 'RSA-OAEP',
            modulusLength: 2048,
            publicExponent: new Uint8Array([1, 0, 1]),
            hash: 'SHA-256',
          },
          true,
          ['encrypt', 'decrypt']
        );
        const publicKeyJwk = await window.crypto.subtle.exportKey('jwk', kp.publicKey);
        return { publicKeyJwk, privateKey: kp.privateKey };
      })();
    }
    return this.keyPairPromise;
  }

  private appendAudit(
    event_type: string,
    severity: AuditLogEntry['severity'],
    actor_role: AuditLogEntry['actor_role'],
    summary: string,
    station_id?: string
  ): void {
    const seq = this.auditLog.length + 1;
    const prev_hash = seq === 1 ? '0'.repeat(64) : this.auditLog[this.auditLog.length - 1].entry_hash;
    const entry_hash = pseudoHex(`${seq}:${event_type}:${summary}:${prev_hash}`, 64);
    this.auditLog.push({
      seq,
      event_id: randomId('EVT'),
      timestamp: new Date().toISOString(),
      event_type,
      severity,
      actor_role,
      station_id,
      constituency_id: 'CONST-MAIN',
      summary,
      prev_hash,
      entry_hash,
    });
  }

  reset(): void {
    this.pollingStatus = 'open';
    this.networkOnline = true;
    this.failedAttempts = 0;
    this.duplicateAttemptsBlocked = 1;
    this.referrals = [];
    this.altTokens.clear();
    this.custodianApprovals.clear();
    this.tally = null;

    this.stations = [
      {
        id: 'STN-B01',
        name: 'Central Unified Polling Station — Booth 1 (All Voters)',
        code: 'B01',
        constituencyId: 'CONST-MAIN',
        deviceId: 'DEV-BIO-101',
        status: 'active',
      },
    ];

    this.devices = [
      {
        id: 'DEV-BIO-101',
        serialNumber: 'CS-OPT-4401A',
        model: 'CivicOptic L2 Capacitive',
        stationId: 'STN-B01',
        authorized: true,
        status: 'online',
        livenessCheck: true,
        lastHeartbeat: new Date().toISOString(),
        firmwareVersion: '3.2.1-signed',
      },
      {
        id: 'DEV-BIO-900',
        serialNumber: 'CS-OPT-9990S',
        model: 'CivicOptic L2 Standby Spare',
        stationId: 'RESERVE',
        authorized: true,
        status: 'standby',
        livenessCheck: true,
        lastHeartbeat: new Date().toISOString(),
        firmwareVersion: '3.2.1-signed',
      },
    ];

    this.voters = [
      {
        voter_id: 'VOT-1001',
        name: 'Aarav Sharma',
        date_of_birth: '1994-05-14',
        address: '14 Lotus Enclave, Central Ward',
        constituency_id: 'CONST-MAIN',
        enrolledFingers: ['right_thumb', 'right_index'],
        has_voted: false,
        templateDigest: pseudoHex('FP-SIG-AARAV-RT-01', 32),
        enrolledAt: '2026-12-20T09:15:00.000Z',
        fingerSignals: {
          right_thumb: 'FP-SIG-AARAV-RT-01',
          right_index: 'FP-SIG-AARAV-RI-01',
        },
      },
      {
        voter_id: 'VOT-1002',
        name: 'Priya Nair',
        date_of_birth: '1991-11-02',
        address: '28 Banyan Avenue, Central Ward',
        constituency_id: 'CONST-MAIN',
        enrolledFingers: ['right_index', 'left_thumb'],
        has_voted: false,
        templateDigest: pseudoHex('FP-SIG-PRIYA-RI-02', 32),
        enrolledAt: '2026-12-20T09:42:00.000Z',
        fingerSignals: {
          right_index: 'FP-SIG-PRIYA-RI-02',
          left_thumb: 'FP-SIG-PRIYA-LT-02',
        },
      },
      {
        voter_id: 'VOT-1003',
        name: 'Rohan Verma',
        date_of_birth: '1988-03-22',
        address: '72 Riverfront Road, Central Ward',
        constituency_id: 'CONST-MAIN',
        enrolledFingers: ['right_thumb'],
        has_voted: true,
        templateDigest: pseudoHex('FP-SIG-ROHAN-RT-03', 32),
        enrolledAt: '2026-12-20T10:05:00.000Z',
        fingerSignals: {
          right_thumb: 'FP-SIG-ROHAN-RT-03',
        },
      },
    ];

    this.ballots = [];
    this.auditLog = [];
    this.appendAudit(
      'SYSTEM_BOOT',
      'info',
      'system',
      'Static browser-local demo initialized with isolated Voter & Ballot stores'
    );
    this.appendAudit(
      'POLLING_OPENED',
      'info',
      'election_authority',
      'Polling station STN-B01 opened for biometric verification'
    );

    // Seed 1 anonymous ballot matching Rohan Verma's already-voted status
    void this.seedInitialBallot();
  }

  private async seedInitialBallot(): Promise<void> {
    if (this.ballots.length > 0) return;
    const { publicKeyJwk } = await this.ensureKeys();
    const key = await window.crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['encrypt']
    );
    const payload = new TextEncoder().encode(JSON.stringify({ partyId: 'PTY-CANOPY', nonce: pseudoHex('seed', 32) }));
    const cipher = await window.crypto.subtle.encrypt({ name: 'RSA-OAEP' }, key, payload);
    const encrypted_vote = uint8ArrayToBase64(new Uint8Array(cipher));
    this.ballots.push({
      ballot_id: randomId('BAL'),
      constituency_id: 'CONST-MAIN',
      encrypted_vote,
      integrity_code: pseudoHex(encrypted_vote, 32),
      encryption_scheme: 'RSA-OAEP-SHA256',
    });
  }

  async getOverview(): Promise<ElectionOverviewResponse> {
    const { publicKeyJwk } = await this.ensureKeys();
    await this.seedInitialBallot();

    const totalEnrolled = this.voters.length;
    const totalVoted = this.voters.filter((v) => v.has_voted).length;
    const totalBallotsStored = this.ballots.length;
    const tamperedBallotsDetected = this.ballots.filter((b) => b.tampered).length;

    return {
      electionTitle: '2026 Municipal Biometric Mock Election Pilot (Static Demo)',
      pollingStatus: this.pollingStatus,
      networkOnline: this.networkOnline,
      retentionDays: 90,
      privacyPolicyNote:
        'Browser-local static demo: minutiae hashes & RSA-OAEP-SHA256 ballots run in-memory with zero server dependency.',
      constituencies: CONSTITUENCIES,
      parties: PARTIES,
      stations: this.stations,
      devices: this.devices,
      publicKeyJwk,
      publicKeyFingerprint: pseudoHex(JSON.stringify(publicKeyJwk), 16).toUpperCase(),
      metrics: {
        totalEnrolled,
        totalVoted,
        totalBallotsStored,
        reconciled: totalVoted === totalBallotsStored,
        pendingReferrals: this.referrals.filter((r) => r.status === 'pending').length,
        auditEntries: this.auditLog.length,
        auditChainIntact: tamperedBallotsDetected === 0,
        authorizedDevicesOnline: this.devices.filter((d) => d.authorized && d.status === 'online').length,
        avgMatchMs: 42,
        duplicateAttemptsBlocked: this.duplicateAttemptsBlocked,
        tamperedBallotsDetected,
      },
      constituencyTurnout: [
        {
          id: 'CONST-MAIN',
          name: CONSTITUENCIES[0].name,
          code: 'B01',
          enrolled: totalEnrolled,
          voted: totalVoted,
          ballotsStored: totalBallotsStored,
          turnoutPercent: totalEnrolled ? Math.round((totalVoted / totalEnrolled) * 100) : 0,
        },
      ],
      custodians: CUSTODIANS_BASE.map((c) => ({
        id: c.id,
        name: c.name,
        title: c.title,
        shareIndex: c.shareIndex,
        shareFingerprint: c.shareFingerprint,
        approved: this.custodianApprovals.has(c.id),
      })),
      tallyUnlocked: this.custodianApprovals.size >= 2,
      tally: this.tally,
      demoFixtures: DEMO_FIXTURES,
    };
  }

  requestMfa(role: StaffRole) {
    const challengeId = randomId('MFA');
    const code = String(Math.floor(100000 + Math.random() * 900000));
    this.mfaChallenges.set(challengeId, { role, code });
    return {
      challengeId,
      pilotVerificationCode: code,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      roleLabel: ROLE_LABELS[role],
    };
  }

  verifyMfa(challengeId: string, code: string): AuthSession {
    const challenge = this.mfaChallenges.get(challengeId);
    if (!challenge || challenge.code !== code.trim()) {
      throw new Error('Invalid or expired MFA verification code.');
    }
    this.mfaChallenges.delete(challengeId);
    this.appendAudit('STAFF_MFA_LOGIN', 'info', challenge.role, `${ROLE_LABELS[challenge.role]} signed in`);
    return {
      token: randomId('DEMO-TOK'),
      role: challenge.role,
      displayName: ROLE_LABELS[challenge.role],
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    };
  }

  identifyVoter(payload: {
    stationId: string;
    fingerSignal: string;
    deviceIdOverride?: string;
    livenessDetected?: boolean;
  }): IdentifyVoterResponse {
    const started = performance.now();
    if (this.pollingStatus !== 'open') {
      return {
        ok: false,
        code: 'POLLING_CLOSED',
        message: 'Polling is currently closed by the Election Authority.',
        elapsedMs: Math.round(performance.now() - started),
      };
    }
    if (!this.networkOnline) {
      return {
        ok: false,
        code: 'NETWORK_OFFLINE',
        message: 'Booth network is offline. Restore connectivity in System Admin.',
        elapsedMs: Math.round(performance.now() - started),
      };
    }
    if (payload.livenessDetected === false) {
      return {
        ok: false,
        code: 'LIVENESS_FAILED',
        message: 'Liveness check failed — possible spoofed input.',
        elapsedMs: Math.round(performance.now() - started),
      };
    }
    const station = this.stations.find((s) => s.id === payload.stationId);
    const device = this.devices.find((d) => d.id === (payload.deviceIdOverride || station?.deviceId));
    if (!device || !device.authorized) {
      return {
        ok: false,
        code: 'DEVICE_UNAUTHORIZED',
        message: 'Biometric scanner is not authorized for this station.',
        elapsedMs: Math.round(performance.now() - started),
      };
    }
    if (device.status === 'failed') {
      return {
        ok: false,
        code: 'DEVICE_FAILED',
        message: 'Primary biometric scanner is offline/failed. Swap standby scanner in Polling Officer.',
        elapsedMs: Math.round(performance.now() - started),
      };
    }

    let matchedVoter: DemoVoter | undefined;
    let matchedSlot: FingerSlot | undefined;
    for (const v of this.voters) {
      for (const [slot, sig] of Object.entries(v.fingerSignals)) {
        if (sig === payload.fingerSignal) {
          matchedVoter = v;
          matchedSlot = slot as FingerSlot;
          break;
        }
      }
      if (matchedVoter) break;
    }

    if (!matchedVoter) {
      this.failedAttempts += 1;
      if (this.failedAttempts >= 3) {
        const referral: ReferralCase = {
          id: randomId('REF'),
          station_id: payload.stationId,
          constituency_id: 'CONST-MAIN',
          attempts_made: this.failedAttempts,
          reason: 'no_match_after_3_attempts',
          status: 'pending',
          created_at: new Date().toISOString(),
        };
        this.referrals.unshift(referral);
        this.failedAttempts = 0;
        this.appendAudit(
          'BIOMETRIC_REFERRAL_CREATED',
          'warning',
          'system',
          `Referred to Polling Officer after 3 failed matches (${referral.id})`,
          payload.stationId
        );
        return {
          ok: false,
          code: 'REFERRED_TO_OFFICER',
          message: 'No biometric match after 3 attempts. Referred to Polling Officer.',
          elapsedMs: Math.round(performance.now() - started),
          attemptsUsed: 3,
          attemptsRemaining: 0,
          referralId: referral.id,
        };
      }
      return {
        ok: false,
        code: 'NO_MATCH',
        message: 'Fingerprint did not match any enrolled voter.',
        elapsedMs: Math.round(performance.now() - started),
        attemptsUsed: this.failedAttempts,
        attemptsRemaining: 3 - this.failedAttempts,
      };
    }

    this.failedAttempts = 0;
    if (matchedVoter.has_voted) {
      this.duplicateAttemptsBlocked += 1;
      this.appendAudit(
        'DUPLICATE_VOTE_BLOCKED',
        'security',
        'voter',
        `Blocked duplicate verification for ${matchedVoter.voter_id}`,
        payload.stationId
      );
      return {
        ok: false,
        code: 'ALREADY_VOTED',
        message: 'This voter has already cast their ballot.',
        elapsedMs: Math.round(performance.now() - started),
      };
    }

    return {
      ok: true,
      code: 'MATCH_FOUND',
      message: '1:N biometric match confirmed.',
      elapsedMs: Math.round(performance.now() - started),
      matchScorePercent: 98.6,
      matchedFingerSlot: matchedSlot,
      voter: {
        voter_id: matchedVoter.voter_id,
        name: matchedVoter.name,
        date_of_birth: matchedVoter.date_of_birth,
        address: matchedVoter.address,
        constituency_id: matchedVoter.constituency_id,
        constituency_name: CONSTITUENCIES[0].name,
        enrolledFingers: matchedVoter.enrolledFingers,
        has_voted: matchedVoter.has_voted,
      },
    };
  }

  castVote(payload: {
    stationId: string;
    encryptedBallotBase64: string;
    fingerSignal?: string;
    altToken?: string;
    simulateInterrupt?: boolean;
  }): CastVoteResponse {
    const started = performance.now();
    if (payload.simulateInterrupt) {
      this.appendAudit(
        'VOTE_TX_ROLLED_BACK',
        'warning',
        'system',
        'Simulated power/network interrupt — ballot commit rolled back atomically',
        payload.stationId
      );
      return {
        ok: false,
        code: 'TRANSACTION_ROLLED_BACK',
        message: 'Simulated interrupt: atomic transaction rolled back. No vote was recorded.',
        elapsedMs: Math.round(performance.now() - started),
        transactionStatus: 'rolled_back',
      };
    }

    let voter: DemoVoter | undefined;
    if (payload.altToken) {
      if (!this.altTokens.has(payload.altToken.trim())) {
        return {
          ok: false,
          code: 'INVALID_ALT_TOKEN',
          message: 'Alternate verification token is invalid or already used.',
          elapsedMs: Math.round(performance.now() - started),
        };
      }
      this.altTokens.delete(payload.altToken.trim());
    } else if (payload.fingerSignal) {
      voter = this.voters.find((v) => Object.values(v.fingerSignals).includes(payload.fingerSignal!));
      if (!voter) {
        return {
          ok: false,
          code: 'NO_MATCH',
          message: 'Biometric re-verification failed.',
          elapsedMs: Math.round(performance.now() - started),
        };
      }
      if (voter.has_voted) {
        this.duplicateAttemptsBlocked += 1;
        return {
          ok: false,
          code: 'ALREADY_VOTED',
          message: 'This voter has already cast their ballot.',
          elapsedMs: Math.round(performance.now() - started),
        };
      }
      voter.has_voted = true;
    }

    this.ballots.push({
      ballot_id: randomId('BAL'),
      constituency_id: 'CONST-MAIN',
      encrypted_vote: payload.encryptedBallotBase64,
      integrity_code: pseudoHex(payload.encryptedBallotBase64, 32),
      encryption_scheme: 'RSA-OAEP-SHA256',
    });

    const receiptCode = randomId('RCPT');
    this.appendAudit(
      'BALLOT_COMMITTED',
      'info',
      'voter',
      `Anonymous RSA-OAEP ballot committed (${receiptCode})`,
      payload.stationId
    );

    return {
      ok: true,
      code: 'VOTE_CONFIRMED',
      message: 'Encrypted ballot committed anonymously.',
      elapsedMs: Math.round(performance.now() - started),
      receiptCode,
      matchScorePercent: voter ? 98.6 : undefined,
      transactionStatus: 'committed',
      voterVerifiedName: voter?.name ?? 'Alternate Token Voter',
    };
  }

  getEnrollmentVoters(): { voters: DecryptedVoterProfile[] } {
    return {
      voters: this.voters.map(({ fingerSignals: _fs, ...rest }) => rest),
    };
  }

  enrollVoter(payload: {
    voter_id: string;
    name: string;
    date_of_birth: string;
    address: string;
    constituency_id: string;
    fingerScans: Array<{ fingerSlot: FingerSlot; fingerSignal: string }>;
  }) {
    if (this.voters.some((v) => v.voter_id === payload.voter_id)) {
      return { ok: false, error: 'Voter ID already exists', code: 'DUPLICATE_VOTER_ID' };
    }
    for (const scan of payload.fingerScans) {
      const existing = this.voters.find((v) => Object.values(v.fingerSignals).includes(scan.fingerSignal));
      if (existing) {
        return {
          ok: false,
          error: `Biometric template already enrolled under ${existing.voter_id}`,
          code: 'DUPLICATE_BIOMETRIC',
          duplicateVoterId: existing.voter_id,
        };
      }
    }
    const fingerSignals: Record<string, string> = {};
    for (const scan of payload.fingerScans) {
      fingerSignals[scan.fingerSlot] = scan.fingerSignal;
    }
    this.voters.push({
      voter_id: payload.voter_id,
      name: payload.name,
      date_of_birth: payload.date_of_birth,
      address: payload.address,
      constituency_id: payload.constituency_id || 'CONST-MAIN',
      enrolledFingers: payload.fingerScans.map((s) => s.fingerSlot),
      has_voted: false,
      templateDigest: pseudoHex(payload.fingerScans[0]?.fingerSignal || payload.voter_id, 32),
      enrolledAt: new Date().toISOString(),
      fingerSignals,
    });
    this.appendAudit('VOTER_ENROLLED', 'info', 'enrollment_officer', `Enrolled voter ${payload.voter_id}`);
    return { ok: true };
  }

  getReferrals() {
    return { referrals: this.referrals };
  }

  createManualReferral(stationId: string, reason: ReferralCase['reason']) {
    const referral: ReferralCase = {
      id: randomId('REF'),
      station_id: stationId,
      constituency_id: 'CONST-MAIN',
      attempts_made: 0,
      reason,
      status: 'pending',
      created_at: new Date().toISOString(),
    };
    this.referrals.unshift(referral);
    return { ok: true, referral };
  }

  resolveReferral(id: string, action: 'approve_alt_token' | 'reject', note: string) {
    const ref = this.referrals.find((r) => r.id === id);
    if (!ref) throw new Error('Referral not found');
    ref.resolved_at = new Date().toISOString();
    ref.resolved_by_note = note;
    if (action === 'approve_alt_token') {
      const token = randomId('ALT');
      this.altTokens.add(token);
      ref.status = 'approved_alt_token';
      ref.alt_token_masked = `${token.slice(0, 6)}****`;
      return { ok: true, issuedAltToken: token, referral: ref };
    }
    ref.status = 'rejected';
    return { ok: true, referral: ref };
  }

  controlDevice(stationId: string, action: 'fail' | 'swap_standby') {
    const station = this.stations.find((s) => s.id === stationId);
    const primary = this.devices.find((d) => d.id === station?.deviceId);
    const standby = this.devices.find((d) => d.status === 'standby');
    if (action === 'fail' && primary) {
      primary.status = 'failed';
      return { ok: true, message: `Marked ${primary.id} as failed.` };
    }
    if (action === 'swap_standby' && station && standby) {
      if (primary) {
        primary.status = 'standby';
        primary.stationId = 'RESERVE';
      }
      standby.status = 'online';
      standby.stationId = station.id;
      station.deviceId = standby.id;
      return { ok: true, message: `Swapped standby scanner ${standby.id} to ${station.id}.` };
    }
    return { ok: false, message: 'No eligible device found.' };
  }

  getAdminDatabases() {
    const voterDbMasked: PublicVoterSummary[] = this.voters.map((v) => ({
      voter_id: v.voter_id,
      constituency_id: v.constituency_id,
      nameMasked: maskName(v.name),
      dobMasked: `${v.date_of_birth.slice(0, 4)}-**-**`,
      addressMasked: '**** Central Ward',
      enrolledFingers: v.enrolledFingers,
      templateDigest: v.templateDigest,
      has_voted: v.has_voted,
      encryptionAlgorithm: 'AES-256-GCM (Demo)',
      enrolledAt: v.enrolledAt,
    }));
    const ballotDbEncrypted: BallotRecordPublic[] = this.ballots.map((b) => ({
      ballot_id: b.ballot_id,
      constituency_id: b.constituency_id,
      encrypted_vote_preview: `${b.encrypted_vote.slice(0, 44)}...`,
      encrypted_vote_length: b.encrypted_vote.length,
      ciphertext_hash: pseudoHex(b.encrypted_vote, 32),
      integrity_code: b.integrity_code,
      encryption_scheme: b.encryption_scheme,
      integrity_status: b.tampered ? 'tampered' : 'valid',
    }));
    return {
      voterDbMasked,
      ballotDbEncrypted,
      credentialsIsolated: true,
      voterDbEngine: 'Browser-Local Isolated Voter Store',
      ballotDbEngine: 'Browser-Local Anonymous Ballot Store',
    };
  }

  getAuditLog() {
    return {
      entries: [...this.auditLog].reverse(),
      chain: this.verifyAuditChain(),
    };
  }

  verifyAuditChain() {
    const tampered = this.ballots.some((b) => b.tampered);
    return {
      intact: !tampered,
      brokenAtSeq: tampered ? this.auditLog.length : null,
      totalEntries: this.auditLog.length,
    };
  }

  toggleNetwork(online: boolean) {
    this.networkOnline = online;
    this.appendAudit(
      'NETWORK_STATE_CHANGED',
      online ? 'info' : 'warning',
      'system_admin',
      `Booth network set to ${online ? 'ONLINE' : 'OFFLINE'}`
    );
    return { ok: true, networkOnline: this.networkOnline };
  }

  toggleTamperTest(enable: boolean) {
    if (this.ballots.length > 0) {
      this.ballots[0].tampered = enable;
    }
    return {
      ok: true,
      message: enable ? 'Simulated ballot integrity tamper detected.' : 'Tamper simulation cleared.',
      tamperedCount: this.ballots.filter((b) => b.tampered).length,
    };
  }

  setPollingStatus(status: 'open' | 'closed') {
    this.pollingStatus = status;
    this.appendAudit('POLLING_STATUS', 'info', 'election_authority', `Polling status changed to ${status}`);
    return { ok: true, pollingStatus: this.pollingStatus };
  }

  getCustodianEscrow() {
    return { custodians: CUSTODIANS_BASE };
  }

  approveCustodianShare(custodianId: string, share: string) {
    const match = CUSTODIANS_BASE.find((c) => c.id === custodianId && c.shareValue === share.trim());
    if (!match) {
      throw new Error('Invalid custodian share.');
    }
    this.custodianApprovals.add(custodianId);
    return { ok: true, approvalsCount: this.custodianApprovals.size };
  }

  resetCustodianApprovals() {
    this.custodianApprovals.clear();
    return { ok: true };
  }

  async decryptTally(): Promise<{ ok: boolean; tally: TallyResult }> {
    if (this.custodianApprovals.size < 2) {
      throw new Error('At least 2 of 3 custodian approvals are required.');
    }
    const { privateKey } = await this.ensureKeys();
    const counts = new Map<string, number>();
    for (const p of PARTIES) counts.set(p.id, 0);

    let decryptedCount = 0;
    let integrityFailures = 0;

    for (const b of this.ballots) {
      if (b.tampered) {
        integrityFailures += 1;
        continue;
      }
      try {
        const plainBuf = await window.crypto.subtle.decrypt(
          { name: 'RSA-OAEP' },
          privateKey,
          base64ToUint8Array(b.encrypted_vote)
        );
        const parsed = JSON.parse(new TextDecoder().decode(plainBuf)) as { partyId: string };
        counts.set(parsed.partyId, (counts.get(parsed.partyId) || 0) + 1);
        decryptedCount += 1;
      } catch {
        integrityFailures += 1;
      }
    }

    const partyCounts = PARTIES.map((p) => {
      const votes = counts.get(p.id) || 0;
      return {
        partyId: p.id,
        partyName: p.name.en,
        shortName: p.shortName,
        symbol: p.symbol,
        color: p.color,
        votes,
        sharePercent: decryptedCount ? Math.round((votes / decryptedCount) * 1000) / 10 : 0,
      };
    });

    this.tally = {
      certifiedAt: new Date().toISOString(),
      totalBallotsDecrypted: decryptedCount,
      totalIntegrityFailures: integrityFailures,
      constituencyResults: [
        {
          constituencyId: 'CONST-MAIN',
          constituencyName: CONSTITUENCIES[0].name,
          totalVotes: decryptedCount,
          votersMarkedVoted: this.voters.filter((v) => v.has_voted).length,
          partyCounts,
        },
      ],
      overallPartyCounts: partyCounts,
    };

    this.appendAudit(
      'TALLY_CERTIFIED',
      'info',
      'election_authority',
      `Decrypted & certified ${decryptedCount} ballots in browser-local demo`
    );

    return { ok: true, tally: this.tally };
  }

  async resetPilot(): Promise<{ ok: boolean; overview: ElectionOverviewResponse }> {
    this.reset();
    return { ok: true, overview: await this.getOverview() };
  }
}

export const staticDemo = new StaticDemoStore();
