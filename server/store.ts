import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  AuditLogEntry,
  AuditSeverity,
  BiometricDevice,
  Constituency,
  CustodianInfo,
  FingerSlot,
  PartyOption,
  PollingStation,
  ReferralCase,
  SampleFingerFixture,
  TallyResult,
  UserRole,
} from '../src/types';
import {
  BIOMETRIC_MATCH_THRESHOLD,
  combineSharesShamir,
  computeBallotIntegrityCode,
  computeTemplateSimilarity,
  decryptAesGcm,
  decryptVoteWithPrivateKey,
  deriveFingerprintTemplate,
  encryptAesGcm,
  encryptVoteWithPublicKey,
  generateElectionKeyPair,
  randomBallotId,
  sha256Hex,
  splitSecretShamir,
  verifyBallotIntegrityCode,
  type EncryptedBlob,
} from './crypto';

// ---------------------------------------------------------------------------
// Strictly Separated Filesystem Paths (Dual-Database Architecture, PRD Sec 8)
// ---------------------------------------------------------------------------

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const VOTER_DB_DIR = path.join(DATA_ROOT, 'voter_db');
const BALLOT_DB_DIR = path.join(DATA_ROOT, 'ballot_db');
const SYSTEM_DIR = path.join(DATA_ROOT, 'system');
const KEYS_DIR = path.join(DATA_ROOT, 'authority_vault');

const VOTER_DB_FILE = path.join(VOTER_DB_DIR, 'voters.enc.json');
const BALLOT_DB_FILE = path.join(BALLOT_DB_DIR, 'ballots.enc.json');
const STATE_FILE = path.join(SYSTEM_DIR, 'state.json');
const AUDIT_LOG_FILE = path.join(SYSTEM_DIR, 'audit_log.json');
const VAULT_FILE = path.join(KEYS_DIR, 'key_vault.json');

function ensureDirs(): void {
  for (const dir of [DATA_ROOT, VOTER_DB_DIR, BALLOT_DB_DIR, SYSTEM_DIR, KEYS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T;
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const tmp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

// ---------------------------------------------------------------------------
// Stored Record Schemas
// ---------------------------------------------------------------------------

interface StoredVoterRecord {
  voter_id: string;
  constituency_id: string;
  encrypted_profile: EncryptedBlob; // name, date_of_birth, address encrypted with VOTER_DB_KEY
  encrypted_templates: Array<{
    fingerSlot: FingerSlot;
    templateBlob: EncryptedBlob; // encrypted minutiae descriptor (NO raw image)
    digestHash: string; // keyed HMAC digest used solely for fast uniqueness indexing
  }>;
  has_voted: boolean; // Yes or No only — NO timestamp, NO ballot link!
  enrolled_at: string;
}

interface StoredBallotRecord {
  ballot_id: string; // Random UUID, never sequential
  constituency_id: string; // Used solely for counting
  encrypted_vote: string; // RSA-OAEP-SHA256 ciphertext (fresh randomness per ballot)
  integrity_code: string; // HMAC-SHA256 computed with BALLOT_DB_INTEGRITY_KEY
  encryption_scheme: string;
  // NOTE: Intentionally NO voter_id, NO name, NO fingerprint, NO exact timestamp!
}

interface StoredCustodian {
  id: string;
  name: string;
  title: string;
  shareIndex: number;
  shareFingerprint: string;
  pilotEscrowShare: string; // Clearly labeled mock-pilot share for controlled testing
}

interface SystemState {
  electionTitle: string;
  pollingStatus: 'open' | 'closed';
  networkOnline: boolean;
  retentionDays: number;
  constituencies: Constituency[];
  parties: PartyOption[];
  stations: PollingStation[];
  devices: BiometricDevice[];
  referrals: ReferralCase[];
  altTokens: Array<{
    tokenHash: string;
    tokenMasked: string;
    referralId: string;
    constituencyId: string;
    stationId: string;
    used: boolean;
    issuedAt: string;
  }>;
  matchDurationsMs: number[];
  duplicateAttemptsBlocked: number;
  failedAttemptCounters: Record<string, number>; // stationId -> consecutive no-match count
  tamperedBackup: {
    ballotId: string;
    originalEncryptedVote: string;
  } | null;
  custodianApprovals: Record<string, string>; // custodianId -> provided share string
  tally: TallyResult | null;
  demoFixtures: SampleFingerFixture[];
}

interface AuthorityVault {
  voterDbKeyHex: string; // Separate key for Voter DB ONLY
  ballotIntegrityKeyHex: string; // Separate key for Ballot DB integrity ONLY
  templateIndexKeyHex: string; // HMAC key for duplicate enrollment check
  publicKeyJwk: JsonWebKey;
  publicKeyPem: string;
  publicKeyFingerprint: string;
  encryptedPrivateKeyPem: EncryptedBlob; // Encrypted with KEK split across 3 custodians!
  custodians: StoredCustodian[];
}

// ---------------------------------------------------------------------------
// Reference Seed Data (Civic Natural Election Pilot)
// ---------------------------------------------------------------------------

const SEED_CONSTITUENCIES: Constituency[] = [
  {
    id: 'CONST-MAIN',
    name: 'Unified Polling Booth — All Voters',
    code: 'B01',
    region: 'Central Zone',
    stationIds: ['STN-B01'],
  },
];

const SEED_PARTIES: PartyOption[] = [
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

const SEED_STATIONS: PollingStation[] = [
  { id: 'STN-B01', name: 'Central Unified Polling Station — Booth 1 (All Voters)', code: 'B01', constituencyId: 'CONST-MAIN', deviceId: 'DEV-BIO-101', status: 'active' },
];

const SEED_DEVICES: BiometricDevice[] = [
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

interface SeedVoterInput {
  voter_id: string;
  name: string;
  date_of_birth: string;
  address: string;
  constituency_id: string;
  fingers: Array<{ slot: FingerSlot; signal: string }>;
  has_voted: boolean;
  preVotedPartyId?: string;
}

const SEED_VOTERS: SeedVoterInput[] = [
  {
    voter_id: 'VTR-2026-1001',
    name: 'Ananya Deshmukh',
    date_of_birth: '1988-04-12',
    address: '14 Cedar Lane, Northridge',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-NR-1001-RT-ALPHA' },
      { slot: 'right_index', signal: 'FP-NR-1001-RI-BETA' },
    ],
    has_voted: true,
    preVotedPartyId: 'PTY-CANOPY',
  },
  {
    voter_id: 'VTR-2026-1002',
    name: 'Raghavendra Rao',
    date_of_birth: '1976-11-23',
    address: '82 Maple Court, Northridge',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-NR-1002-RT-GAMMA' },
      { slot: 'left_thumb', signal: 'FP-NR-1002-LT-DELTA' },
    ],
    has_voted: false,
  },
  {
    voter_id: 'VTR-2026-1003',
    name: 'Meera Krishnan',
    date_of_birth: '1993-07-04',
    address: '29 Birch Avenue, Northridge',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_index', signal: 'FP-NR-1003-RI-EPSILON' },
      { slot: 'left_index', signal: 'FP-NR-1003-LI-ZETA' },
    ],
    has_voted: false,
  },
  {
    voter_id: 'VTR-2026-1004',
    name: 'Vikramaditya Nair',
    date_of_birth: '1982-02-19',
    address: '7 Elm Terrace, Northridge',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-NR-1004-RT-ETA' },
      { slot: 'right_middle', signal: 'FP-NR-1004-RM-THETA' },
    ],
    has_voted: false,
  },
  {
    voter_id: 'VTR-2026-1005',
    name: 'Kavitha Subramanian',
    date_of_birth: '1969-09-30',
    address: '45 Willow Way, Northridge',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-NR-1005-RT-IOTA' },
      { slot: 'left_thumb', signal: 'FP-NR-1005-LT-KAPPA' },
    ],
    has_voted: true,
    preVotedPartyId: 'PTY-BRIDGE',
  },
  {
    voter_id: 'VTR-2026-2001',
    name: 'Siddharth Verma',
    date_of_birth: '1991-01-16',
    address: '108 Alder Grove, Westgate',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-WG-2001-RT-LAMBDA' },
      { slot: 'left_index', signal: 'FP-WG-2001-LI-MU' },
    ],
    has_voted: false,
  },
  {
    voter_id: 'VTR-2026-2002',
    name: 'Farah Siddiqui',
    date_of_birth: '1985-06-28',
    address: '33 Meadow Street, Westgate',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-WG-2002-RT-NU' },
      { slot: 'right_index', signal: 'FP-WG-2002-RI-XI' },
    ],
    has_voted: true,
    preVotedPartyId: 'PTY-BEACON',
  },
  {
    voter_id: 'VTR-2026-2003',
    name: 'Harpreet Gill',
    date_of_birth: '1979-12-05',
    address: '61 Pine Ridge, Westgate',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-WG-2003-RT-OMICRON' },
      { slot: 'left_thumb', signal: 'FP-WG-2003-LT-PI' },
    ],
    has_voted: false,
  },
  {
    voter_id: 'VTR-2026-3001',
    name: 'Priya Nallabothula',
    date_of_birth: '1995-08-14',
    address: '19 Banyan Crescent, Eastbrook',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-EB-3001-RT-RHO' },
      { slot: 'right_index', signal: 'FP-EB-3001-RI-SIGMA' },
    ],
    has_voted: false,
  },
  {
    voter_id: 'VTR-2026-3002',
    name: 'Arjun Kulkarni',
    date_of_birth: '1984-03-09',
    address: '90 Cypress Walk, Eastbrook',
    constituency_id: 'CONST-MAIN',
    fingers: [
      { slot: 'right_thumb', signal: 'FP-EB-3002-RT-TAU' },
      { slot: 'left_thumb', signal: 'FP-EB-3002-LT-UPSILON' },
    ],
    has_voted: false,
  },
];

