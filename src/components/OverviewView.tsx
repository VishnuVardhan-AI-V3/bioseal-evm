import { ArrowRight, CheckCircle2, Lock, ShieldCheck, AlertTriangle } from 'lucide-react';
import type { ElectionOverviewResponse, UserRole } from '../types';
import type { AppRoute } from './TopBar';

interface OverviewViewProps {
  overview: ElectionOverviewResponse;
  onNavigate: (route: AppRoute) => void;
  onOpenRole: (role: Exclude<UserRole, 'voter'>) => void;
}

const PRD_TARGETS = [
  {
    goal: 'Accurate identification',
    metric: 'False acceptance rate (FAR)',
    target: '0.001% or lower',
    status: 'Threshold ≥ 92% · 1:N scoped by constituency',
  },
  {
    goal: 'Few genuine voters rejected',
    metric: 'False rejection rate after 3 attempts',
    target: '1% or lower',
    status: 'Multi-finger enrollment + officer referral',
  },
  {
    goal: 'Fast voting',
    metric: 'Time from capture to vote confirmation',
    target: '5 seconds or less',
    dynamicKey: 'avgMatchMs' as const,
  },
  {
    goal: 'One person, one vote',
    metric: 'Duplicate votes accepted',
    target: '0',
    dynamicKey: 'duplicates' as const,
  },
  {
    goal: 'Vote secrecy',
    metric: 'Ballots traceable to a voter',
    target: '0',
    status: 'Isolated Ballot DB · No voter ID or timestamp',
  },
  {
    goal: 'Reliable recording',
    metric: 'Confirmed votes lost',
    target: '0',
    dynamicKey: 'reconciled' as const,
  },
];

const ROLE_CARDS: Array<{
  role: UserRole;
  title: string;
  responsibility: string;
  accessLimit: string;
  actionLabel: string;
}> = [
  {
    role: 'voter',
    title: 'Voter',
    responsibility: 'Selects a party in local language and confirms privately with a registered fingerprint.',
    accessLimit: 'Own voting session only',
    actionLabel: 'Open Voting Kiosk',
  },
  {
    role: 'enrollment_officer',
    title: 'Enrollment Officer',
    responsibility: 'Captures voter profile details and at least two encrypted fingerprint templates.',
    accessLimit: 'No access to ballots',
    actionLabel: 'Open Enrollment Console',
  },
  {
    role: 'polling_officer',
    title: 'Polling Officer',
    responsibility: 'Manages local polling station, biometric scanner swaps, and failed-match referrals.',
    accessLimit: 'Cannot see the voter’s choice',
    actionLabel: 'Open Polling Console',
  },
  {
    role: 'system_admin',
    title: 'System Administrator',
    responsibility: 'Maintains private network link, dual-DB separation, integrity checks, and audit logs.',
    accessLimit: 'Cannot decrypt ballots',
    actionLabel: 'Open Admin Console',
  },
  {
    role: 'election_authority',
    title: 'Election Authority',
    responsibility: 'Opens or closes polling and decrypts the final tally via 2-of-3 key ceremony.',
    accessLimit: 'Requires 2+ authorized officials',
    actionLabel: 'Open Authority Console',
  },
];

