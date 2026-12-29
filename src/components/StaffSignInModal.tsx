import { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, X } from 'lucide-react';
import { api, setAuthToken } from '../lib/api';
import type { AuthSession, UserRole } from '../types';

interface StaffSignInModalProps {
  open: boolean;
  initialRole?: Exclude<UserRole, 'voter'>;
  onClose: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

const STAFF_ROLES: Array<{
  role: Exclude<UserRole, 'voter'>;
  title: string;
  limit: string;
  responsibility: string;
}> = [
  {
    role: 'enrollment_officer',
    title: 'Enrollment Officer',
    limit: 'No access to ballots',
    responsibility: 'Registers voter details & enrolls 2+ encrypted fingerprint templates.',
  },
  {
    role: 'polling_officer',
    title: 'Polling Officer',
    limit: 'Cannot see voter choice',
    responsibility: 'Operates local EVM station, swaps failed scanners & resolves referrals.',
  },
  {
    role: 'system_admin',
    title: 'System Administrator',
    limit: 'Cannot decrypt ballots',
    responsibility: 'Maintains servers, network link, integrity verification & audit logs.',
  },
  {
    role: 'election_authority',
    title: 'Election Authority',
    limit: 'Requires 2-of-3 key shares',
    responsibility: 'Opens/closes polling & conducts multi-custodian tally decryption.',
  },
];

export function StaffSignInModal({
  open,
  initialRole = 'enrollment_officer',
  onClose,
  onAuthenticated,
}: StaffSignInModalProps) {
  const [selectedRole, setSelectedRole] = useState<Exclude<UserRole, 'voter'>>(initialRole);
  const [step, setStep] = useState<'role' | 'mfa'>('role');
  const [challengeId, setChallengeId] = useState('');
  const [issuedCode, setIssuedCode] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedRole(initialRole);
      setStep('role');
      setError('');
      setCodeInput('');
      setIssuedCode('');
    }
  }, [open, initialRole]);

  if (!open) return null;

  const handleRequestMfa = async () => {
    setLoading(true);
    setError('');
    try {
      const challenge = await api.requestMfa(selectedRole);
      setChallengeId(challenge.challengeId);
      setIssuedCode(challenge.pilotVerificationCode);
      setCodeInput(challenge.pilotVerificationCode);
      setStep('mfa');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const session = await api.verifyMfa(challengeId, codeInput);
      setAuthToken(session.token);
      setStep('role');
      setCodeInput('');
      setIssuedCode('');
      onAuthenticated(session);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setStep('role');
    setError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C2421]/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="signin-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#DDDAD2] bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#EFECE6] pb-4">
          <div>
            <p className="text-xs font-medium text-[#6C756F]">
              Role-Based Access Control · Multi-Factor Verification
            </p>
            <h2 id="signin-title" className="mt-1 font-display text-2xl font-semibold text-[#1C2421]">
              Staff Role Authentication
            </h2>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-[#6C756F] hover:bg-[#EFECE6] hover:text-[#1C2421] cursor-pointer"
            aria-label="Close sign-in dialog"
          >
            <X size={18} />
          </button>
        </div>

        {step === 'role' ? (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-[#535D57]">
              Select your authorized operational role. Server routes strictly enforce database separation so no single account can read both voter identities and decrypted ballots.
            </p>

            <div className="space-y-2">
              {STAFF_ROLES.map((item) => {
                const active = selectedRole === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => setSelectedRole(item.role)}
                    className={`w-full rounded-lg border px-4 py-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#1B4332] bg-[#E9F0EC]'
                        : 'border-[#DDDAD2] bg-[#FAF9F6] hover:border-[#C9C4B8]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-semibold text-[#1C2421]">{item.title}</span>
                      <span className="text-xs text-[#6C756F]">{item.limit}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#535D57]">{item.responsibility}</p>
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="rounded-lg border border-[#D9B5B5] bg-[#F6E9E9] px-3 py-2 text-xs text-[#8E2A2A]">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-[#DDDAD2] px-4 py-2 text-sm font-medium text-[#535D57] hover:bg-[#EFECE6] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRequestMfa}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60 cursor-pointer"
              >
                <KeyRound size={15} />
                {loading ? 'Issuing MFA Code...' : 'Request MFA Code'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleVerifyMfa} className="mt-5 space-y-4">
            <div className="rounded-lg border border-[#C9D8CF] bg-[#E9F0EC] px-4 py-3 text-xs text-[#1B4332]">
              <p className="font-semibold">Controlled Pilot MFA Challenge Issued</p>
              <p className="mt-1 text-[#1C2421]">
                One-time verification code:{' '}
                <span className="font-mono font-semibold tabular-nums tracking-wider">
                  {issuedCode}
                </span>
              </p>
              <p className="mt-1 text-[#535D57]">
                In production deployments this code is delivered to a hardware security key or registered officer authenticator.
              </p>
            </div>

            <div>
              <label
                htmlFor="mfa-code"
                className="block text-xs font-semibold text-[#1C2421]"
              >
                Enter 6-digit Verification Code
              </label>
              <input
                id="mfa-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, ''))}
                className="mt-1.5 w-full rounded-lg border border-[#C9C4B8] bg-white px-3.5 py-2.5 font-mono text-base tracking-[0.25em] tabular-nums text-[#1C2421] focus:border-[#1B4332] focus:outline-none"
                placeholder="000000"
                required
              />
            </div>

            {error && (
              <div className="rounded-lg border border-[#D9B5B5] bg-[#F6E9E9] px-3 py-2 text-xs text-[#8E2A2A]">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setStep('role');
                  setError('');
                }}
                className="text-xs font-medium text-[#535D57] underline-offset-4 hover:underline cursor-pointer"
              >
                Change role
              </button>
              <button
                type="submit"
                disabled={loading || codeInput.length !== 6}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1B4332] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143326] disabled:opacity-60 cursor-pointer"
              >
                <ShieldCheck size={15} />
                {loading ? 'Verifying...' : 'Verify & Enter Console'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