const DEMO_FIXTURES: SampleFingerFixture[] = [
  {
    label: 'Raghavendra Rao (Eligible · Booth 1)',
    description: 'VTR-2026-1002 · Northridge · Right Thumb & Left Thumb enrolled.',
    voterId: 'VTR-2026-1002',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-NR-1002-RT-GAMMA',
    category: 'eligible',
  },
  {
    label: 'Meera Krishnan (Eligible · Booth 1)',
    description: 'VTR-2026-1003 · Northridge · Right Index & Left Index enrolled.',
    voterId: 'VTR-2026-1003',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_index',
    fingerSignal: 'FP-NR-1003-RI-EPSILON',
    category: 'eligible',
  },
  {
    label: 'Vikramaditya Nair (Eligible · Booth 1)',
    description: 'VTR-2026-1004 · Northridge · Right Thumb & Right Middle enrolled.',
    voterId: 'VTR-2026-1004',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-NR-1004-RT-ETA',
    category: 'eligible',
  },
  {
    label: 'Siddharth Verma (Eligible · Booth 1)',
    description: 'VTR-2026-2001 · Westgate · Right Thumb & Left Index enrolled.',
    voterId: 'VTR-2026-2001',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-WG-2001-RT-LAMBDA',
    category: 'eligible',
  },
  {
    label: 'Harpreet Gill (Eligible · Booth 1)',
    description: 'VTR-2026-2003 · Westgate · Right Thumb & Left Thumb enrolled.',
    voterId: 'VTR-2026-2003',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-WG-2003-RT-OMICRON',
    category: 'eligible',
  },
  {
    label: 'Priya Nallabothula (Eligible · Booth 1)',
    description: 'VTR-2026-3001 · Eastbrook · Right Thumb & Right Index enrolled.',
    voterId: 'VTR-2026-3001',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-EB-3001-RT-RHO',
    category: 'eligible',
  },
  {
    label: 'Arjun Kulkarni (Eligible · Booth 1)',
    description: 'VTR-2026-3002 · Eastbrook · Right Thumb & Left Thumb enrolled.',
    voterId: 'VTR-2026-3002',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-EB-3002-RT-TAU',
    category: 'eligible',
  },
  {
    label: 'Ananya Deshmukh (Already Voted · Booth 1)',
    description: 'VTR-2026-1001 · Triggers FR-09 duplicate vote block.',
    voterId: 'VTR-2026-1001',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-NR-1001-RT-ALPHA',
    category: 'already_voted',
  },
  {
    label: 'Kavitha Subramanian (Already Voted · Booth 1)',
    description: 'VTR-2026-1005 · Triggers FR-09 duplicate vote block.',
    voterId: 'VTR-2026-1005',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-NR-1005-RT-IOTA',
    category: 'already_voted',
  },
  {
    label: 'Farah Siddiqui (Already Voted · Booth 1)',
    description: 'VTR-2026-2002 · Triggers FR-09 duplicate vote block.',
    voterId: 'VTR-2026-2002',
    constituencyId: 'CONST-MAIN',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-WG-2002-RT-NU',
    category: 'already_voted',
  },
  {
    label: 'Unregistered Citizen Print',
    description: 'No matching template in DB. Triggers 3-attempt referral flow.',
    fingerSlot: 'right_thumb',
    fingerSignal: 'FP-UNKNOWN-CITIZEN-999',
    category: 'unregistered',
  },
];

// ---------------------------------------------------------------------------
// Initialization & Fresh Mock Cycle Reset
// ---------------------------------------------------------------------------

