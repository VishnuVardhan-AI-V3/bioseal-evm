export type UserRole =
  | 'voter'
  | 'enrollment_officer'
  | 'polling_officer'
  | 'system_admin'
  | 'election_authority';

export type SupportedLocale = 'en' | 'hi' | 'te';

export type FingerSlot =
  | 'right_thumb'
  | 'right_index'
  | 'left_thumb'
  | 'left_index'
  | 'right_middle'
  | 'left_middle';

export interface Constituency {
  id: string;
  name: string;
  code: string;
  region: string;
  stationIds: string[];
}

export interface PartyOption {
  id: string;
  code: string;
  name: Record<SupportedLocale, string>;
  shortName: string;
  color: string;
  symbol: 'leaf' | 'bridge' | 'beacon' | 'wheel' | 'lamp' | 'nota';
  manifestoLine: Record<SupportedLocale, string>;
}

export interface BiometricDevice {
  id: string;
  serialNumber: string;
  model: string;
  stationId: string;
  authorized: boolean;
  status: 'online' | 'failed' | 'standby' | 'unauthorized';
  livenessCheck: boolean;
  lastHeartbeat: string;
  firmwareVersion: string;
}

export interface PollingStation {
  id: string;
  name: string;
  code: string;
  constituencyId: string;
  deviceId: string | null;
  status: 'active' | 'paused' | 'closed';
}

export interface PublicVoterSummary {
  voter_id: string;
  constituency_id: string;
  nameMasked: string;
  dobMasked: string;
  addressMasked: string;
  enrolledFingers: FingerSlot[];
  templateDigest: string;
  has_voted: boolean;
  encryptionAlgorithm: string;
  enrolledAt: string;
}

export interface DecryptedVoterProfile {
  voter_id: string;
  name: string;
  date_of_birth: string;
  address: string;
  constituency_id: string;
  enrolledFingers: FingerSlot[];
  has_voted: boolean;
  templateDigest: string;
  enrolledAt: string;
}

export interface BallotRecordPublic {
  ballot_id: string;
  constituency_id: string;
  encrypted_vote_preview: string;
  encrypted_vote_length: number;
  ciphertext_hash: string;
  integrity_code: string;
  encryption_scheme: string;
  integrity_status?: 'valid' | 'tampered';
}

export type AuditSeverity = 'info' | 'warning' | 'security';

export interface AuditLogEntry {
  seq: number;
  event_id: string;
  timestamp: string;
  event_type: string;
  severity: AuditSeverity;
  actor_role: UserRole | 'system';
  station_id?: string;
  constituency_id?: string;
  summary: string;
  prev_hash: string;
  entry_hash: string;
}

export interface ReferralCase {
  id: string;
  station_id: string;
  constituency_id: string;
  attempts_made: number;
  reason: 'no_match_after_3_attempts' | 'damaged_fingerprint' | 'device_escalation';
  status: 'pending' | 'approved_alt_token' | 'rejected';
  created_at: string;
  resolved_at?: string;
  resolved_by_note?: string;
  alt_token_masked?: string;
  alt_token_used?: boolean;
}

export interface CustodianInfo {
  id: string;
  name: string;
  title: string;
  shareIndex: number;
  shareFingerprint: string;
  approved: boolean;
}

export interface TallyResult {
  certifiedAt: string;
  totalBallotsDecrypted: number;
  totalIntegrityFailures: number;
  constituencyResults: Array<{
    constituencyId: string;
    constituencyName: string;
    totalVotes: number;
    votersMarkedVoted: number;
    partyCounts: Array<{
      partyId: string;
      partyName: string;
      shortName: string;
      symbol: PartyOption['symbol'];
      color: string;
      votes: number;
      sharePercent: number;
    }>;
  }>;
  overallPartyCounts: Array<{
    partyId: string;
    partyName: string;
    shortName: string;
    symbol: PartyOption['symbol'];
    color: string;
    votes: number;
    sharePercent: number;
  }>;
}

export interface SampleFingerFixture {
  label: string;
  description: string;
  voterId?: string;
  constituencyId?: string;
  fingerSlot: FingerSlot;
  fingerSignal: string;
  category: 'eligible' | 'already_voted' | 'wrong_constituency' | 'unregistered' | 'damaged';
}

export interface ElectionOverviewResponse {
  electionTitle: string;
  pollingStatus: 'open' | 'closed';
  networkOnline: boolean;
  retentionDays: number;
  privacyPolicyNote: string;
  constituencies: Constituency[];
  parties: PartyOption[];
  stations: PollingStation[];
  devices: BiometricDevice[];
  publicKeyJwk: JsonWebKey;
  publicKeyFingerprint: string;
  metrics: {
    totalEnrolled: number;
    totalVoted: number;
    totalBallotsStored: number;
    reconciled: boolean;
    pendingReferrals: number;
    auditEntries: number;
    auditChainIntact: boolean;
    authorizedDevicesOnline: number;
    avgMatchMs: number;
    duplicateAttemptsBlocked: number;
    tamperedBallotsDetected: number;
  };
  constituencyTurnout: Array<{
    id: string;
    name: string;
    code: string;
    enrolled: number;
    voted: number;
    ballotsStored: number;
    turnoutPercent: number;
  }>;
  custodians: CustodianInfo[];
  tallyUnlocked: boolean;
  tally: TallyResult | null;
  demoFixtures: SampleFingerFixture[];
}

export interface AuthSession {
  token: string;
  role: UserRole;
  displayName: string;
  expiresAt: string;
}

export interface CastVoteResponse {
  ok: boolean;
  code:
    | 'VOTE_CONFIRMED'
    | 'NO_MATCH'
    | 'REFERRED_TO_OFFICER'
    | 'ALREADY_VOTED'
    | 'WRONG_CONSTITUENCY'
    | 'NETWORK_OFFLINE'
    | 'DEVICE_UNAUTHORIZED'
    | 'DEVICE_FAILED'
    | 'POLLING_CLOSED'
    | 'TRANSACTION_ROLLED_BACK'
    | 'INVALID_ALT_TOKEN'
    | 'LIVENESS_FAILED';
  message: string;
  elapsedMs: number;
  attemptsUsed?: number;
  attemptsRemaining?: number;
  referralId?: string;
  voterConstituencyName?: string;
  stationConstituencyName?: string;
  receiptCode?: string;
  matchScorePercent?: number;
  transactionStatus?: 'committed' | 'rolled_back' | 'not_started';
  /** Notice: receipt NEVER contains party choice alongside voter identity */
  voterVerifiedName?: string;
}

export interface IdentifyVoterResponse {
  ok: boolean;
  code:
    | 'MATCH_FOUND'
    | 'ALREADY_VOTED'
    | 'WRONG_CONSTITUENCY'
    | 'NO_MATCH'
    | 'REFERRED_TO_OFFICER'
    | 'NETWORK_OFFLINE'
    | 'DEVICE_UNAUTHORIZED'
    | 'DEVICE_FAILED'
    | 'POLLING_CLOSED'
    | 'LIVENESS_FAILED';
  message: string;
  elapsedMs: number;
  matchScorePercent?: number;
  matchedFingerSlot?: FingerSlot;
  attemptsUsed?: number;
  attemptsRemaining?: number;
  referralId?: string;
  voter?: {
    voter_id: string;
    name: string;
    date_of_birth: string;
    address: string;
    constituency_id: string;
    constituency_name: string;
    enrolledFingers: FingerSlot[];
    has_voted: boolean;
  };
}
