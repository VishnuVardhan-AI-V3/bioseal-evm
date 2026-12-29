import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Lock,
  Printer,
  RotateCcw,
  Unlock,
} from 'lucide-react';
import { api } from '../lib/api';
import type { ElectionOverviewResponse, TallyResult } from '../types';
import { PartySymbol } from './PartySymbol';

interface AuthorityViewProps {
  overview: ElectionOverviewResponse;
  onRefresh: () => Promise<void>;
}

interface EscrowCustodian {
  id: string;
  name: string;
  title: string;
  shareIndex: number;
  shareFingerprint: string;
  shareValue: string;
}

export function AuthorityView({ overview, onRefresh }: AuthorityViewProps) {
  const [escrow, setEscrow] = useState<EscrowCustodian[]>([]);
  const [shareInputs, setShareInputs] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [tally, setTally] = useState<TallyResult | null>(overview.tally);
  const [working, setWorking] = useState(false);

  const loadEscrow = async () => {
    try {
      const res = await api.getCustodianEscrow();
      setEscrow(res.custodians);
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    }
  };

  useEffect(() => {
    loadEscrow();
  }, []);

  useEffect(() => {
    setTally(overview.tally);
  }, [overview.tally]);

  const approvedCount = overview.custodians.filter((c) => c.approved).length;
  const pollingClosed = overview.pollingStatus === 'closed';

  const handleTogglePolling = async (status: 'open' | 'closed') => {
    setWorking(true);
    setFeedback(null);
    try {
      await api.setPollingStatus(status);
      if (status === 'open') setTally(null);
      setFeedback({
        type: 'ok',
        text:
          status === 'closed'
            ? 'Polling closed across all constituencies. Authorized custodians may now verify their key shares.'
            : 'Polling reopened. Decryption ceremony locked and tally sealed.',
      });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setWorking(false);
    }
  };

  const handleApproveShare = async (custodianId: string) => {
    const share = shareInputs[custodianId] || '';
    setWorking(true);
    setFeedback(null);
    try {
      const res = await api.approveCustodianShare(custodianId, share);
      setFeedback({
        type: 'ok',
        text: `Key share verified (${res.approvalsCount} of 2 minimum quorum completed).`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setWorking(false);
    }
  };

  const handleDecryptTally = async () => {
    setWorking(true);
    setFeedback(null);
    try {
      const res = await api.decryptTally();
      setTally(res.tally);
      setFeedback({
        type: 'ok',
        text: `Private key reconstructed via Shamir 2-of-3 Lagrange interpolation, ${res.tally.totalBallotsDecrypted} ballots decrypted, and key wiped from memory.`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setWorking(false);
    }
  };

  const handleResetPilot = async () => {
    setWorking(true);
    setFeedback(null);
    try {
      await api.resetPilot();
      setShareInputs({});
      setTally(null);
      await Promise.all([loadEscrow(), onRefresh()]);
      setFeedback({
        type: 'ok',
        text: 'Fresh mock election pilot cycle initialized with new cryptographic keys and clean sample voter records.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="flex flex-col gap-4 border-b border-[#DDDAD2] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-[#2C4A5E]">
            Election Authority Console · Multi-Custodian Governance · Requires 2-of-3 Officials
          </p>
          <h2 className="mt-1 font-display text-3xl font-semibold text-[#1C2421]">
            Polling Control &amp; Threshold Tally Ceremony (FR-12)
          </h2>
          <p className="mt-1 text-sm text-[#535D57]">
            Votes cannot be decrypted while polling is open. After closure, any two of three authorized officials must contribute their Shamir secret share to unlock the final count.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          {pollingClosed ? (
            <button
              type="button"
              disabled={working}
              onClick={() => handleTogglePolling('open')}
              className="rounded-lg border border-[#C9C4B8] bg-white px-4 py-2 text-xs font-semibold text-[#1C2421] hover:bg-[#EFECE6] cursor-pointer whitespace-nowrap"
            >
              Reopen Polling
            </button>
          ) : (
            <button
              type="button"
              disabled={working}
              onClick={() => handleTogglePolling('closed')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8E2A2A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#732121] cursor-pointer whitespace-nowrap"
            >
              <Lock size={14} />
              Close Polling &amp; Prepare Tally
            </button>
          )}
          <button
            type="button"
            disabled={working}
            onClick={handleResetPilot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9C4B8] bg-white px-3.5 py-2 text-xs font-semibold text-[#535D57] hover:bg-[#EFECE6] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw size={13} />
            Reset Mock Election
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === 'ok'
              ? 'border-[#C9D8CF] bg-[#E9F0EC] text-[#1B4332]'
              : 'border-[#D9B5B5] bg-[#F6E9E9] text-[#8E2A2A]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          )}
          <span className="font-medium">{feedback.text}</span>
        </div>
      )}

      {/* Pre-Tally Reconciliation Band */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-[#DDDAD2] bg-white p-4">
          <div className="text-xs text-[#6C756F]">Polling Status</div>
          <div
            className={`mt-1 font-display text-xl font-semibold ${
              pollingClosed ? 'text-[#8E2A2A]' : 'text-[#1B4332]'
            }`}
          >
            {pollingClosed ? 'Closed & Sealed' : 'Open'}
          </div>
        </div>
        <div className="rounded-xl border border-[#DDDAD2] bg-white p-4">
          <div className="text-xs text-[#6C756F]">Voters Marked Voted</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C2421]">
            {overview.metrics.totalVoted}
          </div>
        </div>
        <div className="rounded-xl border border-[#DDDAD2] bg-white p-4">
          <div className="text-xs text-[#6C756F]">Encrypted Ballots Stored</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1C2421]">
            {overview.metrics.totalBallotsStored}
          </div>
        </div>
        <div className="rounded-xl border border-[#DDDAD2] bg-white p-4">
          <div className="text-xs text-[#6C756F]">Custodian Quorum</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#1B4332]">
            {approvedCount} / 2 min
          </div>
        </div>
      </section>

      {/* Multi-Custodian Key Ceremony */}
      <section className="space-y-4">
        <div>
          <h3 className="font-display text-xl font-semibold text-[#1C2421]">
            Split Private Key Ceremony (2-of-3 Shamir Secret Sharing)
          </h3>
          <p className="text-xs text-[#535D57]">
            For this controlled mock election pilot, each custodian’s escrow share is available to load directly into their field so you can exercise real GF(256) Lagrange key reconstruction.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {overview.custodians.map((custodian) => {
            const escrowRecord = escrow.find((e) => e.id === custodian.id);
            return (
              <div
                key={custodian.id}
                className={`rounded-xl border p-5 space-y-3 ${
                  custodian.approved
                    ? 'border-[#1B4332] bg-[#E9F0EC]'
                    : 'border-[#DDDAD2] bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-[#6C756F]">
                      Share #{custodian.shareIndex} · {custodian.title}
                    </div>
                    <h4 className="mt-0.5 font-display text-lg font-semibold text-[#1C2421]">
                      {custodian.name}
                    </h4>
                  </div>
                  {custodian.approved && <CheckCircle2 size={18} className="text-[#1B4332] shrink-0" />}
                </div>

                <div className="font-mono text-[11px] text-[#535D57]">
                  Fingerprint: {custodian.shareFingerprint}
                </div>

                {!custodian.approved ? (
                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      disabled={!pollingClosed}
                      value={shareInputs[custodian.id] || ''}
                      onChange={(e) =>
                        setShareInputs((prev) => ({
                          ...prev,
                          [custodian.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        pollingClosed ? 'Paste share NN-HEX...' : 'Close polling to unlock'
                      }
                      className="w-full rounded-lg border border-[#C9C4B8] bg-white px-3 py-2 font-mono text-[11px] text-[#1C2421] disabled:bg-[#EFECE6]"
                    />
                    <div className="flex items-center justify-between gap-2">
                      {escrowRecord && (
                        <button
                          type="button"
                          disabled={!pollingClosed}
                          onClick={() =>
                            setShareInputs((prev) => ({
                              ...prev,
                              [custodian.id]: escrowRecord.shareValue,
                            }))
                          }
                          className="text-[11px] font-medium text-[#2C4A5E] underline-offset-2 hover:underline disabled:opacity-40 cursor-pointer"
                        >
                          Load Pilot Escrow Share
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!pollingClosed || working || !(shareInputs[custodian.id] || '').trim()}
                        onClick={() => handleApproveShare(custodian.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#1B4332] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#143326] disabled:opacity-45 cursor-pointer"
                      >
                        <KeyRound size={12} />
                        Verify
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-1 text-xs font-semibold text-[#1B4332]">
                    Authorized share verified for ceremony
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDDAD2] bg-[#FAF9F6] px-5 py-4">
          <p className="text-xs text-[#535D57]">
            {approvedCount >= 2 && pollingClosed
              ? 'Minimum quorum achieved (2 of 3 shares verified). Ready to reconstruct private key in memory and tally all encrypted ballots.'
              : 'Close polling and verify at least 2 distinct custodian shares to enable decryption.'}
          </p>
          <button
            type="button"
            disabled={!pollingClosed || approvedCount < 2 || working}
            onClick={handleDecryptTally}
            className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <Unlock size={15} />
            Reconstruct Key &amp; Decrypt Tally
          </button>
        </div>
      </section>

      {/* Official Certified Tally Report */}
      {tally && (
        <section className="space-y-6 rounded-xl border border-[#C9D8CF] bg-white p-6">
          <div className="flex flex-col gap-3 border-b border-[#EFECE6] pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium text-[#1B4332]">
                Certified Official Tally · Decrypted {new Date(tally.certifiedAt).toLocaleString()}
              </p>
              <h3 className="mt-1 font-display text-2xl font-semibold text-[#1C2421]">
                Final Election Results
              </h3>
              <p className="text-xs text-[#535D57]">
                {tally.totalBallotsDecrypted} ballots decrypted and verified ·{' '}
                {tally.totalIntegrityFailures} integrity failures
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 rounded-lg border border-[#C9C4B8] px-3.5 py-2 text-xs font-semibold text-[#1C2421] hover:bg-[#EFECE6] cursor-pointer whitespace-nowrap"
            >
              <Printer size={14} />
              Print Certified Tally
            </button>
          </div>

          {/* Overall Totals */}
          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-[#1C2421]">Overall Combined Count</h4>
            <div className="space-y-2.5">
              {tally.overallPartyCounts.map((row) => (
                <div
                  key={row.partyId}
                  className="rounded-lg border border-[#EFECE6] bg-[#FAF9F6] px-4 py-3"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <PartySymbol symbol={row.symbol} color={row.color} size={30} />
                      <span className="font-medium text-sm text-[#1C2421] truncate">
                        {row.partyName}
                      </span>
                    </div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-[#1C2421] whitespace-nowrap shrink-0">
                      {row.votes} votes ({row.sharePercent}%)
                    </div>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E5E2DA]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.max(row.sharePercent, row.votes > 0 ? 3 : 0)}%`,
                        backgroundColor: row.color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Constituency Breakdown */}
          <div className="space-y-3 pt-2">
            <h4 className="text-sm font-semibold text-[#1C2421]">Constituency Breakdown</h4>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {tally.constituencyResults.map((cr) => (
                <div
                  key={cr.constituencyId}
                  className="rounded-lg border border-[#DDDAD2] bg-[#FAF9F6] p-4"
                >
                  <div className="border-b border-[#DDDAD2] pb-2">
                    <div className="font-display text-base font-semibold text-[#1C2421]">
                      {cr.constituencyName}
                    </div>
                    <div className="text-[11px] text-[#535D57] tabular-nums">
                      {cr.totalVotes} decrypted · {cr.votersMarkedVoted} marked voted
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1.5 text-xs">
                    {cr.partyCounts.map((pc) => (
                      <li key={pc.partyId} className="flex items-center justify-between gap-2">
                        <span className="text-[#535D57] truncate">{pc.shortName}</span>
                        <span className="font-mono font-semibold tabular-nums text-[#1C2421] shrink-0">
                          {pc.votes}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
