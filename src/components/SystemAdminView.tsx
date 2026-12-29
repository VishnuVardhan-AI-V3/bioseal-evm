import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  ShieldCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api } from '../lib/api';
import type {
  AuditLogEntry,
  BallotRecordPublic,
  ElectionOverviewResponse,
  PublicVoterSummary,
} from '../types';

interface SystemAdminViewProps {
  overview: ElectionOverviewResponse;
  onRefresh: () => Promise<void>;
}

export function SystemAdminView({ overview, onRefresh }: SystemAdminViewProps) {
  const [voterRows, setVoterRows] = useState<PublicVoterSummary[]>([]);
  const [ballotRows, setBallotRows] = useState<BallotRecordPublic[]>([]);
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([]);
  const [chainIntact, setChainIntact] = useState(true);
  const [brokenSeq, setBrokenSeq] = useState<number | null>(null);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'info' | 'warning' | 'security'>('all');
  const [message, setMessage] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dbs, audit] = await Promise.all([api.getAdminDatabases(), api.getAuditLog()]);
      setVoterRows(dbs.voterDbMasked);
      setBallotRows(dbs.ballotDbEncrypted);
      setAuditEntries(audit.entries);
      setChainIntact(audit.chain.intact);
      setBrokenSeq(audit.chain.brokenAtSeq);
    } catch (err) {
      setMessage({ type: 'warn', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleToggleNetwork = async () => {
    const next = !overview.networkOnline;
    try {
      await api.toggleNetwork(next);
      setMessage({
        type: next ? 'ok' : 'warn',
        text: next
          ? 'Secure private network restored. All polling stations resumed.'
          : 'Simulated network outage active. Voting Kiosk is paused and accepts zero unconfirmed votes.',
      });
      await Promise.all([loadAll(), onRefresh()]);
    } catch (err) {
      setMessage({ type: 'warn', text: (err as Error).message });
    }
  };

  const handleTamperTest = async (enable: boolean) => {
    try {
      const res = await api.toggleTamperTest(enable);
      setMessage({ type: enable ? 'warn' : 'ok', text: res.message });
      await Promise.all([loadAll(), onRefresh()]);
    } catch (err) {
      setMessage({ type: 'warn', text: (err as Error).message });
    }
  };

  const handleVerifyChain = async () => {
    try {
      const res = await api.verifyAuditChain();
      setChainIntact(res.intact);
      setBrokenSeq(res.brokenAtSeq);
      setMessage({
        type: res.intact ? 'ok' : 'warn',
        text: res.intact
          ? `SHA-256 audit hash chain verified intact across all ${res.totalEntries} entries.`
          : `Hash chain break detected at entry #${res.brokenAtSeq}.`,
      });
    } catch (err) {
      setMessage({ type: 'warn', text: (err as Error).message });
    }
  };

  const hasTampered = ballotRows.some((b) => b.integrity_status === 'tampered');
  const filteredAudit = auditEntries.filter(
    (e) => severityFilter === 'all' || e.severity === severityFilter
  );

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col gap-4 border-b border-[#DDDAD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-[#2C4A5E]">
            System Administrator Console · Separate Infrastructure Access · Cannot Decrypt Ballots
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#1C2421]">
            Dual-Database Separation &amp; Tamper-Evident Logs
          </h2>
          <p className="mt-1 text-sm text-[#535D57]">
            Monitors the private network link, verifies isolated Voter DB and Ballot DB records, detects ballot tampering via HMAC-SHA256, and audits event hash chains.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAll()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9C4B8] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2421] hover:bg-[#EFECE6] cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw size={14} />
          Refresh Diagnostics
        </button>
      </div>

      {message && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
            message.type === 'ok'
              ? 'border-[#C9D8CF] bg-[#E9F0EC] text-[#1B4332]'
              : 'border-[#E0CAA5] bg-[#F7EFE2] text-[#8F5B12]'
          }`}
        >
          {message.type === 'ok' ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          )}
          <span className="font-medium">{message.text}</span>
        </div>
      )}

      {/* Resilience & Security Test Strip */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="flex flex-col justify-between rounded-xl border border-[#DDDAD2] bg-white p-5">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#535D57]">Private Network Link (FR-05)</span>
              {overview.networkOnline ? (
                <Wifi size={15} className="text-[#1B4332]" />
              ) : (
                <WifiOff size={15} className="text-[#8F5B12]" />
              )}
            </div>
            <p className="mt-2 font-display text-xl font-semibold text-[#1C2421]">
              {overview.networkOnline ? 'Connected & Active' : 'Outage Simulated'}
            </p>
            <p className="mt-1 text-xs text-[#535D57]">
              Disconnecting pauses all booths immediately with zero partial votes recorded.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleNetwork}
            className={`mt-4 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              overview.networkOnline
                ? 'border border-[#E0CAA5] bg-[#F7EFE2] text-[#8F5B12] hover:bg-[#EFE2CB]'
                : 'bg-[#1B4332] text-white hover:bg-[#143326]'
            }`}
          >
            {overview.networkOnline ? 'Simulate Network Outage' : 'Restore Private Network'}
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#DDDAD2] bg-white p-5">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#535D57]">Ballot Integrity Check</span>
              <ShieldCheck size={15} className={hasTampered ? 'text-[#8E2A2A]' : 'text-[#1B4332]'} />
            </div>
            <p className="mt-2 font-display text-xl font-semibold text-[#1C2421]">
              {hasTampered ? 'Tamper Detected' : 'All Codes Valid'}
            </p>
            <p className="mt-1 text-xs text-[#535D57]">
              HMAC-SHA256 flags any byte alteration inside the isolated Ballot Database.
            </p>
          </div>
          {hasTampered ? (
            <button
              type="button"
              onClick={() => handleTamperTest(false)}
              className="mt-4 rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143326] cursor-pointer"
            >
              Restore From Clean Snapshot
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleTamperTest(true)}
              className="mt-4 rounded-lg border border-[#D9B5B5] bg-white px-3.5 py-2 text-xs font-semibold text-[#8E2A2A] hover:bg-[#F6E9E9] cursor-pointer"
            >
              Simulate 1-Byte Tamper Test
            </button>
          )}
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#DDDAD2] bg-white p-5">
          <div>
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-[#535D57]">Privacy Retention Policy</span>
              <Database size={15} className="text-[#2C4A5E]" />
            </div>
            <p className="mt-2 font-display text-xl font-semibold text-[#1C2421]">
              {overview.retentionDays}-Day Purge Schedule
            </p>
            <p className="mt-1 text-xs text-[#535D57]">
              {overview.privacyPolicyNote}
            </p>
          </div>
          <div className="mt-4 text-[11px] font-semibold text-[#1B4332]">
            Encrypted templates only · 0 raw images retained
          </div>
        </div>
      </section>

      {/* Side-by-Side Isolated Database Inspector */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Voter DB (Masked for Admin) */}
        <div className="space-y-3">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1C2421]">
              Voter Database (Isolated · Encrypted)
            </h3>
            <p className="text-xs text-[#535D57]">
              Schema: voter_id · encrypted profile · encrypted templates · has_voted (Yes/No only). No ballot ID or vote column exists.
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
            <table className="w-full min-w-[460px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] font-semibold text-[#535D57]">
                  <th className="px-3.5 py-2.5">voter_id</th>
                  <th className="px-3.5 py-2.5">name (masked)</th>
                  <th className="px-3.5 py-2.5">constituency_id</th>
                  <th className="px-3.5 py-2.5 text-right">has_voted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[#6C756F]">
                      Loading...
                    </td>
                  </tr>
                ) : (
                  voterRows.map((v) => (
                    <tr key={v.voter_id}>
                      <td className="px-3.5 py-2.5 font-mono text-[#1C2421]">{v.voter_id}</td>
                      <td className="px-3.5 py-2.5 text-[#535D57]">{v.nameMasked}</td>
                      <td className="px-3.5 py-2.5 font-mono text-[#535D57]">{v.constituency_id}</td>
                      <td className="px-3.5 py-2.5 text-right font-semibold">
                        {v.has_voted ? (
                          <span className="text-[#1B4332]">Yes</span>
                        ) : (
                          <span className="text-[#6C756F]">No</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Ballot DB (Opaque Ciphertexts Only) */}
        <div className="space-y-3">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1C2421]">
              Ballot Database (Isolated · Shuffled Order)
            </h3>
            <p className="text-xs text-[#535D57]">
              Schema: random ballot_id · constituency_id · RSA-OAEP-256 ciphertext · integrity_code. No voter ID, no timestamp.
            </p>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
            <table className="w-full min-w-[460px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] font-semibold text-[#535D57]">
                  <th className="px-3.5 py-2.5">ballot_id</th>
                  <th className="px-3.5 py-2.5">constituency_id</th>
                  <th className="px-3.5 py-2.5">encrypted_vote</th>
                  <th className="px-3.5 py-2.5 text-right">integrity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {loading ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-[#6C756F]">
                      Loading...
                    </td>
                  </tr>
                ) : (
                  ballotRows.map((b) => (
                    <tr
                      key={b.ballot_id}
                      className={b.integrity_status === 'tampered' ? 'bg-[#F6E9E9]' : ''}
                    >
                      <td className="px-3.5 py-2.5 font-mono text-[11px] text-[#1C2421]">
                        {b.ballot_id.slice(0, 14)}…
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#535D57]">{b.constituency_id}</td>
                      <td className="px-3.5 py-2.5 font-mono text-[10px] text-[#535D57]">
                        {b.ciphertext_hash} ({b.encrypted_vote_length}B)
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold">
                        {b.integrity_status === 'tampered' ? (
                          <span className="text-[#8E2A2A]">Tampered</span>
                        ) : (
                          <span className="text-[#1B4332]">Valid</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Tamper-Evident Audit Log */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1C2421]">
              Tamper-Evident Audit Log (FR-13)
            </h3>
            <p className="text-xs text-[#535D57]">
              SHA-256 hash-chained log of security and system events. Voter party choices are strictly excluded.
              Chain status:{' '}
              <strong className={chainIntact ? 'text-[#1B4332]' : 'text-[#8E2A2A]'}>
                {chainIntact ? 'Verified Intact' : `Broken at #${brokenSeq}`}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#DDDAD2] bg-white p-0.5 text-xs">
              {(['all', 'info', 'warning', 'security'] as const).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  className={`rounded-md px-2.5 py-1 font-medium capitalize cursor-pointer ${
                    severityFilter === sev
                      ? 'bg-[#1B4332] text-white'
                      : 'text-[#535D57] hover:text-[#1C2421]'
                  }`}
                >
                  {sev}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleVerifyChain}
              className="rounded-lg border border-[#C9C4B8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1C2421] hover:bg-[#EFECE6] cursor-pointer whitespace-nowrap"
            >
              Verify Hash Chain
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] font-semibold text-[#535D57]">
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Event Type</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Summary (No Choices Logged)</th>
                <th className="px-4 py-3 text-right">Entry Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {filteredAudit.map((entry) => (
                <tr key={entry.event_id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#6C756F]">{entry.seq}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-[#535D57] whitespace-nowrap">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[11px] font-medium text-[#1C2421]">
                    {entry.event_type}
                  </td>
                  <td className="px-4 py-2.5 text-[#535D57]">{entry.actor_role}</td>
                  <td className="px-4 py-2.5 text-[#1C2421]">{entry.summary}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-[11px] text-[#6C756F]">
                    {entry.entry_hash.slice(0, 10)}…
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