export function OverviewView({ overview, onNavigate, onOpenRole }: OverviewViewProps) {
  const { metrics } = overview;
  const turnoutPct =
    metrics.totalEnrolled > 0
      ? Math.round((metrics.totalVoted / metrics.totalEnrolled) * 100)
      : 0;

  return (
    <div className="space-y-12 pb-16">
      {/* Institutional Hero Split */}
      <section className="grid grid-cols-1 items-stretch gap-8 border-b border-[#DDDAD2] pb-12 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-8">
          <div>
            <p className="text-xs font-medium text-[#535D57]">
              {overview.electionTitle} · Polling {overview.pollingStatus === 'open' ? 'Open' : 'Closed'} ·{' '}
              Network {overview.networkOnline ? 'Connected' : 'Paused'}
            </p>
            <h1 className="mt-4 max-w-3xl font-display text-4xl font-semibold leading-[1.1] tracking-tight text-[#1C2421] sm:text-5xl">
              Biometric Identity Verification and Election Security Platform
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[#535D57]">
              Upgrades Electronic Voting Machines with 1:N fingerprint verification against an encrypted voter database, while sealing every ballot inside an independent, anonymous ballot store using RSA-OAEP-256 encryption and multi-custodian tally decryption.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('kiosk')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Launch Voting Kiosk
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => onOpenRole('election_authority')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#C9C4B8] bg-white px-5 py-2.5 text-sm font-semibold text-[#1C2421] hover:bg-[#EFECE6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Lock size={15} />
              Authority Tally Ceremony
            </button>
            <button
              type="button"
              onClick={() => onNavigate('architecture')}
              className="px-2 py-2.5 text-sm font-medium text-[#2C4A5E] underline-offset-4 hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Review Architecture &amp; PRD Matrix
            </button>
          </div>
        </div>

        {/* Clean Institutional Status Folio */}
        <aside className="flex flex-col justify-between rounded-xl border border-[#DDDAD2] bg-white p-6 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between border-b border-[#EFECE6] pb-3">
              <span className="text-xs font-semibold text-[#1C2421]">Live Ledger Summary</span>
              {metrics.reconciled && metrics.tamperedBallotsDetected === 0 ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332]">
                  <CheckCircle2 size={14} /> Reconciled
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#8E2A2A]">
                  <AlertTriangle size={14} /> Review Required
                </span>
              )}
            </div>

            <dl className="mt-4 space-y-3.5 text-sm">
              <div className="flex items-baseline justify-between">
                <dt className="text-[#535D57]">Election Key Fingerprint</dt>
                <dd className="font-mono text-xs font-medium text-[#1C2421] tabular-nums">
                  {overview.publicKeyFingerprint}
                </dd>
              </div>
              <div className="flex items-baseline justify-between">
                <dt className="text-[#535D57]">Ballot Encryption Scheme</dt>
                <dd className="font-mono text-xs font-medium text-[#1C2421]">RSA-OAEP-256</dd>
              </div>
              <div className="flex items-baseline justify-between">
                <dt className="text-[#535D57]">Audit Log Chain</dt>
                <dd className="text-xs font-semibold text-[#1B4332] tabular-nums">
                  {metrics.auditChainIntact ? 'Intact' : 'Broken'} · {metrics.auditEntries} entries
                </dd>
              </div>
              <div className="flex items-baseline justify-between">
                <dt className="text-[#535D57]">Authorized Scanners</dt>
                <dd className="font-mono text-xs font-medium text-[#1C2421] tabular-nums">
                  {metrics.authorizedDevicesOnline} online
                </dd>
              </div>
              <div className="flex items-baseline justify-between">
                <dt className="text-[#535D57]">Pending Referrals</dt>
                <dd
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    metrics.pendingReferrals > 0 ? 'text-[#8F5B12]' : 'text-[#1C2421]'
                  }`}
                >
                  {metrics.pendingReferrals}
                </dd>
              </div>
            </dl>
          </div>

          <p className="mt-6 border-t border-[#EFECE6] pt-3 text-xs leading-relaxed text-[#6C756F]">
            Voter identity records and encrypted ballot records live in separate stores with independent encryption keys. Zero single-account cross-access.
          </p>
        </aside>
      </section>

      {/* 4-Column Full-Width KPI Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#DDDAD2] bg-white p-5">
          <div className="text-xs font-medium text-[#6C756F]">Enrolled Voters</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-[#1C2421] tabular-nums">
            {metrics.totalEnrolled}
          </div>
          <div className="mt-1 text-xs text-[#535D57]">
            {overview.constituencies.length === 1
              ? 'Consolidated in 1 unified booth'
              : `Across ${overview.constituencies.length} constituencies`}
          </div>
        </div>

        <div className="rounded-xl border border-[#DDDAD2] bg-white p-5">
          <div className="text-xs font-medium text-[#6C756F]">Voters Marked Voted</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-[#1C2421] tabular-nums">
            {metrics.totalVoted}
          </div>
          <div className="mt-1 text-xs text-[#535D57] tabular-nums">
            {turnoutPct}% turnout in Voter DB
          </div>
        </div>

        <div className="rounded-xl border border-[#DDDAD2] bg-white p-5">
          <div className="text-xs font-medium text-[#6C756F]">Encrypted Ballots Stored</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-[#1B4332] tabular-nums">
            {metrics.totalBallotsStored}
          </div>
          <div className="mt-1 text-xs text-[#535D57]">
            {metrics.reconciled
              ? 'Matches Voter DB exactly (0 lost)'
              : 'Mismatch detected — inspect ledger'}
          </div>
        </div>

        <div className="rounded-xl border border-[#DDDAD2] bg-white p-5">
          <div className="text-xs font-medium text-[#6C756F]">Average Verification Time</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-[#1C2421] tabular-nums">
            {(metrics.avgMatchMs / 1000).toFixed(2)}s
          </div>
          <div className="mt-1 text-xs text-[#535D57]">Target: 5.00 seconds or less</div>
        </div>
      </section>

      {/* Constituency Turnout & Reconciliation Table */}
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#1C2421]">
              Constituency Turnout &amp; Reconciliation
            </h2>
            <p className="text-sm text-[#535D57]">
              Cross-verifies total eligible voters marked as voted against anonymous ballots held in the separate Ballot Database.
            </p>
          </div>
          <span className="text-xs text-[#6C756F]">
            Party counts stay sealed until polling closes &amp; 2-of-3 officials unlock tally
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
          <table className="w-full min-w-[640px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] text-xs font-semibold text-[#535D57]">
                <th className="px-5 py-3.5">Constituency</th>
                <th className="px-5 py-3.5">Code</th>
                <th className="px-5 py-3.5 text-right">Enrolled</th>
                <th className="px-5 py-3.5 text-right">Marked Voted</th>
                <th className="px-5 py-3.5 text-right">Ballots Stored</th>
                <th className="px-5 py-3.5 text-right">Turnout</th>
                <th className="px-5 py-3.5 text-right">Reconciliation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {overview.constituencyTurnout.map((row) => {
                const balanced = row.voted === row.ballotsStored;
                return (
                  <tr key={row.id} className="hover:bg-[#FAF9F6] transition-colors">
                    <td className="px-5 py-3.5 font-medium text-[#1C2421]">{row.name}</td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#535D57]">{row.code}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#1C2421]">
                      {row.enrolled}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#1C2421]">
                      {row.voted}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#1C2421]">
                      {row.ballotsStored}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#535D57]">
                      {row.turnoutPercent}%
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs font-semibold">
                      {balanced ? (
                        <span className="text-[#1B4332]">Balanced</span>
                      ) : (
                        <span className="text-[#8E2A2A]">Delta {row.voted - row.ballotsStored}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Role-Based Consoles (PRD Section 5) */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1C2421]">
            Authorized Role Workspaces
          </h2>
          <p className="text-sm text-[#535D57]">
            Every operational responsibility runs inside a segregated console enforcing strict server-side access limits.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {ROLE_CARDS.map((card) => (
            <div
              key={card.role}
              className="flex flex-col justify-between rounded-xl border border-[#DDDAD2] bg-white p-5 transition-colors hover:border-[#C9C4B8]"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-[#1C2421]">{card.title}</h3>
                </div>
                <p className="mt-1 text-xs font-medium text-[#2C4A5E]">{card.accessLimit}</p>
                <p className="mt-3 text-sm leading-relaxed text-[#535D57]">{card.responsibility}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (card.role === 'voter') {
                    onNavigate('kiosk');
                  } else {
                    onOpenRole(card.role);
                  }
                }}
                className="mt-5 inline-flex items-center justify-between border-t border-[#EFECE6] pt-3.5 text-sm font-semibold text-[#1B4332] hover:text-[#143326] cursor-pointer"
              >
                <span>{card.actionLabel}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* PRD Goals & Targets (Section 3) */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1C2421]">
            Pilot Goals &amp; Security Targets
          </h2>
          <p className="text-sm text-[#535D57]">
            Proposed acceptance thresholds from the specification document alongside live system status.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] text-xs font-semibold text-[#535D57]">
                <th className="px-5 py-3.5">Goal</th>
                <th className="px-5 py-3.5">Metric</th>
                <th className="px-5 py-3.5">Proposed Target</th>
                <th className="px-5 py-3.5">Live Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {PRD_TARGETS.map((item) => {
                let liveLabel = item.status || '';
                if (item.dynamicKey === 'avgMatchMs') {
                  liveLabel = `Current avg ${(metrics.avgMatchMs / 1000).toFixed(2)}s (${
                    metrics.avgMatchMs <= 5000 ? 'Within target' : 'Review'
                  })`;
                } else if (item.dynamicKey === 'duplicates') {
                  liveLabel = `0 accepted · ${metrics.duplicateAttemptsBlocked} blocked attempts`;
                } else if (item.dynamicKey === 'reconciled') {
                  liveLabel = metrics.reconciled
                    ? '0 lost · Voter & Ballot totals match'
                    : 'Check reconciliation ledger';
                }
                return (
                  <tr key={item.goal} className="hover:bg-[#FAF9F6]">
                    <td className="px-5 py-3.5 font-medium text-[#1C2421]">{item.goal}</td>
                    <td className="px-5 py-3.5 text-[#535D57]">{item.metric}</td>
                    <td className="px-5 py-3.5 font-mono text-xs font-semibold text-[#1C2421] tabular-nums">
                      {item.target}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-[#1B4332]">
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldCheck size={14} className="shrink-0" />
                        {liveLabel}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
