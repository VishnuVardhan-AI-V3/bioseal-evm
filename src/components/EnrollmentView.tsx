import { useEffect, useState } from 'react';
import { CheckCircle2, Fingerprint, Search, ShieldAlert, Trash2, UserPlus } from 'lucide-react';
import { api } from '../lib/api';
import { FINGER_LABELS } from '../lib/i18n';
import type { DecryptedVoterProfile, ElectionOverviewResponse, FingerSlot } from '../types';

interface EnrollmentViewProps {
  overview: ElectionOverviewResponse;
  onRefresh: () => Promise<void>;
}

const ALL_FINGERS: FingerSlot[] = [
  'right_thumb',
  'right_index',
  'left_thumb',
  'left_index',
  'right_middle',
  'left_middle',
];

export function EnrollmentView({ overview, onRefresh }: EnrollmentViewProps) {
  const [voters, setVoters] = useState<DecryptedVoterProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [constituencyFilter, setConstituencyFilter] = useState('ALL');

  // Enrollment form state
  const [voterId, setVoterId] = useState('VTR-2026-4001');
  const [name, setName] = useState('');
  const [dob, setDob] = useState('1994-05-18');
  const [address, setAddress] = useState('');
  const [constituencyId, setConstituencyId] = useState(overview.constituencies[0]?.id || 'CONST-MAIN');
  const [capturedFingers, setCapturedFingers] = useState<
    Array<{ fingerSlot: FingerSlot; fingerSignal: string }>
  >([]);
  const [activeSlot, setActiveSlot] = useState<FingerSlot>('right_thumb');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; message: string } | null>(null);

  const loadVoters = async () => {
    setLoading(true);
    try {
      const res = await api.getEnrollmentVoters();
      setVoters(res.voters);
    } catch (err) {
      setFeedback({ type: 'error', message: (err as Error).message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVoters();
  }, []);

  const captureUniqueFinger = () => {
    if (capturedFingers.some((f) => f.fingerSlot === activeSlot)) {
      setFeedback({ type: 'error', message: `${FINGER_LABELS[activeSlot]} is already scanned.` });
      return;
    }
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    const signal = `FP-NEW-${voterId.trim() || 'VTR'}-${activeSlot.toUpperCase()}-${rand}`;
    setCapturedFingers((prev) => [...prev, { fingerSlot: activeSlot, fingerSignal: signal }]);
    setFeedback(null);
    // Advance automatically to next unused finger slot
    const nextSlot = ALL_FINGERS.find(
      (s) => s !== activeSlot && !capturedFingers.some((f) => f.fingerSlot === s)
    );
    if (nextSlot) setActiveSlot(nextSlot);
  };

  const captureDuplicateFingerTest = () => {
    const existing = overview.demoFixtures.find((f) => f.voterId === 'VTR-2026-1002');
    if (!existing) return;
    if (capturedFingers.some((f) => f.fingerSlot === activeSlot)) {
      setFeedback({ type: 'error', message: 'Pick an empty finger slot first to test duplicate detection.' });
      return;
    }
    setCapturedFingers((prev) => [
      ...prev,
      { fingerSlot: activeSlot, fingerSignal: existing.fingerSignal },
    ]);
    setFeedback({
      type: 'error',
      message: 'Loaded an existing voter’s fingerprint signal to test FR-03 duplicate rejection on submit.',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      await api.enrollVoter({
        voter_id: voterId,
        name,
        date_of_birth: dob,
        address,
        constituency_id: constituencyId,
        fingerScans: capturedFingers,
      });
      setFeedback({
        type: 'ok',
        message: `Voter ${voterId} enrolled with ${capturedFingers.length} encrypted biometric templates (no raw images saved). Reader signal for testing: ${capturedFingers[0]?.fingerSignal} — it is also loaded as an unlabeled capture in the Voting Kiosk.`,
      });
      // Advance voter ID cleanly
      const numMatch = voterId.match(/(\d+)$/);
      const nextNum = numMatch ? Number(numMatch[1]) + 1 : 4002;
      setVoterId(`VTR-2026-${nextNum}`);
      setName('');
      setAddress('');
      setCapturedFingers([]);
      setActiveSlot('right_thumb');
      await Promise.all([loadVoters(), onRefresh()]);
    } catch (err) {
      setFeedback({ type: 'error', message: (err as Error).message });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredVoters = voters.filter((v) => {
    const matchesConst = constituencyFilter === 'ALL' || v.constituency_id === constituencyFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      v.voter_id.toLowerCase().includes(q) ||
      v.name.toLowerCase().includes(q) ||
      v.address.toLowerCase().includes(q);
    return matchesConst && matchesQuery;
  });

  return (
    <div className="space-y-8 pb-16">
      <div className="border-b border-[#DDDAD2] pb-5">
        <p className="text-xs font-medium text-[#2C4A5E]">
          Enrollment Officer Console · Voter DB Access Only · No Access to Ballot Database
        </p>
        <h2 className="mt-1 font-display text-3xl font-semibold text-[#1C2421]">
          Voter Registration &amp; Biometric Enrollment
        </h2>
        <p className="mt-1 text-sm text-[#535D57]">
          Enrolls identity fields and at least two encrypted fingerprint templates (AES-256-GCM; raw images are never stored). Duplicate prints are blocked globally.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Enrollment Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-xl border border-[#DDDAD2] bg-white p-6 lg:col-span-5"
        >
          <div className="flex items-center gap-2 border-b border-[#EFECE6] pb-3">
            <UserPlus size={18} className="text-[#1B4332]" />
            <h3 className="font-display text-xl font-semibold text-[#1C2421]">
              Enroll New Voter (FR-01 to FR-03)
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="v-id" className="block text-xs font-semibold text-[#1C2421]">
                Voter ID
              </label>
              <input
                id="v-id"
                type="text"
                value={voterId}
                onChange={(e) => setVoterId(e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-lg border border-[#C9C4B8] px-3 py-2 font-mono text-sm text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
                required
              />
            </div>

            <div>
              <label htmlFor="v-dob" className="block text-xs font-semibold text-[#1C2421]">
                Date of Birth
              </label>
              <input
                id="v-dob"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#C9C4B8] px-3 py-2 text-sm text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="v-name" className="block text-xs font-semibold text-[#1C2421]">
              Full Legal Name
            </label>
            <input
              id="v-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Srinivas Reddy"
              className="mt-1 w-full rounded-lg border border-[#C9C4B8] px-3 py-2 text-sm text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
              required
            />
          </div>

          <div>
            <label htmlFor="v-address" className="block text-xs font-semibold text-[#1C2421]">
              Residential Address
            </label>
            <input
              id="v-address"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House number, street, neighborhood"
              className="mt-1 w-full rounded-lg border border-[#C9C4B8] px-3 py-2 text-sm text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
              required
            />
          </div>

          <div>
            <label htmlFor="v-const" className="block text-xs font-semibold text-[#1C2421]">
              Assigned Constituency
            </label>
            <select
              id="v-const"
              value={constituencyId}
              onChange={(e) => setConstituencyId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#C9C4B8] bg-white px-3 py-2 text-sm text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
            >
              {overview.constituencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          {/* Multi-finger capture section (min 2 fingers per PRD Sec 6.1) */}
          <div className="space-y-3 rounded-lg border border-[#DDDAD2] bg-[#FAF9F6] p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1C2421]">
                Biometric Templates (minimum 2 fingers)
              </span>
              <span className="font-mono text-xs text-[#535D57] tabular-nums">
                {capturedFingers.length} / 2+ scanned
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeSlot}
                onChange={(e) => setActiveSlot(e.target.value as FingerSlot)}
                aria-label="Select finger position"
                className="flex-1 rounded-lg border border-[#C9C4B8] bg-white px-2.5 py-2 text-xs text-[#1C2421]"
              >
                {ALL_FINGERS.map((slot) => (
                  <option key={slot} value={slot}>
                    {FINGER_LABELS[slot]}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={captureUniqueFinger}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#2C4A5E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#213949] cursor-pointer whitespace-nowrap shrink-0"
              >
                <Fingerprint size={14} />
                Scan Finger
              </button>
            </div>

            <button
              type="button"
              onClick={captureDuplicateFingerTest}
              className="text-[11px] font-medium text-[#8F5B12] underline-offset-2 hover:underline cursor-pointer"
            >
              Simulate scanning an already-registered fingerprint (tests FR-03)
            </button>

            {capturedFingers.length > 0 && (
              <ul className="divide-y divide-[#EFECE6] border-t border-[#DDDAD2] pt-2 text-xs">
                {capturedFingers.map((f) => (
                  <li key={f.fingerSlot} className="flex items-center justify-between py-1.5">
                    <div>
                      <span className="font-semibold text-[#1C2421]">
                        {FINGER_LABELS[f.fingerSlot]}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-[#6C756F]">
                        Template encrypted on save
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setCapturedFingers((prev) =>
                          prev.filter((item) => item.fingerSlot !== f.fingerSlot)
                        )
                      }
                      className="text-[#8E2A2A] hover:opacity-75 cursor-pointer"
                      aria-label={`Remove ${FINGER_LABELS[f.fingerSlot]}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs ${
                feedback.type === 'ok'
                  ? 'border-[#C9D8CF] bg-[#E9F0EC] text-[#1B4332]'
                  : 'border-[#D9B5B5] bg-[#F6E9E9] text-[#8E2A2A]'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              ) : (
                <ShieldAlert size={15} className="mt-0.5 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || capturedFingers.length < 2}
            className="w-full rounded-lg bg-[#1B4332] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {submitting
              ? 'Checking Duplicates & Encrypting...'
              : 'Save Encrypted Voter Record'}
          </button>
        </form>

        {/* Voter DB Directory Table */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6C756F]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by Voter ID, name, or address..."
                className="w-full rounded-lg border border-[#C9C4B8] bg-white py-2 pl-9 pr-3 text-sm text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
              />
            </div>

            <select
              value={constituencyFilter}
              onChange={(e) => setConstituencyFilter(e.target.value)}
              aria-label="Filter by constituency"
              className="rounded-lg border border-[#C9C4B8] bg-white px-3 py-2 text-xs font-medium text-[#1C2421]"
            >
              <option value="ALL">All Constituencies</option>
              {overview.constituencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
            <table className="w-full min-w-[600px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] font-semibold text-[#535D57]">
                  <th className="px-4 py-3">Voter ID</th>
                  <th className="px-4 py-3">Identity (Decrypted for Officer)</th>
                  <th className="px-4 py-3">Constituency</th>
                  <th className="px-4 py-3">Templates</th>
                  <th className="px-4 py-3 text-right">Has Voted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#6C756F]">
                      Loading encrypted voter records...
                    </td>
                  </tr>
                ) : filteredVoters.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[#6C756F]">
                      No voters match this search filter.
                    </td>
                  </tr>
                ) : (
                  filteredVoters.map((v) => (
                    <tr key={v.voter_id} className="hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3 font-mono font-medium text-[#1C2421]">
                        {v.voter_id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#1C2421]">{v.name}</div>
                        <div className="text-[11px] text-[#6C756F]">
                          DOB {v.date_of_birth} · {v.address}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#535D57]">
                        {overview.constituencies.find((c) => c.id === v.constituency_id)?.code ||
                          v.constituency_id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[#1C2421]">
                          {v.enrolledFingers.length} fingers
                        </div>
                        <div className="font-mono text-[10px] text-[#6C756F]">
                          {v.templateDigest}…
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">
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
          <p className="text-xs text-[#6C756F]">
            Notice: Voter records store only a Yes/No voting status (`has_voted`) with zero timestamps and zero reference to the Ballot Database.
          </p>
        </div>
      </div>
    </div>
  );
}
