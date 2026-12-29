import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, Plus, RefreshCw, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import type { ElectionOverviewResponse, ReferralCase } from '../types';

interface PollingOfficerViewProps {
  overview: ElectionOverviewResponse;
  onRefresh: () => Promise<void>;
}

export function PollingOfficerView({ overview, onRefresh }: PollingOfficerViewProps) {
  const [referrals, setReferrals] = useState<ReferralCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [issuedTokens, setIssuedTokens] = useState<Record<string, string>>({});
  const [officerNotes, setOfficerNotes] = useState<Record<string, string>>({});
  const [manualStationId, setManualStationId] = useState(overview.stations[0]?.id || 'STN-B01');

  const loadReferrals = async () => {
    setLoading(true);
    try {
      const res = await api.getReferrals();
      setReferrals(res.referrals);
    } catch (err) {
      setActionMessage({ type: 'error', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReferrals();
  }, []);

  const handleDeviceAction = async (stationId: string, action: 'fail' | 'swap_standby') => {
    setActionMessage(null);
    try {
      const res = await api.controlDevice(stationId, action);
      setActionMessage({ type: 'ok', text: res.message });
      await onRefresh();
    } catch (err) {
      setActionMessage({ type: 'error', text: (err as Error).message });
    }
  };

  const handleCreateManualReferral = async () => {
    setActionMessage(null);
    try {
      await api.createManualReferral(manualStationId, 'damaged_fingerprint');
      setActionMessage({
        type: 'ok',
        text: 'Manual referral created for a voter with worn or unreadable fingerprints.',
      });
      await Promise.all([loadReferrals(), onRefresh()]);
    } catch (err) {
      setActionMessage({ type: 'error', text: (err as Error).message });
    }
  };

  const handleResolve = async (id: string, action: 'approve_alt_token' | 'reject') => {
    setActionMessage(null);
    try {
      const note = officerNotes[id] || 'Verified original photo identification in person.';
      const res = await api.resolveReferral(id, action, note);
      if (res.issuedAltToken) {
        setIssuedTokens((prev) => ({ ...prev, [id]: res.issuedAltToken! }));
        setActionMessage({
          type: 'ok',
          text: `Alternative verification token issued: ${res.issuedAltToken}. Enter it in the Voting Kiosk under "Supervised Alternative Token".`,
        });
      } else {
        setActionMessage({ type: 'ok', text: `Referral ${id} rejected and logged.` });
      }
      await Promise.all([loadReferrals(), onRefresh()]);
    } catch (err) {
      setActionMessage({ type: 'error', text: (err as Error).message });
    }
  };

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-[#DDDAD2] pb-5">
        <p className="text-xs font-medium text-[#2C4A5E]">
          Polling Officer Console · Station Operations &amp; Exceptions · Cannot View Voter Choices
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-[#1C2421]">
          Station Readiness &amp; Failed-Match Referrals
        </h2>
        <p className="mt-1 text-sm text-[#535D57]">
          Manage local biometric scanners, handle device failures with authorized standby replacements, and approve supervised alternative voting tokens after 3 failed matches or worn prints.
        </p>
      </div>

      {actionMessage && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs ${
            actionMessage.type === 'ok'
              ? 'border-[#C9D8CF] bg-[#E9F0EC] text-[#1B4332]'
              : 'border-[#D9B5B5] bg-[#F6E9E9] text-[#8E2A2A]'
          }`}
        >
          {actionMessage.type === 'ok' ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          )}
          <span className="font-medium">{actionMessage.text}</span>
        </div>
      )}

      {/* Stations & Biometric Device Management */}
      <section className="space-y-3">
        <h3 className="font-display text-xl font-semibold text-[#1C2421]">
          Active Polling Stations &amp; Authorized Devices (FR-04)
        </h3>

        <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
          <table className="w-full min-w-[700px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] font-semibold text-[#535D57]">
                <th className="px-4 py-3">Station</th>
                <th className="px-4 py-3">Assigned Scanner</th>
                <th className="px-4 py-3">Authorization</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Device Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {overview.stations.map((station) => {
                const device = overview.devices.find((d) => d.id === station.deviceId);
                return (
                  <tr key={station.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#1C2421]">{station.name}</div>
                      <div className="font-mono text-[11px] text-[#6C756F]">
                        {station.code} · {station.constituencyId}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-mono font-medium text-[#1C2421]">
                        {device?.serialNumber || 'None'}
                      </div>
                      <div className="text-[11px] text-[#6C756F]">{device?.model}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1B4332]">
                        <ShieldCheck size={13} />
                        {device?.authorized ? 'Authorized' : 'Unauthorized'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {device?.status === 'failed' ? (
                        <span className="text-[#8E2A2A]">Device Fault</span>
                      ) : overview.networkOnline ? (
                        <span className="text-[#1B4332]">Online</span>
                      ) : (
                        <span className="text-[#8F5B12]">Paused (Offline)</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {device?.status !== 'failed' ? (
                          <button
                            type="button"
                            onClick={() => handleDeviceAction(station.id, 'fail')}
                            className="rounded-md border border-[#D9B5B5] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#8E2A2A] hover:bg-[#F6E9E9] cursor-pointer"
                          >
                            Simulate Fault
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeviceAction(station.id, 'swap_standby')}
                            className="inline-flex items-center gap-1 rounded-md bg-[#1B4332] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#143326] cursor-pointer"
                          >
                            <RefreshCw size={12} />
                            Swap Standby Unit
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Failed Match & Supervised Alternative Verification Queue */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1C2421]">
              Referred Voters &amp; Alternative Verification Queue
            </h3>
            <p className="text-xs text-[#535D57]">
              Voters who fail 3 consecutive fingerprint attempts appear here automatically. You may also open a case for worn or damaged prints.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={manualStationId}
              onChange={(e) => setManualStationId(e.target.value)}
              aria-label="Station for manual referral"
              className="rounded-lg border border-[#C9C4B8] bg-white px-2.5 py-2 text-xs text-[#1C2421]"
            >
              {overview.stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleCreateManualReferral}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9C4B8] bg-white px-3 py-2 text-xs font-semibold text-[#1C2421] hover:bg-[#EFECE6] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus size={14} />
              New Accessibility Case
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {loading ? (
            <div className="rounded-xl border border-[#DDDAD2] bg-white p-8 text-center text-sm text-[#6C756F]">
              Loading referral queue...
            </div>
          ) : referrals.length === 0 ? (
            <div className="rounded-xl border border-[#DDDAD2] bg-white p-8 text-center">
              <p className="text-sm font-medium text-[#1C2421]">No pending referral cases</p>
              <p className="mt-1 text-xs text-[#6C756F]">
                Try scanning the unregistered fingerprint 3 times in the Voting Kiosk, or click "New Accessibility Case" above.
              </p>
            </div>
          ) : (
            referrals.map((ref) => (
              <div
                key={ref.id}
                className="rounded-xl border border-[#DDDAD2] bg-white p-5 space-y-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm font-semibold text-[#1C2421]">{ref.id}</span>
                    <span className="mx-2 text-[#C9C4B8]">·</span>
                    <span className="text-xs text-[#535D57]">
                      Station {ref.station_id} · {ref.constituency_id}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      ref.status === 'pending'
                        ? 'text-[#8F5B12]'
                        : ref.status === 'approved_alt_token'
                          ? 'text-[#1B4332]'
                          : 'text-[#8E2A2A]'
                    }`}
                  >
                    {ref.status === 'pending'
                      ? 'Pending Officer Review'
                      : ref.status === 'approved_alt_token'
                        ? `Approved (${ref.alt_token_used ? 'Token Used' : 'Token Active'})`
                        : 'Rejected'}
                  </span>
                </div>

                <p className="text-xs text-[#535D57]">
                  Reason: {ref.reason.replace(/_/g, ' ')} · Created{' '}
                  {new Date(ref.created_at).toLocaleTimeString()}
                </p>

                {issuedTokens[ref.id] && (
                  <div className="flex items-center gap-2 rounded-lg border border-[#C9D8CF] bg-[#E9F0EC] px-3.5 py-2 text-xs text-[#1B4332]">
                    <KeyRound size={15} className="shrink-0" />
                    <span>
                      Single-use kiosk token:{' '}
                      <strong className="font-mono tracking-wider">{issuedTokens[ref.id]}</strong>
                    </span>
                  </div>
                )}

                {ref.status === 'pending' ? (
                  <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:items-center">
                    <input
                      type="text"
                      value={officerNotes[ref.id] || ''}
                      onChange={(e) =>
                        setOfficerNotes((prev) => ({ ...prev, [ref.id]: e.target.value }))
                      }
                      placeholder="Secondary ID verification note (no party choice)"
                      className="flex-1 rounded-lg border border-[#C9C4B8] px-3 py-2 text-xs text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleResolve(ref.id, 'approve_alt_token')}
                        className="rounded-lg bg-[#1B4332] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143326] cursor-pointer whitespace-nowrap"
                      >
                        Approve &amp; Issue Token
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolve(ref.id, 'reject')}
                        className="rounded-lg border border-[#D9B5B5] px-3.5 py-2 text-xs font-semibold text-[#8E2A2A] hover:bg-[#F6E9E9] cursor-pointer whitespace-nowrap"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#6C756F]">
                    Resolution note: {ref.resolved_by_note || 'Recorded'}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
