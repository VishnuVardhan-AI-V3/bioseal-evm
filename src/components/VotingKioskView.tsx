import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  Globe,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  Upload,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import { api, encryptBallotLocally } from '../lib/api';
import { FINGER_LABELS, KIOSK_TEXT } from '../lib/i18n';
import type {
  CastVoteResponse,
  ElectionOverviewResponse,
  IdentifyVoterResponse,
  SupportedLocale,
} from '../types';
import { FingerprintPad } from './FingerprintPad';
import { PartySymbol } from './PartySymbol';

interface VotingKioskViewProps {
  overview: ElectionOverviewResponse;
  onRefresh: () => Promise<void>;
}

const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: 'English',
  hi: 'हिन्दी',
  te: 'తెలుగు',
};

const AUTO_RESET_SECONDS = 6;

export function VotingKioskView({ overview, onRefresh }: VotingKioskViewProps) {
  const [locale, setLocale] = useState<SupportedLocale>('en');
  const [stationId, setStationId] = useState(overview.stations[0]?.id || 'STN-B01');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'biometric' | 'alt_token'>('biometric');
  const [rawThumbSignal, setRawThumbSignal] = useState<string>('');
  const [captureCursor, setCaptureCursor] = useState<number>(0);
  const [identifying, setIdentifying] = useState(false);
  const [identified, setIdentified] = useState<IdentifyVoterResponse | null>(null);
  const [altToken, setAltToken] = useState('');
  const [simulateLivenessFail, setSimulateLivenessFail] = useState(false);
  const [simulateUnauthorizedDevice, setSimulateUnauthorizedDevice] = useState(false);
  const [simulateInterrupt, setSimulateInterrupt] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [scanState, setScanState] = useState<'idle' | 'scanning' | 'verified' | 'rejected'>('idle');
  const [lastCipherPreview, setLastCipherPreview] = useState<string | null>(null);
  const [lastNonce, setLastNonce] = useState<string | null>(null);
  const [result, setResult] = useState<CastVoteResponse | null>(null);
  const [countdown, setCountdown] = useState<number>(AUTO_RESET_SECONDS);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const t = KIOSK_TEXT[locale];
  const station = overview.stations.find((s) => s.id === stationId) || overview.stations[0];
  const constituency = overview.constituencies.find((c) => c.id === station?.constituencyId);
  const device = overview.devices.find((d) => d.id === station?.deviceId);

  const isClosed = overview.pollingStatus === 'closed';
  const isOffline = !overview.networkOnline;
  const isDeviceFailed = device?.status === 'failed';
  const remainingVoters = Math.max(overview.metrics.totalEnrolled - overview.metrics.totalVoted, 0);

  useEffect(() => {
    if (!overview.stations.some((s) => s.id === stationId) && overview.stations[0]) {
      setStationId(overview.stations[0].id);
    }
  }, [overview.stations, stationId]);

  // Reset countdown cleanly when entering Step 3 (unless polling is closed)
  useEffect(() => {
    if (step !== 3 || isClosed) return;
    setCountdown(AUTO_RESET_SECONDS);
    const interval = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [step, isClosed]);

  // Return automatically to Step 1 for the next voter when countdown completes
  useEffect(() => {
    if (step === 3 && !isClosed && countdown <= 0) {
      handleResetSession();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, isClosed, countdown]);

  const clearBiometricScan = () => {
    setIdentified(null);
    setResult(null);
    setScanState('idle');
  };

  const handleResetSession = () => {
    setStep(1);
    setSelectedPartyId(null);
    setRawThumbSignal('');
    clearBiometricScan();
    setAltToken('');
    setLastCipherPreview(null);
    setLastNonce(null);
    setSimulateLivenessFail(false);
    setSimulateUnauthorizedDevice(false);
    setSimulateInterrupt(false);
    setCountdown(AUTO_RESET_SECONDS);
  };

  const handleIdentifyThumb = async (signalOverride?: string) => {
    const manual = (signalOverride ?? rawThumbSignal).trim();
    const enrolledPool = overview.demoFixtures.filter((f) => Boolean(f.voterId));
    let signal = manual;

    // When tapping the single optical pad without typing a code, simulate placing
    // a live thumb from the registered dataset and match it via 1:N server lookup.
    if (!signal && enrolledPool.length > 0) {
      const nextFixture = enrolledPool[captureCursor % enrolledPool.length];
      signal = nextFixture.fingerSignal;
      setCaptureCursor((prev) => (prev + 1) % enrolledPool.length);
    }

    if (!station || !signal) {
      setIdentified({
        ok: false,
        code: 'NO_MATCH',
        message: 'No biometric reader signal captured. Place your finger on the scanner or enter a print code.',
        elapsedMs: 0,
      });
      setScanState('rejected');
      return;
    }

    setAuthMode('biometric');
    setRawThumbSignal(signal);
    setIdentifying(true);
    setResult(null);
    setIdentified(null);
    setScanState('scanning');

    try {
      await new Promise((resolve) => setTimeout(resolve, 480));
      const matchRes = await api.identifyVoter({
        stationId: station.id,
        fingerSignal: signal,
        deviceIdOverride: simulateUnauthorizedDevice ? 'DEV-UNAUTH-999' : undefined,
        livenessDetected: !simulateLivenessFail,
      });
      setIdentified(matchRes);
      setScanState(matchRes.ok ? 'verified' : 'rejected');
      await onRefresh();
    } catch (err) {
      setScanState('rejected');
      setIdentified({
        ok: false,
        code: 'NETWORK_OFFLINE',
        message: (err as Error).message,
        elapsedMs: 0,
      });
    } finally {
      setIdentifying(false);
    }
  };

  const handleThumbImageScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Hash file bytes locally inside the browser — raw image is NEVER sent or stored
    const buf = await file.arrayBuffer();
    const hashBuf = await window.crypto.subtle.digest('SHA-256', buf);
    const hex = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 24)
      .toUpperCase();
    const derivedSignal = `FP-SCAN-${hex}`;
    e.target.value = '';
    await handleIdentifyThumb(derivedSignal);
  };

  const handleCastVote = async () => {
    if (!selectedPartyId || !station) return;
    if (authMode === 'biometric' && (!identified || !identified.ok || !rawThumbSignal.trim())) {
      return;
    }

    setSubmitting(true);
    setScanState('scanning');
    setResult(null);

    try {
      // FR-10: Encrypt ballot LOCALLY inside browser with RSA-OAEP-256 + fresh randomness
      // BEFORE it leaves the local polling booth!
      const { encryptedBase64, nonceHex } = await encryptBallotLocally(
        selectedPartyId,
        overview.publicKeyJwk
      );
      setLastCipherPreview(`${encryptedBase64.slice(0, 44)}…${encryptedBase64.slice(-20)}`);
      setLastNonce(nonceHex);

      // Brief tactile delay before atomic commit
      await new Promise((resolve) => setTimeout(resolve, 420));

      const response = await api.castVote({
        stationId: station.id,
        encryptedBallotBase64: encryptedBase64,
        fingerSignal: authMode === 'biometric' ? rawThumbSignal : undefined,
        altToken: authMode === 'alt_token' ? altToken : undefined,
        deviceIdOverride: simulateUnauthorizedDevice ? 'DEV-UNAUTH-999' : undefined,
        livenessDetected: !simulateLivenessFail,
        simulateInterrupt,
      });

      setResult(response);
      if (response.ok) {
        setScanState('verified');
        // Immediately wipe selected party AND matched voter profile from booth memory (PRD Sec 6.2)
        setSelectedPartyId(null);
        setIdentified(null);
        setRawThumbSignal('');
        setStep(3);
      } else {
        setScanState('rejected');
      }
      await onRefresh();
    } catch (err) {
      setScanState('rejected');
      setResult({
        ok: false,
        code: 'NETWORK_OFFLINE',
        message: (err as Error).message,
        elapsedMs: 0,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Booth Header & Controls */}
      <div className="flex flex-col gap-4 border-b border-[#DDDAD2] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-[#535D57]">
            {constituency?.name || station?.constituencyId} · Station {station?.code} · Scanner{' '}
            {device?.serialNumber || 'Unassigned'} ({device?.status || 'offline'})
          </p>
          <h1 className="mt-2 font-display text-3xl font-semibold text-[#1C2421]">{t.heading}</h1>
          <p className="mt-1 text-sm text-[#535D57]">{t.subheading}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Polling station selector */}
          <label className="sr-only" htmlFor="station-select">
            Active Polling Station
          </label>
          <select
            id="station-select"
            value={station?.id || stationId}
            onChange={(e) => {
              setStationId(e.target.value);
              handleResetSession();
            }}
            className="rounded-lg border border-[#C9C4B8] bg-white px-3 py-2 text-xs font-medium text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
          >
            {overview.stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name} ({overview.metrics.totalEnrolled} voters)
              </option>
            ))}
          </select>

          {/* Local Language Accessibility Toggle */}
          <div className="inline-flex items-center rounded-lg border border-[#C9C4B8] bg-white p-0.5">
            <span className="px-2 text-[#6C756F]" aria-hidden="true">
              <Globe size={14} />
            </span>
            {(['en', 'hi', 'te'] as SupportedLocale[]).map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocale(loc)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  locale === loc
                    ? 'bg-[#1B4332] text-white'
                    : 'text-[#535D57] hover:text-[#1C2421]'
                }`}
              >
                {LOCALE_LABELS[loc]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Operational Pause / Closed / Fault Warnings */}
      {isClosed && (
        <div className="flex items-start gap-3 rounded-xl border border-[#D9B5B5] bg-[#F6E9E9] p-4 text-sm text-[#8E2A2A]">
          <Lock size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">{t.pollingClosedTitle}</p>
            <p className="mt-0.5 text-xs text-[#6B2121]">{t.pollingClosedBody}</p>
          </div>
        </div>
      )}

      {!isClosed && isOffline && (
        <div className="flex items-start gap-3 rounded-xl border border-[#E0CAA5] bg-[#F7EFE2] p-4 text-sm text-[#8F5B12]">
          <WifiOff size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">{t.networkPausedTitle}</p>
            <p className="mt-0.5 text-xs text-[#6F460E]">{t.networkPausedBody}</p>
          </div>
        </div>
      )}

      {!isClosed && !isOffline && isDeviceFailed && (
        <div className="flex items-start gap-3 rounded-xl border border-[#E0CAA5] bg-[#F7EFE2] p-4 text-sm text-[#8F5B12]">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-semibold">{t.deviceFailedTitle}</p>
            <p className="mt-0.5 text-xs text-[#6F460E]">{t.deviceFailedBody}</p>
          </div>
        </div>
      )}

      {/* Stepper Header */}
      <div className="grid grid-cols-3 border-b border-[#DDDAD2] pb-3 text-xs font-semibold">
        {[
          { num: 1 as const, label: t.step1Label },
          { num: 2 as const, label: t.step2Label },
          { num: 3 as const, label: t.step3Label },
        ].map((s) => (
          <div
            key={s.num}
            className={`pb-1 ${
              step === s.num
                ? 'text-[#1B4332]'
                : step > s.num
                  ? 'text-[#535D57]'
                  : 'text-[#9CA39E]'
            }`}
          >
            {s.label}
          </div>
        ))}
      </div>

      {/* STEP 1: Select Party */}
      {step === 1 && (
        <div className="space-y-6">
          <p className="text-sm text-[#535D57]">{t.selectInstruction}</p>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {overview.parties.map((party) => {
              const selected = selectedPartyId === party.id;
              return (
                <button
                  key={party.id}
                  type="button"
                  disabled={isClosed}
                  onClick={() => setSelectedPartyId(party.id)}
                  className={`flex min-h-[96px] items-center justify-between gap-4 rounded-xl border p-5 text-left transition-all duration-150 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                    selected
                      ? 'border-[#1B4332] bg-[#E9F0EC]'
                      : 'border-[#DDDAD2] bg-white hover:border-[#C9C4B8]'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <PartySymbol symbol={party.symbol} color={party.color} size={46} />
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xs font-semibold text-[#6C756F]">
                          {party.code}.
                        </span>
                        <span className="font-display text-lg font-semibold text-[#1C2421] truncate">
                          {party.name[locale]}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#535D57]">{party.manifestoLine[locale]}</p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {selected ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B4332]">
                        <CheckCircle2 size={16} />
                        {t.selectedBadge}
                      </span>
                    ) : (
                      <span className="block h-5 w-5 rounded-full border border-[#C9C4B8]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#DDDAD2] pt-5">
            {!isClosed ? (
              <p className="inline-flex items-center gap-2 text-xs text-[#535D57]">
                <RefreshCw size={13} className="shrink-0 text-[#1B4332]" />
                <span>
                  <span className="font-mono font-semibold text-[#1C2421] tabular-nums">
                    {remainingVoters}
                  </span>{' '}
                  {t.votersRemainingLabel} · {t.repeatCycleInstruction}
                </span>
              </p>
            ) : (
              <p className="text-xs font-medium text-[#8E2A2A]">{t.cycleStoppedClosed}</p>
            )}
            <button
              type="button"
              disabled={!selectedPartyId || isClosed}
              onClick={() => {
                setResult(null);
                setScanState('idle');
                setStep(2);
              }}
              className="rounded-lg bg-[#1B4332] px-6 py-3 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {t.continueToConfirm}
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Biometric Confirmation & Local RSA-OAEP Encryption */}
      {step === 2 && (
        <div className="mx-auto max-w-2xl">
          {/* Single Biometric Verification Panel */}
          <div className="space-y-6 rounded-xl border border-[#DDDAD2] bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE6] pb-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1C2421]">
                  {t.confirmHeading}
                </h2>
                <p className="mt-1 text-xs text-[#535D57]">{t.confirmBody}</p>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2C4A5E] hover:underline cursor-pointer shrink-0"
              >
                <ChevronLeft size={14} />
                {t.changeChoice}
              </button>
            </div>

            {/* Biometric vs Supervised Alternative Token Tabs */}
            <div className="inline-flex rounded-lg border border-[#DDDAD2] bg-[#FAF9F6] p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('biometric');
                  setResult(null);
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  authMode === 'biometric'
                    ? 'bg-white text-[#1C2421] shadow-sm'
                    : 'text-[#535D57] hover:text-[#1C2421]'
                }`}
              >
                {t.biometricTab}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('alt_token');
                  setResult(null);
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  authMode === 'alt_token'
                    ? 'bg-white text-[#1C2421] shadow-sm'
                    : 'text-[#535D57] hover:text-[#1C2421]'
                }`}
              >
                {t.altTokenTab}
              </button>
            </div>

            {authMode === 'biometric' ? (
              <div className="space-y-4">
                {/* Blind Scanner Waiting State OR Matched Voter Profile from Database */}
                {!identified?.voter ? (
                  <div className="space-y-5 rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-6">
                    <div className="flex flex-col items-center justify-center gap-4">
                      <FingerprintPad
                        state={isOffline || isClosed || isDeviceFailed ? 'disabled' : scanState}
                        label={
                          identifying
                            ? 'Searching encrypted Voter Database (1:N)...'
                            : t.placeFinger
                        }
                        sublabel={`Key ${overview.publicKeyFingerprint} · RSA-OAEP-256 local encryption`}
                        onClick={
                          identifying || submitting || isClosed
                            ? undefined
                            : () => handleIdentifyThumb()
                        }
                      />
                      <button
                        type="button"
                        disabled={identifying || submitting || isClosed}
                        onClick={() => handleIdentifyThumb()}
                        className="rounded-lg bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                      >
                        {identifying ? 'Authenticating Finger...' : 'Authenticate Fingerprint & Match'}
                      </button>
                    </div>

                    {/* Direct scanner signal input or print image file scan */}
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleIdentifyThumb();
                      }}
                      className="flex flex-col gap-2 border-t border-[#E4E1D9] pt-4 sm:flex-row sm:items-center"
                    >
                      <label htmlFor="thumb-signal-input" className="sr-only">
                        Optional scanner signal or enrolled thumb code
                      </label>
                      <input
                        id="thumb-signal-input"
                        type="text"
                        value={rawThumbSignal}
                        onChange={(e) => setRawThumbSignal(e.target.value)}
                        placeholder="Optional: enter enrolled FP-... code or scan print file"
                        className="min-w-0 flex-1 rounded-lg border border-[#C9C4B8] bg-white px-3 py-2 font-mono text-xs text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#C9C4B8] bg-white px-3.5 py-2 text-xs font-semibold text-[#2C4A5E] hover:bg-[#EFECE6] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Upload size={13} />
                        Scan Print File
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleThumbImageScan}
                        className="hidden"
                      />
                    </form>

                    <details className="border-t border-[#E4E1D9] pt-3 text-xs text-[#535D57]">
                      <summary className="cursor-pointer font-medium hover:text-[#1C2421]">
                        Exception &amp; security test options
                      </summary>
                      <div className="mt-2.5 space-y-2 text-[#1C2421]">
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={simulateLivenessFail}
                            onChange={(e) => setSimulateLivenessFail(e.target.checked)}
                            className="mt-0.5 accent-[#1B4332]"
                          />
                          <span>Simulate spoof / failed liveness detection</span>
                        </label>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={simulateUnauthorizedDevice}
                            onChange={(e) => setSimulateUnauthorizedDevice(e.target.checked)}
                            className="mt-0.5 accent-[#1B4332]"
                          />
                          <span>Simulate unauthorized biometric device (FR-04)</span>
                        </label>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={simulateInterrupt}
                            onChange={(e) => setSimulateInterrupt(e.target.checked)}
                            className="mt-0.5 accent-[#1B4332]"
                          />
                          <span>Simulate mid-commit interruption (proves atomic rollback)</span>
                        </label>
                      </div>
                    </details>
                  </div>
                ) : (
                  <div
                    className={`rounded-xl border p-5 space-y-4 ${
                      identified.ok
                        ? 'border-[#1B4332] bg-[#E9F0EC]'
                        : 'border-[#D9B5B5] bg-[#F6E9E9]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#00000014] pb-3">
                      <div className="flex items-center gap-2.5">
                        <UserCheck
                          size={20}
                          className={identified.ok ? 'text-[#1B4332]' : 'text-[#8E2A2A]'}
                        />
                        <div>
                          <div className="text-[11px] font-medium text-[#535D57]">
                            Matched From Encrypted Voter DB · {identified.matchScorePercent}% match ·{' '}
                            {identified.elapsedMs}ms
                          </div>
                          <h3 className="font-display text-xl font-semibold text-[#1C2421]">
                            {identified.voter.name}
                          </h3>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          clearBiometricScan();
                          setRawThumbSignal('');
                        }}
                        className="text-xs font-semibold text-[#2C4A5E] hover:underline cursor-pointer"
                      >
                        Scan Another Thumb
                      </button>
                    </div>

                    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-xs sm:grid-cols-2">
                      <div>
                        <dt className="text-[#535D57]">Voter ID</dt>
                        <dd className="font-mono font-semibold text-[#1C2421]">
                          {identified.voter.voter_id}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#535D57]">Date of Birth</dt>
                        <dd className="font-mono text-[#1C2421]">
                          {identified.voter.date_of_birth}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#535D57]">Matched Finger</dt>
                        <dd className="font-medium text-[#1C2421]">
                          {identified.matchedFingerSlot
                            ? FINGER_LABELS[identified.matchedFingerSlot] || identified.matchedFingerSlot
                            : 'Biometric Template'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[#535D57]">Eligibility Status</dt>
                        <dd
                          className={`font-semibold ${
                            identified.ok ? 'text-[#1B4332]' : 'text-[#8E2A2A]'
                          }`}
                        >
                          {identified.voter.has_voted
                            ? 'Already Voted (Blocked)'
                            : identified.ok
                              ? 'Eligible — Ready to Cast Vote'
                              : 'Not Eligible at This Booth'}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-[#535D57]">Registered Address</dt>
                        <dd className="text-[#1C2421]">{identified.voter.address}</dd>
                      </div>
                    </dl>

                    {identified.ok ? (
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#00000014] pt-4">
                        <span className="text-[11px] text-[#535D57]">
                          Selected party stays encrypted locally &amp; separated from this profile.
                        </span>
                        <button
                          type="button"
                          disabled={submitting || isClosed}
                          onClick={handleCastVote}
                          className="rounded-lg bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {submitting
                            ? t.encryptingLocally
                            : 'Cast Selected Vote Using Verified Profile'}
                        </button>
                      </div>
                    ) : (
                      <p className="border-t border-[#D9B5B5] pt-3 text-xs font-medium text-[#8E2A2A]">
                        {identified.message}
                      </p>
                    )}
                  </div>
                )}

                {/* Non-matched error banner (No Match / Referred / Spoof / Offline / Device Fault) */}
                {identified && !identified.ok && !identified.voter && (
                  <div className="rounded-xl border border-[#D9B5B5] bg-[#F6E9E9] p-4 text-sm text-[#8E2A2A]">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert size={18} className="mt-0.5 shrink-0" />
                      <div className="space-y-1">
                        <p className="font-semibold">
                          {identified.code.replace(/_/g, ' ')}
                          {identified.elapsedMs > 0 ? ` · ${identified.elapsedMs}ms` : ''}
                        </p>
                        <p className="text-xs leading-relaxed text-[#6B2121]">
                          {identified.message}
                        </p>
                        {identified.referralId && (
                          <p className="font-mono text-xs font-semibold text-[#8E2A2A]">
                            Referral Case: {identified.referralId}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4 rounded-xl border border-[#EFECE6] bg-[#FAF9F6] p-6">
                <div className="flex items-start gap-2.5 text-sm text-[#1C2421]">
                  <KeyRound size={18} className="mt-0.5 text-[#2C4A5E] shrink-0" />
                  <p>{t.altTokenPrompt}</p>
                </div>
                <input
                  type="text"
                  value={altToken}
                  onChange={(e) => setAltToken(e.target.value.toUpperCase())}
                  placeholder={t.altTokenPlaceholder}
                  className="w-full rounded-lg border border-[#C9C4B8] bg-white px-3.5 py-2.5 font-mono text-sm tracking-wider text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={submitting || !altToken.trim() || isClosed}
                  onClick={handleCastVote}
                  className="rounded-lg bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? t.encryptingLocally : 'Redeem Token & Cast Vote'}
                </button>
              </div>
            )}

            {/* Rejection / Exception Message */}
            {result && !result.ok && (
              <div className="rounded-xl border border-[#D9B5B5] bg-[#F6E9E9] p-4 text-sm text-[#8E2A2A]">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert size={18} className="mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {result.code.replace(/_/g, ' ')}
                      {typeof result.elapsedMs === 'number' && result.elapsedMs > 0
                        ? ` · ${result.elapsedMs}ms`
                        : ''}
                    </p>
                    <p className="text-xs leading-relaxed text-[#6B2121]">{result.message}</p>
                    {result.referralId && (
                      <p className="font-mono text-xs font-semibold text-[#8E2A2A]">
                        Referral Case: {result.referralId}
                      </p>
                    )}
                    {result.transactionStatus === 'rolled_back' && (
                      <p className="text-xs font-medium text-[#1C2421]">
                        Atomic guarantee verified: Voter DB status stayed unchanged and 0 partial ballots were saved.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Live Client-Side Encryption Proof */}
            {lastCipherPreview && (
              <div className="rounded-lg border border-[#DDDAD2] bg-[#FAF9F6] p-3.5 text-xs">
                <div className="flex items-center justify-between text-[#535D57]">
                  <span className="font-semibold text-[#1C2421]">Local Encryption Payload (FR-10)</span>
                  <span className="font-mono tabular-nums">Nonce: {lastNonce?.slice(0, 12)}…</span>
                </div>
                <p className="mt-1.5 break-all font-mono text-[11px] text-[#535D57]">
                  {lastCipherPreview}
                </p>
              </div>
            )}
            <div className="space-y-2 border-t border-[#EFECE6] pt-3 text-[11px] leading-relaxed text-[#6C756F]">
              <p className="flex items-start gap-2 rounded-lg border border-[#DCE5DF] bg-[#F4F7F5] px-3 py-2 text-xs text-[#1C2421]">
                <RefreshCw size={13} className="mt-0.5 shrink-0 text-[#1B4332]" />
                <span>
                  {isClosed ? (
                    <span className="font-medium text-[#8E2A2A]">{t.cycleStoppedClosed}</span>
                  ) : (
                    <>
                      <span className="font-semibold text-[#1B4332]">Next voter cycle:</span>{' '}
                      {t.repeatCycleInstruction}{' '}
                      <span className="font-mono font-semibold tabular-nums text-[#1C2421]">
                        ({remainingVoters} {t.votersRemainingLabel})
                      </span>
                    </>
                  )}
                </span>
              </p>
              <p>{t.privacyNotice}</p>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: Neutral Confirmation (NEVER shows party alongside voter identity) */}
      {step === 3 && result && result.ok && (
        <div className="mx-auto max-w-xl rounded-xl border border-[#C9D8CF] bg-white p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E9F0EC] text-[#1B4332]">
            <CheckCircle2 size={30} />
          </div>

          <h2 className="mt-5 font-display text-3xl font-semibold text-[#1C2421]">
            {t.confirmedTitle}
          </h2>
          <p className="mt-2 text-sm text-[#535D57]">{t.confirmedSubtitle}</p>

          <dl className="mt-6 divide-y divide-[#EFECE6] rounded-lg border border-[#DDDAD2] bg-[#FAF9F6] text-left text-xs">
            <div className="flex items-center justify-between px-4 py-3">
              <dt className="text-[#535D57]">{t.receiptLabel}</dt>
              <dd className="font-mono font-semibold text-[#1C2421]">{result.receiptCode}</dd>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <dt className="text-[#535D57]">{t.matchTimeLabel}</dt>
              <dd className="font-mono font-semibold text-[#1B4332] tabular-nums">
                {(result.elapsedMs / 1000).toFixed(2)}s (target ≤ 5.00s)
              </dd>
            </div>
            {typeof result.matchScorePercent === 'number' && (
              <div className="flex items-center justify-between px-4 py-3">
                <dt className="text-[#535D57]">Biometric Match Confidence</dt>
                <dd className="font-mono font-semibold text-[#1C2421] tabular-nums">
                  {result.matchScorePercent}%
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between px-4 py-3">
              <dt className="text-[#535D57]">Atomic Transaction Status</dt>
              <dd className="font-semibold text-[#1B4332]">Committed (Zero Link)</dd>
            </div>
            <div className="flex items-center justify-between px-4 py-3">
              <dt className="text-[#535D57]">Selected Party Displayed</dt>
              <dd className="font-semibold text-[#535D57]">Withheld for Ballot Secrecy</dd>
            </div>
          </dl>

          <p className="mt-5 text-xs leading-relaxed text-[#6C756F]">{t.secrecyReminder}</p>

          {!isClosed ? (
            <div className="mt-6 space-y-4 rounded-lg border border-[#DCE5DF] bg-[#F4F7F5] p-4 text-left">
              <div className="flex items-start gap-2.5 text-xs text-[#1C2421]">
                <RefreshCw size={15} className="mt-0.5 shrink-0 text-[#1B4332]" />
                <div className="space-y-1">
                  <p className="font-semibold text-[#1B4332]">
                    {t.autoResetLabel}{' '}
                    <span className="font-mono tabular-nums">{countdown}s</span>
                  </p>
                  <p className="text-[#535D57]">
                    {t.repeatCycleInstruction}{' '}
                    <span className="font-mono font-semibold tabular-nums text-[#1C2421]">
                      ({remainingVoters} {t.votersRemainingLabel})
                    </span>
                  </p>
                </div>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#DCE5DF]">
                <div
                  className="h-full bg-[#1B4332] transition-all duration-1000 ease-linear"
                  style={{ width: `${Math.max((countdown / AUTO_RESET_SECONDS) * 100, 0)}%` }}
                />
              </div>
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={handleResetSession}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] transition-colors cursor-pointer"
                >
                  <RefreshCw size={15} />
                  {t.nextVoterButton} ({countdown}s)
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-[#D9B5B5] bg-[#F6E9E9] p-4 text-left text-xs text-[#8E2A2A]">
              <Lock size={16} className="mt-0.5 shrink-0" />
              <p className="font-medium leading-relaxed">{t.cycleStoppedClosed}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