function createAuditEntry(
  prevLog: AuditLogEntry[],
  input: {
    event_type: string;
    severity: AuditSeverity;
    actor_role: UserRole | 'system';
    station_id?: string;
    constituency_id?: string;
    summary: string;
  }
): AuditLogEntry {
  const prevHash = prevLog.length > 0 ? prevLog[prevLog.length - 1].entry_hash : '0'.repeat(64);
  const seq = prevLog.length + 1;
  const timestamp = new Date().toISOString();
  const event_id = `EVT-${String(seq).padStart(5, '0')}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  // FR-13 safeguard: strictly exclude any party or vote choice information
  const sanitizedSummary = input.summary.replace(/party[=:]\s*[\w-]+/gi, '[REDACTED]');

  const body = `${seq}|${event_id}|${timestamp}|${input.event_type}|${input.severity}|${input.actor_role}|${input.station_id || ''}|${input.constituency_id || ''}|${sanitizedSummary}|${prevHash}`;
  const entry_hash = sha256Hex(body);

  return {
    seq,
    event_id,
    timestamp,
    event_type: input.event_type,
    severity: input.severity,
    actor_role: input.actor_role,
    station_id: input.station_id,
    constituency_id: input.constituency_id,
    summary: sanitizedSummary,
    prev_hash: prevHash,
    entry_hash,
  };
}

export function initializeElectionData(forceReset = false): void {
  ensureDirs();
  if (
    !forceReset &&
    fs.existsSync(VOTER_DB_FILE) &&
    fs.existsSync(BALLOT_DB_FILE) &&
    fs.existsSync(STATE_FILE) &&
    fs.existsSync(AUDIT_LOG_FILE) &&
    fs.existsSync(VAULT_FILE)
  ) {
    // Automatically consolidate legacy multi-booth pilot data into the single unified booth
    try {
      const existingState = readJson<SystemState>(STATE_FILE);
      if (existingState.stations.length === 1 && existingState.stations[0].id === 'STN-B01') {
        return;
      }
    } catch {
      // Fall through to clean initialization if state file is unreadable
    }
  }

  // Generate strictly separate cryptographic keys
  const voterDbKey = crypto.randomBytes(32);
  const ballotIntegrityKey = crypto.randomBytes(32);
  const templateIndexKey = crypto.randomBytes(32);

  // Generate RSA-2048 election keypair; encrypt private key with 32-byte KEK
  const kp = generateElectionKeyPair();
  const kek = crypto.randomBytes(32);
  const encryptedPrivateKeyPem = encryptAesGcm(kp.privateKeyPem, kek);

  // Split KEK using genuine 2-of-3 Shamir Secret Sharing over GF(256)
  const shares = splitSecretShamir(kek, 3, 2);
  kek.fill(0); // Wipe KEK from memory

  const custodians: StoredCustodian[] = [
    {
      id: 'CUST-1',
      name: 'Justice Arvind Menon',
      title: 'Chief Election Commissioner',
      shareIndex: shares[0].index,
      shareFingerprint: shares[0].fingerprint,
      pilotEscrowShare: shares[0].formatted,
    },
    {
      id: 'CUST-2',
      name: 'Dr. Sunita Chatterjee',
      title: 'Independent Judicial Observer',
      shareIndex: shares[1].index,
      shareFingerprint: shares[1].fingerprint,
      pilotEscrowShare: shares[1].formatted,
    },
    {
      id: 'CUST-3',
      name: 'K. Venkateswara Reddy',
      title: 'Returning Officer General',
      shareIndex: shares[2].index,
      shareFingerprint: shares[2].fingerprint,
      pilotEscrowShare: shares[2].formatted,
    },
  ];

  const vault: AuthorityVault = {
    voterDbKeyHex: voterDbKey.toString('hex'),
    ballotIntegrityKeyHex: ballotIntegrityKey.toString('hex'),
    templateIndexKeyHex: templateIndexKey.toString('hex'),
    publicKeyJwk: kp.publicKeyJwk,
    publicKeyPem: kp.publicKeyPem,
    publicKeyFingerprint: kp.publicKeyFingerprint,
    encryptedPrivateKeyPem,
    custodians,
  };

  // Seed Voter DB (encrypted PII + encrypted biometric templates)
  const voters: StoredVoterRecord[] = [];
  const ballots: StoredBallotRecord[] = [];

  for (const sv of SEED_VOTERS) {
    const profileJson = JSON.stringify({
      name: sv.name,
      date_of_birth: sv.date_of_birth,
      address: sv.address,
    });
    const encrypted_profile = encryptAesGcm(profileJson, voterDbKey);
    const encrypted_templates = sv.fingers.map((f) => {
      const template = deriveFingerprintTemplate(f.signal);
      return {
        fingerSlot: f.slot,
        templateBlob: encryptAesGcm(template, voterDbKey),
        digestHash: crypto.createHmac('sha256', templateIndexKey).update(template).digest('hex'),
      };
    });

    voters.push({
      voter_id: sv.voter_id,
      constituency_id: sv.constituency_id,
      encrypted_profile,
      encrypted_templates,
      has_voted: sv.has_voted,
      enrolled_at: '2026-12-20T09:30:00.000Z',
    });

    // Insert corresponding anonymous encrypted ballots in Ballot DB (NO voter link, NO timestamp)
    if (sv.has_voted && sv.preVotedPartyId) {
      const ballot_id = randomBallotId();
      const nonce = crypto.randomBytes(16).toString('hex');
      const encrypted_vote = encryptVoteWithPublicKey(
        JSON.stringify({ partyId: sv.preVotedPartyId, nonce }),
        kp.publicKeyPem
      );
      const integrity_code = computeBallotIntegrityCode(
        { ballot_id, constituency_id: sv.constituency_id, encrypted_vote },
        ballotIntegrityKey
      );
      ballots.push({
        ballot_id,
        constituency_id: sv.constituency_id,
        encrypted_vote,
        integrity_code,
        encryption_scheme: 'RSA-OAEP-256',
      });
    }
  }

  // Shuffle Ballot DB order immediately so rows never align with voter sequence
  shuffleInPlace(ballots);

  const state: SystemState = {
    electionTitle: '2026 Municipal Biometric Mock Election Pilot',
    pollingStatus: 'open',
    networkOnline: true,
    retentionDays: 90,
    constituencies: structuredClone(SEED_CONSTITUENCIES),
    parties: structuredClone(SEED_PARTIES),
    stations: structuredClone(SEED_STATIONS),
    devices: structuredClone(SEED_DEVICES).map((d) => ({ ...d, lastHeartbeat: new Date().toISOString() })),
    referrals: [],
    altTokens: [],
    matchDurationsMs: [640, 715, 592],
    duplicateAttemptsBlocked: 0,
    failedAttemptCounters: {},
    tamperedBackup: null,
    custodianApprovals: {},
    tally: null,
    demoFixtures: DEMO_FIXTURES,
  };

  const auditLog: AuditLogEntry[] = [];
  auditLog.push(
    createAuditEntry(auditLog, {
      event_type: 'SYSTEM_INITIALIZED',
      severity: 'info',
      actor_role: 'system',
      summary: `Dual databases initialized with separate encryption keys. Election keypair fingerprint ${kp.publicKeyFingerprint}.`,
    })
  );
  auditLog.push(
    createAuditEntry(auditLog, {
      event_type: 'KEY_CEREMONY_SPLIT',
      severity: 'security',
      actor_role: 'election_authority',
      summary: 'Private decryption key encrypted and split across 3 authorized custodians (2-of-3 Shamir threshold).',
    })
  );
  auditLog.push(
    createAuditEntry(auditLog, {
      event_type: 'POLLING_OPENED',
      severity: 'info',
      actor_role: 'election_authority',
      summary: 'Mock election pilot opened in 1 unified booth (Booth 1) with all enrolled voters consolidated.',
    })
  );

  writeJsonAtomic(VAULT_FILE, vault);
  writeJsonAtomic(VOTER_DB_FILE, voters);
  writeJsonAtomic(BALLOT_DB_FILE, ballots);
  writeJsonAtomic(STATE_FILE, state);
  writeJsonAtomic(AUDIT_LOG_FILE, auditLog);
}

function shuffleInPlace<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

// ---------------------------------------------------------------------------
// Internal Store Helpers
// ---------------------------------------------------------------------------

function loadVault(): AuthorityVault {
  return readJson<AuthorityVault>(VAULT_FILE);
}

function loadState(): SystemState {
  return readJson<SystemState>(STATE_FILE);
}

function saveState(state: SystemState): void {
  writeJsonAtomic(STATE_FILE, state);
}

function loadVoters(): StoredVoterRecord[] {
  return readJson<StoredVoterRecord[]>(VOTER_DB_FILE);
}

function saveVoters(voters: StoredVoterRecord[]): void {
  writeJsonAtomic(VOTER_DB_FILE, voters);
}

function loadBallots(): StoredBallotRecord[] {
  return readJson<StoredBallotRecord[]>(BALLOT_DB_FILE);
}

function saveBallots(ballots: StoredBallotRecord[]): void {
  writeJsonAtomic(BALLOT_DB_FILE, ballots);
}

function loadAuditLog(): AuditLogEntry[] {
  return readJson<AuditLogEntry[]>(AUDIT_LOG_FILE);
}

export function appendAuditLog(input: {
  event_type: string;
  severity: AuditSeverity;
  actor_role: UserRole | 'system';
  station_id?: string;
  constituency_id?: string;
  summary: string;
}): AuditLogEntry {
  const log = loadAuditLog();
  const entry = createAuditEntry(log, input);
  log.push(entry);
  writeJsonAtomic(AUDIT_LOG_FILE, log);
  return entry;
}

export function verifyAuditChain(): { intact: boolean; brokenAtSeq: number | null; totalEntries: number } {
  const log = loadAuditLog();
  let expectedPrev = '0'.repeat(64);
  for (const entry of log) {
    if (entry.prev_hash !== expectedPrev) {
      return { intact: false, brokenAtSeq: entry.seq, totalEntries: log.length };
    }
    const body = `${entry.seq}|${entry.event_id}|${entry.timestamp}|${entry.event_type}|${entry.severity}|${entry.actor_role}|${entry.station_id || ''}|${entry.constituency_id || ''}|${entry.summary}|${entry.prev_hash}`;
    const recomputed = sha256Hex(body);
    if (recomputed !== entry.entry_hash) {
      return { intact: false, brokenAtSeq: entry.seq, totalEntries: log.length };
    }
    expectedPrev = entry.entry_hash;
  }
  return { intact: true, brokenAtSeq: null, totalEntries: log.length };
}

// ---------------------------------------------------------------------------
// Query & Operations API used by server.ts
// ---------------------------------------------------------------------------

export function getPublicOverview() {
  const state = loadState();
  const vault = loadVault();
  const voters = loadVoters();
  const ballots = loadBallots();
  const integrityKey = Buffer.from(vault.ballotIntegrityKeyHex, 'hex');
  const chainStatus = verifyAuditChain();

  const totalVoted = voters.filter((v) => v.has_voted).length;
  const totalBallotsStored = ballots.length;
  const tamperedBallotsDetected = ballots.filter((b) => !verifyBallotIntegrityCode(b, integrityKey)).length;

  const avgMatchMs =
    state.matchDurationsMs.length > 0
      ? Math.round(state.matchDurationsMs.reduce((a, b) => a + b, 0) / state.matchDurationsMs.length)
      : 0;

  const constituencyTurnout = state.constituencies.map((c) => {
    const enrolled = voters.filter((v) => v.constituency_id === c.id).length;
    const voted = voters.filter((v) => v.constituency_id === c.id && v.has_voted).length;
    const ballotsStored = ballots.filter((b) => b.constituency_id === c.id).length;
    return {
      id: c.id,
      name: c.name,
      code: c.code,
      enrolled,
      voted,
      ballotsStored,
      turnoutPercent: enrolled > 0 ? Math.round((voted / enrolled) * 100) : 0,
    };
  });

  const custodians: CustodianInfo[] = vault.custodians.map((c) => ({
    id: c.id,
    name: c.name,
    title: c.title,
    shareIndex: c.shareIndex,
    shareFingerprint: c.shareFingerprint,
    approved: Boolean(state.custodianApprovals[c.id]),
  }));

  return {
    electionTitle: state.electionTitle,
    pollingStatus: state.pollingStatus,
    networkOnline: state.networkOnline,
    retentionDays: state.retentionDays,
    privacyPolicyNote:
      'Encrypted biometric templates are strictly limited to election-day voter identification and scheduled for cryptographic purge 90 days after certified tally completion.',
    constituencies: state.constituencies,
    parties: state.parties,
    stations: state.stations,
    devices: state.devices,
    publicKeyJwk: vault.publicKeyJwk,
    publicKeyFingerprint: vault.publicKeyFingerprint,
    metrics: {
      totalEnrolled: voters.length,
      totalVoted,
      totalBallotsStored,
      reconciled: totalVoted === totalBallotsStored,
      pendingReferrals: state.referrals.filter((r) => r.status === 'pending').length,
      auditEntries: chainStatus.totalEntries,
      auditChainIntact: chainStatus.intact,
      authorizedDevicesOnline: state.devices.filter((d) => d.authorized && d.status === 'online').length,
      avgMatchMs,
      duplicateAttemptsBlocked: state.duplicateAttemptsBlocked,
      tamperedBallotsDetected,
    },
    constituencyTurnout,
    custodians,
    tallyUnlocked: state.tally !== null,
    tally: state.tally,
    demoFixtures: state.demoFixtures,
  };
}

export function getVoterSummariesForEnrollment() {
  const vault = loadVault();
  const voterKey = Buffer.from(vault.voterDbKeyHex, 'hex');
  const voters = loadVoters();

  return voters.map((v) => {
    const profile = JSON.parse(decryptAesGcm(v.encrypted_profile, voterKey)) as {
      name: string;
      date_of_birth: string;
      address: string;
    };
    const maskName = (s: string) =>
      s
        .split(' ')
        .map((p) => (p.length <= 2 ? p : `${p[0]}${'*'.repeat(Math.min(p.length - 1, 5))}`))
        .join(' ');
    return {
      voter_id: v.voter_id,
      constituency_id: v.constituency_id,
      nameMasked: maskName(profile.name),
      dobMasked: `${profile.date_of_birth.slice(0, 4)}-**-**`,
      addressMasked: `Encrypted · ${profile.address.split(',').pop()?.trim() || 'Zone'}`,
      enrolledFingers: v.encrypted_templates.map((t) => t.fingerSlot),
      templateDigest: v.encrypted_templates[0]?.digestHash.slice(0, 14).toUpperCase() || '',
      has_voted: v.has_voted,
      encryptionAlgorithm: 'AES-256-GCM',
      enrolledAt: v.enrolled_at,
    };
  });
}

export function getDecryptedVotersForEnrollmentOfficer() {
  const vault = loadVault();
  const voterKey = Buffer.from(vault.voterDbKeyHex, 'hex');
  const voters = loadVoters();
  return voters.map((v) => {
    const profile = JSON.parse(decryptAesGcm(v.encrypted_profile, voterKey)) as {
      name: string;
      date_of_birth: string;
      address: string;
    };
    return {
      voter_id: v.voter_id,
      name: profile.name,
      date_of_birth: profile.date_of_birth,
      address: profile.address,
      constituency_id: v.constituency_id,
      enrolledFingers: v.encrypted_templates.map((t) => t.fingerSlot),
      has_voted: v.has_voted,
      templateDigest: v.encrypted_templates[0]?.digestHash.slice(0, 14).toUpperCase() || '',
      enrolledAt: v.enrolled_at,
    };
  });
}

export function enrollVoter(input: {
  voter_id: string;
  name: string;
  date_of_birth: string;
  address: string;
  constituency_id: string;
  fingerScans: Array<{ fingerSlot: FingerSlot; fingerSignal: string }>;
}): { ok: boolean; error?: string; code?: string; duplicateVoterId?: string; voter?: unknown } {
  const vault = loadVault();
  const state = loadState();
  const voterKey = Buffer.from(vault.voterDbKeyHex, 'hex');
  const indexKey = Buffer.from(vault.templateIndexKeyHex, 'hex');
  const voters = loadVoters();

  const voterIdClean = input.voter_id.trim().toUpperCase();
  if (!voterIdClean || !input.name.trim() || !input.date_of_birth.trim() || !input.address.trim()) {
    return { ok: false, error: 'All voter identity fields are required.' };
  }
  if (!state.constituencies.some((c) => c.id === input.constituency_id)) {
    return { ok: false, error: 'Selected constituency does not exist.' };
  }
  if (voters.some((v) => v.voter_id.toUpperCase() === voterIdClean)) {
    return { ok: false, code: 'DUPLICATE_ID', error: `Voter ID ${voterIdClean} is already enrolled.` };
  }
  if (!Array.isArray(input.fingerScans) || input.fingerScans.length < 2) {
    return {
      ok: false,
      error: 'At least two distinct fingers must be scanned to allow for injury or poor scan quality.',
    };
  }

  // Deduplicate within the same enrollment submission
  const uniqueSlots = new Set(input.fingerScans.map((f) => f.fingerSlot));
  if (uniqueSlots.size < 2) {
    return { ok: false, error: 'Please enroll two different finger positions (e.g. Right Thumb & Right Index).' };
  }

  const candidateTemplates = input.fingerScans.map((f) => {
    const template = deriveFingerprintTemplate(f.fingerSignal);
    const digestHash = crypto.createHmac('sha256', indexKey).update(template).digest('hex');
    return { fingerSlot: f.fingerSlot, template, digestHash };
  });

  // Check duplicate finger within same submission
  if (new Set(candidateTemplates.map((c) => c.digestHash)).size !== candidateTemplates.length) {
    return {
      ok: false,
      code: 'DUPLICATE_WITHIN_SUBMISSION',
      error: 'The same fingerprint signal was scanned twice. Please scan two distinct fingers.',
    };
  }

  // FR-03: Check against EVERY enrolled voter across ALL constituencies
  for (const existing of voters) {
    for (const exTpl of existing.encrypted_templates) {
      const decryptedExisting = decryptAesGcm(exTpl.templateBlob, voterKey);
      for (const cand of candidateTemplates) {
        const score = computeTemplateSimilarity(cand.template, decryptedExisting);
        if (exTpl.digestHash === cand.digestHash || score >= BIOMETRIC_MATCH_THRESHOLD) {
          appendAuditLog({
            event_type: 'DUPLICATE_ENROLLMENT_BLOCKED',
            severity: 'security',
            actor_role: 'enrollment_officer',
            constituency_id: input.constituency_id,
            summary: `Duplicate fingerprint detected during enrollment for candidate ${voterIdClean} (matched existing template). Enrollment rejected.`,
          });
          return {
            ok: false,
            code: 'DUPLICATE_FINGERPRINT',
            duplicateVoterId: existing.voter_id,
            error: `Duplicate fingerprint detected: this print is already registered under voter record ${existing.voter_id} (${existing.constituency_id}).`,
          };
        }
      }
    }
  }

  // Encrypt profile and biometric minutiae templates (never storing raw images)
  const encrypted_profile = encryptAesGcm(
    JSON.stringify({
      name: input.name.trim(),
      date_of_birth: input.date_of_birth.trim(),
      address: input.address.trim(),
    }),
    voterKey
  );

  const encrypted_templates = candidateTemplates.map((c) => ({
    fingerSlot: c.fingerSlot,
    templateBlob: encryptAesGcm(c.template, voterKey),
    digestHash: c.digestHash,
  }));

  const newRecord: StoredVoterRecord = {
    voter_id: voterIdClean,
    constituency_id: input.constituency_id,
    encrypted_profile,
    encrypted_templates,
    has_voted: false,
    enrolled_at: new Date().toISOString(),
  };

  voters.push(newRecord);
  saveVoters(voters);

  // Add to demo fixtures so operators can immediately test voting with newly enrolled voter!
  state.demoFixtures.unshift({
    label: `${input.name.trim()} (Newly Enrolled · ${input.constituency_id.replace('CONST-', '')})`,
    description: `${input.fingerScans.length} fingers enrolled · Ready to vote.`,
    voterId: voterIdClean,
    constituencyId: input.constituency_id,
    fingerSlot: input.fingerScans[0].fingerSlot,
    fingerSignal: input.fingerScans[0].fingerSignal,
    category: 'eligible',
  });
  saveState(state);

  appendAuditLog({
    event_type: 'VOTER_ENROLLED',
    severity: 'info',
    actor_role: 'enrollment_officer',
    constituency_id: input.constituency_id,
    summary: `Enrolled voter ${voterIdClean} with ${candidateTemplates.length} encrypted biometric templates (AES-256-GCM; no raw image stored).`,
  });

  return {
    ok: true,
    voter: {
      voter_id: newRecord.voter_id,
      constituency_id: newRecord.constituency_id,
      enrolledFingers: candidateTemplates.map((c) => c.fingerSlot),
      has_voted: false,
      templateDigest: candidateTemplates[0].digestHash.slice(0, 14).toUpperCase(),
      enrolledAt: newRecord.enrolled_at,
    },
  };
}

// ---------------------------------------------------------------------------
// Core Election Day Atomic Voting Flow (PRD Sec 6.2 & 6.3, FR-04..FR-11)
// ---------------------------------------------------------------------------

/**
 * Step 2A (FR-06, FR-07): Blind 1:N fingerprint identification against the
 * encrypted Voter Database. Returns the matched voter's own DB profile and
 * eligibility check WITHOUT receiving or linking any party choice.
 */
export function identifyVoterByFingerprint(input: {
  stationId: string;
  fingerSignal: string;
  deviceIdOverride?: string;
  livenessDetected?: boolean;
}) {
  const startTime = Date.now();
  const state = loadState();
  const vault = loadVault();
  const voterKey = Buffer.from(vault.voterDbKeyHex, 'hex');

  const station = state.stations.find((s) => s.id === input.stationId);
  if (!station) {
    return {
      ok: false,
      code: 'DEVICE_UNAUTHORIZED' as const,
      message: 'Polling station not recognized.',
      elapsedMs: Date.now() - startTime,
    };
  }
  const stationConstituency = state.constituencies.find((c) => c.id === station.constituencyId);

  if (state.pollingStatus !== 'open') {
    return {
      ok: false,
      code: 'POLLING_CLOSED' as const,
      message: 'Polling is currently closed. No voters can be checked in.',
      elapsedMs: Date.now() - startTime,
    };
  }

  if (!state.networkOnline) {
    return {
      ok: false,
      code: 'NETWORK_OFFLINE' as const,
      message: 'Connection to database server lost. Biometric lookup paused until link resumes.',
      elapsedMs: Date.now() - startTime,
    };
  }

  const effectiveDeviceId = input.deviceIdOverride || station.deviceId;
  const device = state.devices.find((d) => d.id === effectiveDeviceId);
  if (!device || !device.authorized) {
    appendAuditLog({
      event_type: 'UNAUTHORIZED_DEVICE_REJECTED',
      severity: 'security',
      actor_role: 'system',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: `Blocked 1:N scan from unauthorized biometric device (${effectiveDeviceId || 'unknown'}).`,
    });
    return {
      ok: false,
      code: 'DEVICE_UNAUTHORIZED' as const,
      message: 'Biometric device is not authorized for this polling station.',
      elapsedMs: Date.now() - startTime,
    };
  }

  if (device.status === 'failed') {
    return {
      ok: false,
      code: 'DEVICE_FAILED' as const,
      message: `Biometric device ${device.serialNumber} has failed. Ask the polling officer to swap in the standby unit.`,
      elapsedMs: Date.now() - startTime,
    };
  }

  if (input.livenessDetected === false) {
    appendAuditLog({
      event_type: 'LIVENESS_CHECK_FAILED',
      severity: 'security',
      actor_role: 'system',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: 'Biometric sensor liveness detection failed during voter identification.',
    });
    return {
      ok: false,
      code: 'LIVENESS_FAILED' as const,
      message: 'Liveness detection failed. Place a live thumb firmly on the optical scanner and retry.',
      elapsedMs: Date.now() - startTime,
    };
  }

  const cleanSignal = (input.fingerSignal || '').trim();
  if (!cleanSignal) {
    return {
      ok: false,
      code: 'NO_MATCH' as const,
      message: 'No thumb impression captured. Please place a registered finger on the scanner.',
      elapsedMs: Date.now() - startTime,
    };
  }

  const probeTemplate = deriveFingerprintTemplate(cleanSignal);
  const voters = loadVoters();
  let matchedVoter: StoredVoterRecord | null = null;
  let matchedFingerSlot: FingerSlot | undefined;
  let bestScore = 0;

  // Search booth constituency first, then global fallback to catch wrong-booth records
  const constituencyVoters = voters.filter((v) => v.constituency_id === station.constituencyId);
  const otherVoters = voters.filter((v) => v.constituency_id !== station.constituencyId);

  for (const group of [constituencyVoters, otherVoters]) {
    for (const voter of group) {
      for (const tpl of voter.encrypted_templates) {
        const decryptedTemplate = decryptAesGcm(tpl.templateBlob, voterKey);
        const score = computeTemplateSimilarity(probeTemplate, decryptedTemplate);
        if (score > bestScore) {
          bestScore = score;
          if (score >= BIOMETRIC_MATCH_THRESHOLD) {
            matchedVoter = voter;
            matchedFingerSlot = tpl.fingerSlot;
          }
        }
      }
    }
    if (matchedVoter) break;
  }

  const elapsedMs = Math.max(Date.now() - startTime, 95);

  if (!matchedVoter) {
    const used = (state.failedAttemptCounters[station.id] || 0) + 1;
    state.failedAttemptCounters[station.id] = used;

    if (used >= 3) {
      state.failedAttemptCounters[station.id] = 0;
      const referralId = `REF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      state.referrals.unshift({
        id: referralId,
        station_id: station.id,
        constituency_id: station.constituencyId,
        attempts_made: used,
        reason: 'no_match_after_3_attempts',
        status: 'pending',
        created_at: new Date().toISOString(),
      });
      saveState(state);
      appendAuditLog({
        event_type: 'VOTER_REFERRED_TO_OFFICER',
        severity: 'warning',
        actor_role: 'system',
        station_id: station.id,
        constituency_id: station.constituencyId,
        summary: `3 consecutive unmatched thumb impressions. Case ${referralId} referred to Polling Officer.`,
      });
      return {
        ok: false,
        code: 'REFERRED_TO_OFFICER' as const,
        message: 'Thumb impression did not match any enrolled record after 3 attempts. Referred to Polling Officer.',
        attemptsUsed: used,
        attemptsRemaining: 0,
        referralId,
        elapsedMs,
      };
    }

    saveState(state);
    appendAuditLog({
      event_type: 'BIOMETRIC_NO_MATCH',
      severity: 'warning',
      actor_role: 'system',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: `Biometric 1:N lookup failed (attempt ${used} of 3). No matching enrolled template found.`,
    });
    return {
      ok: false,
      code: 'NO_MATCH' as const,
      message: `No matching voter record found for this thumb impression (${3 - used} attempt${3 - used === 1 ? '' : 's'} remaining).`,
      attemptsUsed: used,
      attemptsRemaining: 3 - used,
      elapsedMs,
    };
  }

  state.failedAttemptCounters[station.id] = 0;
  const profile = JSON.parse(decryptAesGcm(matchedVoter.encrypted_profile, voterKey)) as {
    name: string;
    date_of_birth: string;
    address: string;
  };
  const voterConst = state.constituencies.find((c) => c.id === matchedVoter!.constituency_id);

  const voterPayload = {
    voter_id: matchedVoter.voter_id,
    name: profile.name,
    date_of_birth: profile.date_of_birth,
    address: profile.address,
    constituency_id: matchedVoter.constituency_id,
    constituency_name: voterConst?.name || matchedVoter.constituency_id,
    enrolledFingers: matchedVoter.encrypted_templates.map((t) => t.fingerSlot),
    has_voted: matchedVoter.has_voted,
  };

  if (matchedVoter.constituency_id !== station.constituencyId) {
    saveState(state);
    return {
      ok: false,
      code: 'WRONG_CONSTITUENCY' as const,
      message: `Matched voter is registered in ${voterConst?.name || matchedVoter.constituency_id}, not ${stationConstituency?.name || station.constituencyId}.`,
      matchScorePercent: bestScore,
      matchedFingerSlot,
      elapsedMs,
      voter: voterPayload,
    };
  }

  if (matchedVoter.has_voted) {
    state.duplicateAttemptsBlocked += 1;
    saveState(state);
    appendAuditLog({
      event_type: 'DUPLICATE_VOTE_BLOCKED',
      severity: 'security',
      actor_role: 'system',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: `Blocked duplicate vote attempt by matched voter ${matchedVoter.voter_id} (already voted).`,
    });
    return {
      ok: false,
      code: 'ALREADY_VOTED' as const,
      message: 'This voter has already cast a vote. Duplicate voting is blocked across all stations.',
      matchScorePercent: bestScore,
      matchedFingerSlot,
      elapsedMs,
      voter: voterPayload,
    };
  }

  saveState(state);
  appendAuditLog({
    event_type: 'BIOMETRIC_MATCH_VERIFIED',
    severity: 'info',
    actor_role: 'system',
    station_id: station.id,
    constituency_id: station.constituencyId,
    summary: `1:N fingerprint lookup matched enrolled record ${matchedVoter.voter_id} (${bestScore}% confidence, ${elapsedMs}ms). Eligible to cast vote.`,
  });

  return {
    ok: true,
    code: 'MATCH_FOUND' as const,
    message: 'Thumb impression matched enrolled voter profile. Eligible to cast selected vote.',
    matchScorePercent: bestScore,
    matchedFingerSlot,
    elapsedMs,
    voter: voterPayload,
  };
}

export function processCastVote(input: {
  stationId: string;
  encryptedBallotBase64: string; // Encrypted CLIENT-SIDE with RSA-OAEP-256 public key (FR-10)!
  fingerSignal?: string;
  altToken?: string;
  deviceIdOverride?: string; // Used to test unauthorized/failed devices
  livenessDetected?: boolean;
  simulateInterrupt?: boolean;
}) {
  const startTime = Date.now();
  const state = loadState();
  const vault = loadVault();
  const voterKey = Buffer.from(vault.voterDbKeyHex, 'hex');
  const ballotIntegrityKey = Buffer.from(vault.ballotIntegrityKeyHex, 'hex');

  const station = state.stations.find((s) => s.id === input.stationId);
  if (!station) {
    return {
      ok: false,
      code: 'DEVICE_UNAUTHORIZED' as const,
      message: 'Polling station not recognized.',
      elapsedMs: Date.now() - startTime,
    };
  }

  const stationConstituency = state.constituencies.find((c) => c.id === station.constituencyId);

  // Check Polling Status
  if (state.pollingStatus !== 'open') {
    return {
      ok: false,
      code: 'POLLING_CLOSED' as const,
      message: 'Polling is currently closed. No further ballots can be accepted.',
      elapsedMs: Date.now() - startTime,
      transactionStatus: 'not_started' as const,
    };
  }

  // Check Network Connection (FR-05, Sec 6.3)
  if (!state.networkOnline) {
    appendAuditLog({
      event_type: 'VOTE_PAUSED_NETWORK_OUTAGE',
      severity: 'warning',
      actor_role: 'system',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: 'Biometric vote submission paused because the secure private network link to the database server is offline.',
    });
    return {
      ok: false,
      code: 'NETWORK_OFFLINE' as const,
      message: 'Connection to database server lost. Voting is paused; no vote has been recorded as cast.',
      elapsedMs: Date.now() - startTime,
      transactionStatus: 'not_started' as const,
    };
  }

  // Check Device Authorization & Health (FR-04, Sec 6.3)
  const effectiveDeviceId = input.deviceIdOverride || station.deviceId;
  const device = state.devices.find((d) => d.id === effectiveDeviceId);
  if (!device || !device.authorized) {
    appendAuditLog({
      event_type: 'UNAUTHORIZED_DEVICE_REJECTED',
      severity: 'security',
      actor_role: 'system',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: `Blocked capture from unauthorized biometric device (${effectiveDeviceId || 'unknown'}).`,
    });
    return {
      ok: false,
      code: 'DEVICE_UNAUTHORIZED' as const,
      message: 'Biometric device is not authorized for this polling station. Contact the polling officer.',
      elapsedMs: Date.now() - startTime,
      transactionStatus: 'not_started' as const,
    };
  }

  if (device.status === 'failed') {
    appendAuditLog({
      event_type: 'DEVICE_FAILURE_ENCOUNTERED',
      severity: 'warning',
      actor_role: 'polling_officer',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: `Biometric scanner ${device.serialNumber} reported a hardware fault. Voting paused until standby device replacement.`,
    });
    return {
      ok: false,
      code: 'DEVICE_FAILED' as const,
      message: `Biometric device ${device.serialNumber} has failed. Please ask the polling officer to swap in the standby device.`,
      elapsedMs: Date.now() - startTime,
      transactionStatus: 'not_started' as const,
    };
  }

  // Check Liveness Detection (Sec 13: mitigate fake fingerprints)
  if (input.livenessDetected === false) {
    appendAuditLog({
      event_type: 'LIVENESS_CHECK_FAILED',
      severity: 'security',
      actor_role: 'system',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: 'Biometric sensor liveness detection failed (possible spoof or dry/inactive scan).',
    });
    return {
      ok: false,
      code: 'LIVENESS_FAILED' as const,
      message: 'Liveness detection failed. Place a live finger firmly on the optical scanner and try again.',
      elapsedMs: Date.now() - startTime,
      transactionStatus: 'not_started' as const,
    };
  }

  // Validate encrypted ballot payload presence (FR-10)
  if (!input.encryptedBallotBase64 || input.encryptedBallotBase64.length < 100) {
    return {
      ok: false,
      code: 'TRANSACTION_ROLLED_BACK' as const,
      message: 'Encrypted ballot payload is missing or malformed.',
      elapsedMs: Date.now() - startTime,
      transactionStatus: 'not_started' as const,
    };
  }

  const voters = loadVoters();
  let matchedVoter: StoredVoterRecord | null = null;
  let matchScore = 100;
  let usedAltTokenEntry: SystemState['altTokens'][number] | null = null;

  // Path A: Supervised Alternative Verification Token (Accessibility, Sec 11)
  if (input.altToken && input.altToken.trim()) {
    const tokenHash = sha256Hex(input.altToken.trim().toUpperCase());
    const found = state.altTokens.find((t) => t.tokenHash === tokenHash);
    if (!found || found.used) {
      return {
        ok: false,
        code: 'INVALID_ALT_TOKEN' as const,
        message: 'Alternative verification token is invalid or has already been redeemed.',
        elapsedMs: Date.now() - startTime,
        transactionStatus: 'not_started' as const,
      };
    }
    if (found.constituencyId !== station.constituencyId) {
      return {
        ok: false,
        code: 'WRONG_CONSTITUENCY' as const,
        message: 'This supervised token was issued for a different constituency.',
        elapsedMs: Date.now() - startTime,
        transactionStatus: 'not_started' as const,
      };
    }
    usedAltTokenEntry = found;
  } else {
    // Path B: 1:N Biometric Fingerprint Identification (FR-06)
    if (!input.fingerSignal || !input.fingerSignal.trim()) {
      return {
        ok: false,
        code: 'NO_MATCH' as const,
        message: 'No fingerprint signal captured. Please place your finger on the scanner.',
        elapsedMs: Date.now() - startTime,
        transactionStatus: 'not_started' as const,
      };
    }

    const probeTemplate = deriveFingerprintTemplate(input.fingerSignal);
    let bestScore = 0;

    // First narrow search by constituency (PRD Sec 13 mitigation), then fallback globally
    // so we can accurately detect WRONG_CONSTITUENCY voters!
    const constituencyVoters = voters.filter((v) => v.constituency_id === station.constituencyId);
    const otherVoters = voters.filter((v) => v.constituency_id !== station.constituencyId);

    for (const group of [constituencyVoters, otherVoters]) {
      for (const voter of group) {
        for (const tpl of voter.encrypted_templates) {
          const decryptedTemplate = decryptAesGcm(tpl.templateBlob, voterKey);
          const score = computeTemplateSimilarity(probeTemplate, decryptedTemplate);
          if (score > bestScore) {
            bestScore = score;
            if (score >= BIOMETRIC_MATCH_THRESHOLD) {
              matchedVoter = voter;
              matchScore = score;
            }
          }
        }
      }
      if (matchedVoter) break;
    }

    if (!matchedVoter) {
      const used = (state.failedAttemptCounters[station.id] || 0) + 1;
      state.failedAttemptCounters[station.id] = used;

      if (used >= 3) {
        state.failedAttemptCounters[station.id] = 0;
        const referralId = `REF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        const referral: ReferralCase = {
          id: referralId,
          station_id: station.id,
          constituency_id: station.constituencyId,
          attempts_made: used,
          reason: 'no_match_after_3_attempts',
          status: 'pending',
          created_at: new Date().toISOString(),
        };
        state.referrals.unshift(referral);
        saveState(state);

        appendAuditLog({
          event_type: 'VOTER_REFERRED_TO_OFFICER',
          severity: 'warning',
          actor_role: 'system',
          station_id: station.id,
          constituency_id: station.constituencyId,
          summary: `3 consecutive unmatched fingerprint attempts. Case ${referralId} referred to Polling Officer for supervised review.`,
        });

        return {
          ok: false,
          code: 'REFERRED_TO_OFFICER' as const,
          message: 'Fingerprint could not be matched after 3 attempts. Session referred to the Polling Officer for supervised verification.',
          attemptsUsed: used,
          attemptsRemaining: 0,
          referralId,
          elapsedMs: Date.now() - startTime,
          transactionStatus: 'not_started' as const,
        };
      }

      saveState(state);
      appendAuditLog({
        event_type: 'BIOMETRIC_NO_MATCH',
        severity: 'warning',
        actor_role: 'system',
        station_id: station.id,
        constituency_id: station.constituencyId,
        summary: `Biometric 1:N match failed (attempt ${used} of 3). Best similarity score below acceptance threshold.`,
      });

      return {
        ok: false,
        code: 'NO_MATCH' as const,
        message: `Fingerprint not matched. Please reposition a registered finger (${3 - used} attempt${3 - used === 1 ? '' : 's'} remaining).`,
        attemptsUsed: used,
        attemptsRemaining: 3 - used,
        elapsedMs: Date.now() - startTime,
        transactionStatus: 'not_started' as const,
      };
    }

    // Reset failed counter on match
    state.failedAttemptCounters[station.id] = 0;

    // FR-07: Check Constituency Eligibility
    if (matchedVoter.constituency_id !== station.constituencyId) {
      const voterConst = state.constituencies.find((c) => c.id === matchedVoter!.constituency_id);
      saveState(state);
      appendAuditLog({
        event_type: 'WRONG_CONSTITUENCY_REJECTED',
        severity: 'warning',
        actor_role: 'system',
        station_id: station.id,
        constituency_id: station.constituencyId,
        summary: `Rejected ballot attempt: voter ${matchedVoter.voter_id} is registered in ${voterConst?.name || matchedVoter.constituency_id}, not ${stationConstituency?.name || station.constituencyId}.`,
      });
      return {
        ok: false,
        code: 'WRONG_CONSTITUENCY' as const,
        message: `Wrong constituency. Registered in ${voterConst?.name || matchedVoter.constituency_id}; this station serves ${stationConstituency?.name || station.constituencyId}.`,
        voterConstituencyName: voterConst?.name,
        stationConstituencyName: stationConstituency?.name,
        matchScorePercent: matchScore,
        elapsedMs: Date.now() - startTime,
        transactionStatus: 'not_started' as const,
      };
    }

    // FR-09: Block Duplicate Vote Across All Polling Stations
    if (matchedVoter.has_voted) {
      state.duplicateAttemptsBlocked += 1;
      saveState(state);
      appendAuditLog({
        event_type: 'DUPLICATE_VOTE_BLOCKED',
        severity: 'security',
        actor_role: 'system',
        station_id: station.id,
        constituency_id: station.constituencyId,
        summary: `Blocked duplicate vote attempt by voter ${matchedVoter.voter_id} (already marked as having voted).`,
      });
      return {
        ok: false,
        code: 'ALREADY_VOTED' as const,
        message: 'Vote rejected: this voter is already marked as having voted. Duplicate votes are strictly blocked across all polling stations.',
        matchScorePercent: matchScore,
        elapsedMs: Date.now() - startTime,
        transactionStatus: 'not_started' as const,
      };
    }
  }

  // -------------------------------------------------------------------------
  // FR-08, FR-10, FR-11: ATOMIC DUAL-DATABASE COMMIT (All or Nothing)
  // Identity is separated from the ballot inside this transaction boundary.
  // -------------------------------------------------------------------------
  const votersSnapshot = structuredClone(voters);
  const ballots = loadBallots();
  const ballotsSnapshot = structuredClone(ballots);

  try {
    // 1. Mark voter as having voted in Voter DB (or consume single-use alt token)
    let verifiedNameForNotice = 'Supervised Alternative Voter';
    if (matchedVoter) {
      const idx = voters.findIndex((v) => v.voter_id === matchedVoter!.voter_id);
      voters[idx].has_voted = true;
      const profile = JSON.parse(decryptAesGcm(voters[idx].encrypted_profile, voterKey)) as { name: string };
      verifiedNameForNotice = profile.name;
    } else if (usedAltTokenEntry) {
      usedAltTokenEntry.used = true;
      const ref = state.referrals.find((r) => r.id === usedAltTokenEntry!.referralId);
      if (ref) ref.alt_token_used = true;
    }

    // 2. Construct completely anonymous Ballot DB record (NO voter_id, NO timestamp)
    const ballot_id = randomBallotId();
    const newBallot: StoredBallotRecord = {
      ballot_id,
      constituency_id: station.constituencyId,
      encrypted_vote: input.encryptedBallotBase64,
      integrity_code: computeBallotIntegrityCode(
        {
          ballot_id,
          constituency_id: station.constituencyId,
          encrypted_vote: input.encryptedBallotBase64,
        },
        ballotIntegrityKey
      ),
      encryption_scheme: 'RSA-OAEP-256',
    };

    // Simulate mid-transaction failure to prove atomic rollback (PRD Sec 12)
    if (input.simulateInterrupt) {
      throw new Error('Simulated mid-commit link interruption');
    }

    // Insert ballot at a RANDOM index so storage order NEVER matches voting order (PRD Sec 10)
    const insertIdx = crypto.randomInt(0, ballots.length + 1);
    ballots.splice(insertIdx, 0, newBallot);

    // Commit both isolated stores
    saveVoters(voters);
    saveBallots(ballots);

    const elapsedMs = Math.max(Date.now() - startTime, 120);
    state.matchDurationsMs.push(elapsedMs);
    if (state.matchDurationsMs.length > 50) state.matchDurationsMs.shift();
    saveState(state);

    // FR-13: Log event WITHOUT recording any voter's choice!
    appendAuditLog({
      event_type: usedAltTokenEntry ? 'VOTE_CAST_ALT_VERIFICATION' : 'VOTE_CAST_CONFIRMED',
      severity: 'info',
      actor_role: 'voter',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: usedAltTokenEntry
        ? `Anonymous ballot committed via supervised alternative token (${elapsedMs}ms). Identity separated from ballot DB.`
        : `Atomic dual-database commit succeeded (${elapsedMs}ms). Voter eligibility updated; encrypted ballot stored anonymously with zero link.`,
    });

    const receiptCode = `RC-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    return {
      ok: true,
      code: 'VOTE_CONFIRMED' as const,
      message: 'Your vote has been encrypted and securely recorded. Your identity and choice remain permanently separated.',
      elapsedMs,
      receiptCode,
      matchScorePercent: usedAltTokenEntry ? undefined : matchScore,
      transactionStatus: 'committed' as const,
      // Neutral notice: never includes party choice alongside voter identity!
      voterVerifiedName: verifiedNameForNotice,
    };
  } catch (err) {
    // Full atomic rollback: restore both isolated DBs to pre-transaction snapshot
    saveVoters(votersSnapshot);
    saveBallots(ballotsSnapshot);

    const elapsedMs = Date.now() - startTime;
    appendAuditLog({
      event_type: 'ATOMIC_TRANSACTION_ROLLED_BACK',
      severity: 'security',
      actor_role: 'system',
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: `Interrupted commit rolled back cleanly (${(err as Error).message}). Voter status unchanged and no partial ballot written.`,
    });

    return {
      ok: false,
      code: 'TRANSACTION_ROLLED_BACK' as const,
      message: 'Transaction interrupted before confirmation. Atomic rollback restored both databases: no partial ballot saved and voter remains eligible to vote.',
      elapsedMs,
      transactionStatus: 'rolled_back' as const,
    };
  }
}

// ---------------------------------------------------------------------------
// Polling Officer Operations (Referrals, Alternative Tokens, Device Swap)
// ---------------------------------------------------------------------------

export function getReferrals() {
  return loadState().referrals;
}

export function resolveReferral(
  referralId: string,
  action: 'approve_alt_token' | 'reject',
  officerNote: string
): { ok: boolean; error?: string; issuedAltToken?: string; referral?: ReferralCase } {
  const state = loadState();
  const ref = state.referrals.find((r) => r.id === referralId);
  if (!ref) return { ok: false, error: 'Referral case not found.' };
  if (ref.status !== 'pending') return { ok: false, error: 'Referral case has already been resolved.' };

  ref.resolved_at = new Date().toISOString();
  ref.resolved_by_note = officerNote.trim() || 'Secondary government photo ID inspected in person.';

  if (action === 'approve_alt_token') {
    const rawToken = `ALT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const tokenHash = sha256Hex(rawToken);
    const tokenMasked = `${rawToken.slice(0, 6)}****`;
    ref.status = 'approved_alt_token';
    ref.alt_token_masked = tokenMasked;
    ref.alt_token_used = false;

    state.altTokens.push({
      tokenHash,
      tokenMasked,
      referralId: ref.id,
      constituencyId: ref.constituency_id,
      stationId: ref.station_id,
      used: false,
      issuedAt: new Date().toISOString(),
    });
    saveState(state);

    appendAuditLog({
      event_type: 'ALT_VERIFICATION_TOKEN_ISSUED',
      severity: 'info',
      actor_role: 'polling_officer',
      station_id: ref.station_id,
      constituency_id: ref.constituency_id,
      summary: `Supervised alternative verification approved for referral ${ref.id}. Single-use anonymous ballot token issued (officer cannot view choice).`,
    });

    return { ok: true, issuedAltToken: rawToken, referral: ref };
  }

  ref.status = 'rejected';
  saveState(state);
  appendAuditLog({
    event_type: 'REFERRAL_REJECTED',
    severity: 'warning',
    actor_role: 'polling_officer',
    station_id: ref.station_id,
    constituency_id: ref.constituency_id,
    summary: `Referral ${ref.id} rejected after officer identity review.`,
  });
  return { ok: true, referral: ref };
}

export function createManualReferral(stationId: string, reason: ReferralCase['reason']) {
  const state = loadState();
  const station = state.stations.find((s) => s.id === stationId);
  if (!station) return { ok: false, error: 'Station not found.' };
  const id = `REF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const referral: ReferralCase = {
    id,
    station_id: station.id,
    constituency_id: station.constituencyId,
    attempts_made: 3,
    reason,
    status: 'pending',
    created_at: new Date().toISOString(),
  };
  state.referrals.unshift(referral);
  saveState(state);
  appendAuditLog({
    event_type: 'MANUAL_ASSISTANCE_REFERRED',
    severity: 'info',
    actor_role: 'polling_officer',
    station_id: station.id,
    constituency_id: station.constituencyId,
    summary: `Voter referred (${reason.replace(/_/g, ' ')}) as case ${id} for supervised alternative verification.`,
  });
  return { ok: true, referral };
}

// ---------------------------------------------------------------------------
// System Administrator Operations (No Ballot Decryption!)
// ---------------------------------------------------------------------------

export function getBallotsEncryptedOnly() {
  const vault = loadVault();
  const integrityKey = Buffer.from(vault.ballotIntegrityKeyHex, 'hex');
  const ballots = loadBallots();

  // Strictly opaque ciphertexts — NEVER decrypted for System Admin
  return ballots.map((b) => {
    const valid = verifyBallotIntegrityCode(b, integrityKey);
    return {
      ballot_id: b.ballot_id,
      constituency_id: b.constituency_id,
      encrypted_vote_preview: `${b.encrypted_vote.slice(0, 36)}…${b.encrypted_vote.slice(-18)}`,
      encrypted_vote_length: b.encrypted_vote.length,
      ciphertext_hash: sha256Hex(b.encrypted_vote).slice(0, 16).toUpperCase(),
      integrity_code: `${b.integrity_code.slice(0, 18).toUpperCase()}…`,
      encryption_scheme: b.encryption_scheme,
      integrity_status: valid ? ('valid' as const) : ('tampered' as const),
    };
  });
}

export function toggleNetworkStatus(online: boolean, actorRole: UserRole) {
  const state = loadState();
  state.networkOnline = online;
  state.stations = state.stations.map((s) => ({
    ...s,
    status: state.pollingStatus === 'closed' ? 'closed' : online ? 'active' : 'paused',
  }));
  saveState(state);

  appendAuditLog({
    event_type: online ? 'NETWORK_LINK_RESTORED' : 'NETWORK_LINK_LOST',
    severity: online ? 'info' : 'warning',
    actor_role: actorRole,
    summary: online
      ? 'Secure private network connection restored. Polling stations resumed safely.'
      : 'Secure private network link disconnected. All stations paused; no unconfirmed votes accepted.',
  });
  return { ok: true, networkOnline: state.networkOnline };
}

export function simulateDeviceFailureOrSwap(
  stationId: string,
  action: 'fail' | 'swap_standby',
  actorRole: UserRole
) {
  const state = loadState();
  const station = state.stations.find((s) => s.id === stationId);
  if (!station) return { ok: false, error: 'Station not found.' };

  if (action === 'fail') {
    const device = state.devices.find((d) => d.id === station.deviceId);
    if (device) {
      device.status = 'failed';
      device.lastHeartbeat = new Date().toISOString();
    }
    saveState(state);
    appendAuditLog({
      event_type: 'DEVICE_FAILURE_LOGGED',
      severity: 'warning',
      actor_role: actorRole,
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: `Biometric device ${device?.serialNumber || station.deviceId} flagged as failed. Ready for standby replacement.`,
    });
    return { ok: true, message: `Device ${device?.serialNumber} marked failed.` };
  }

  // Swap with standby or restore original
  const currentDevice = state.devices.find((d) => d.id === station.deviceId);
  const standby = state.devices.find((d) => d.status === 'standby' && d.authorized);
  if (standby) {
    if (currentDevice) {
      currentDevice.status = 'standby';
      currentDevice.stationId = 'RESERVE';
    }
    standby.status = 'online';
    standby.stationId = station.id;
    standby.lastHeartbeat = new Date().toISOString();
    station.deviceId = standby.id;
    saveState(state);

    appendAuditLog({
      event_type: 'DEVICE_REPLACED_RESUMED',
      severity: 'info',
      actor_role: actorRole,
      station_id: station.id,
      constituency_id: station.constituencyId,
      summary: `Swapped failed scanner with authorized standby device ${standby.serialNumber}. Station resumed.`,
    });
    return { ok: true, message: `Replaced with authorized standby device ${standby.serialNumber}.` };
  }

  if (currentDevice) {
    currentDevice.status = 'online';
    currentDevice.lastHeartbeat = new Date().toISOString();
    saveState(state);
    return { ok: true, message: `Device ${currentDevice.serialNumber} restored online.` };
  }
  return { ok: false, error: 'No standby device available.' };
}

export function toggleSimulatedTamper(enable: boolean): { ok: boolean; message: string; tamperedCount: number } {
  const state = loadState();
  const ballots = loadBallots();
  const vault = loadVault();
  const integrityKey = Buffer.from(vault.ballotIntegrityKeyHex, 'hex');

  if (enable) {
    if (state.tamperedBackup) {
      return { ok: true, message: 'Tamper simulation already active.', tamperedCount: 1 };
    }
    if (ballots.length === 0) {
      return { ok: false, message: 'No ballots in database to simulate tampering.', tamperedCount: 0 };
    }
    const target = ballots[0];
    state.tamperedBackup = {
      ballotId: target.ballot_id,
      originalEncryptedVote: target.encrypted_vote,
    };
    // Flip first character of base64 ciphertext to demonstrate HMAC detection
    const mutated =
      (target.encrypted_vote[0] === 'A' ? 'B' : 'A') + target.encrypted_vote.slice(1);
    target.encrypted_vote = mutated;
    saveBallots(ballots);
    saveState(state);

    appendAuditLog({
      event_type: 'INTEGRITY_TAMPER_TEST_DETECTED',
      severity: 'security',
      actor_role: 'system_admin',
      summary: `Simulated single-byte alteration on ballot ${target.ballot_id}. HMAC-SHA256 integrity verifier flagged record immediately.`,
    });
    return {
      ok: true,
      message: `Simulated 1-byte modification on ${target.ballot_id}. Integrity verification detects the alteration.`,
      tamperedCount: 1,
    };
  }

  if (state.tamperedBackup) {
    const idx = ballots.findIndex((b) => b.ballot_id === state.tamperedBackup!.ballotId);
    if (idx !== -1) {
      ballots[idx].encrypted_vote = state.tamperedBackup.originalEncryptedVote;
      saveBallots(ballots);
    }
    const restoredId = state.tamperedBackup.ballotId;
    state.tamperedBackup = null;
    saveState(state);
    appendAuditLog({
      event_type: 'INTEGRITY_TAMPER_TEST_RESTORED',
      severity: 'info',
      actor_role: 'system_admin',
      summary: `Restored ballot ${restoredId} from verified immutable backup snapshot. All integrity codes valid.`,
    });
  }
  const tamperedCount = loadBallots().filter((b) => !verifyBallotIntegrityCode(b, integrityKey)).length;
  return { ok: true, message: 'All ballot integrity codes restored and verified valid.', tamperedCount };
}

export function getAuditLogEntries() {
  const log = loadAuditLog();
  const chain = verifyAuditChain();
  return { entries: [...log].reverse(), chain };
}

// ---------------------------------------------------------------------------
// Election Authority Operations (Polling Control + 2-of-3 Threshold Tally)
// ---------------------------------------------------------------------------

export function setPollingStatus(status: 'open' | 'closed') {
  const state = loadState();
  state.pollingStatus = status;
  state.stations = state.stations.map((s) => ({
    ...s,
    status: status === 'closed' ? 'closed' : state.networkOnline ? 'active' : 'paused',
  }));
  if (status === 'open') {
    state.tally = null;
    state.custodianApprovals = {};
  }
  saveState(state);

  appendAuditLog({
    event_type: status === 'closed' ? 'POLLING_CLOSED' : 'POLLING_REOPENED',
    severity: 'security',
    actor_role: 'election_authority',
    summary:
      status === 'closed'
        ? 'Election Authority closed polling across all constituencies. Multi-custodian decryption ceremony is now eligible.'
        : 'Election Authority opened polling across all constituencies. Tally remains sealed.',
  });
  return { ok: true, pollingStatus: status };
}

export function getPilotCustodianEscrowShares() {
  const vault = loadVault();
  return vault.custodians.map((c) => ({
    id: c.id,
    name: c.name,
    title: c.title,
    shareIndex: c.shareIndex,
    shareFingerprint: c.shareFingerprint,
    shareValue: c.pilotEscrowShare,
  }));
}

export function submitCustodianApproval(custodianId: string, providedShare: string) {
  const state = loadState();
  const vault = loadVault();

  if (state.pollingStatus !== 'closed') {
    return { ok: false, error: 'Polling must be closed before officials can submit key shares.' };
  }
  const custodian = vault.custodians.find((c) => c.id === custodianId);
  if (!custodian) {
    return { ok: false, error: 'Authorized custodian not found.' };
  }
  const cleanShare = providedShare.trim().toUpperCase();
  if (!cleanShare) {
    return { ok: false, error: 'Please provide a valid Shamir key share.' };
  }

  // Validate share fingerprint matches this custodian
  const providedFp = sha256Hex(cleanShare).slice(0, 12).toUpperCase();
  if (providedFp !== custodian.shareFingerprint) {
    appendAuditLog({
      event_type: 'INVALID_KEY_SHARE_SUBMITTED',
      severity: 'security',
      actor_role: 'election_authority',
      summary: `Invalid decryption key share rejected for custodian ${custodian.name}.`,
    });
    return { ok: false, error: 'Key share fingerprint does not match this custodian’s authorized escrow.' };
  }

  state.custodianApprovals[custodianId] = cleanShare;
  saveState(state);

  appendAuditLog({
    event_type: 'CUSTODIAN_SHARE_APPROVED',
    severity: 'security',
    actor_role: 'election_authority',
    summary: `Custodian ${custodian.name} (${custodian.title}) verified key share #${custodian.shareIndex} (${Object.keys(state.custodianApprovals).length}/2 minimum quorum met? ${Object.keys(state.custodianApprovals).length >= 2 ? 'Yes' : 'No'}).`,
  });

  return {
    ok: true,
    approvalsCount: Object.keys(state.custodianApprovals).length,
  };
}

export function clearCustodianApprovals() {
  const state = loadState();
  state.custodianApprovals = {};
  state.tally = null;
  saveState(state);
  return { ok: true };
}

export function decryptAndComputeTally(): { ok: boolean; error?: string; tally?: TallyResult } {
  const state = loadState();
  const vault = loadVault();
  const ballots = loadBallots();
  const voters = loadVoters();
  const integrityKey = Buffer.from(vault.ballotIntegrityKeyHex, 'hex');

  if (state.pollingStatus !== 'closed') {
    return { ok: false, error: 'FR-12 violation blocked: ballots cannot be counted while polling is open.' };
  }

  const submittedShares = Object.values(state.custodianApprovals);
  if (submittedShares.length < 2) {
    return {
      ok: false,
      error: 'At least 2 authorized Election Authority custodians must verify their key shares before decryption.',
    };
  }

  // Reconstruct the 32-byte KEK strictly in memory using Lagrange interpolation over GF(256)
  let kek: Buffer | null = null;
  try {
    kek = combineSharesShamir(submittedShares.slice(0, 2));
    const privateKeyPem = decryptAesGcm(vault.encryptedPrivateKeyPem, kek);

    // Check ballot integrity codes first
    let integrityFailures = 0;
    const perConstituency = new Map<string, Map<string, number>>();
    const overall = new Map<string, number>();

    for (const c of state.constituencies) {
      const m = new Map<string, number>();
      for (const p of state.parties) m.set(p.id, 0);
      perConstituency.set(c.id, m);
    }
    for (const p of state.parties) overall.set(p.id, 0);

    let decryptedCount = 0;
    for (const ballot of ballots) {
      if (!verifyBallotIntegrityCode(ballot, integrityKey)) {
        integrityFailures += 1;
        continue;
      }
      const plaintext = decryptVoteWithPrivateKey(ballot.encrypted_vote, privateKeyPem);
      const parsed = JSON.parse(plaintext) as { partyId: string };
      if (!overall.has(parsed.partyId)) continue;

      overall.set(parsed.partyId, (overall.get(parsed.partyId) || 0) + 1);
      const constMap = perConstituency.get(ballot.constituency_id);
      if (constMap) {
        constMap.set(parsed.partyId, (constMap.get(parsed.partyId) || 0) + 1);
      }
      decryptedCount += 1;
    }

    const tally: TallyResult = {
      certifiedAt: new Date().toISOString(),
      totalBallotsDecrypted: decryptedCount,
      totalIntegrityFailures: integrityFailures,
      constituencyResults: state.constituencies.map((c) => {
        const constMap = perConstituency.get(c.id)!;
        const totalVotes = Array.from(constMap.values()).reduce((a, b) => a + b, 0);
        const votersMarkedVoted = voters.filter((v) => v.constituency_id === c.id && v.has_voted).length;
        return {
          constituencyId: c.id,
          constituencyName: c.name,
          totalVotes,
          votersMarkedVoted,
          partyCounts: state.parties
            .map((p) => {
              const votes = constMap.get(p.id) || 0;
              return {
                partyId: p.id,
                partyName: p.name.en,
                shortName: p.shortName,
                symbol: p.symbol,
                color: p.color,
                votes,
                sharePercent: totalVotes > 0 ? Number(((votes / totalVotes) * 100).toFixed(1)) : 0,
              };
            })
            .sort((a, b) => b.votes - a.votes),
        };
      }),
      overallPartyCounts: state.parties
        .map((p) => {
          const votes = overall.get(p.id) || 0;
          return {
            partyId: p.id,
            partyName: p.name.en,
            shortName: p.shortName,
            symbol: p.symbol,
            color: p.color,
            votes,
            sharePercent: decryptedCount > 0 ? Number(((votes / decryptedCount) * 100).toFixed(1)) : 0,
          };
        })
        .sort((a, b) => b.votes - a.votes),
    };

    state.tally = tally;
    saveState(state);

    appendAuditLog({
      event_type: 'OFFICIAL_TALLY_DECRYPTED',
      severity: 'security',
      actor_role: 'election_authority',
      summary: `Reconstructed decryption key from ${submittedShares.length} custodian shares, decrypted ${decryptedCount} ballots (${integrityFailures} integrity alerts), and wiped key from memory.`,
    });

    return { ok: true, tally };
  } catch (err) {
    return {
      ok: false,
      error: `Decryption ceremony failed: ${(err as Error).message}`,
    };
  } finally {
    if (kek) kek.fill(0);
  }
}
