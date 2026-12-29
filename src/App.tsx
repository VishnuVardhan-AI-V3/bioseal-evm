import { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { ArchitectureView } from './components/ArchitectureView';
import { AuthorityView } from './components/AuthorityView';
import { EnrollmentView } from './components/EnrollmentView';
import { OverviewView } from './components/OverviewView';
import { PollingOfficerView } from './components/PollingOfficerView';
import { StaffSignInModal } from './components/StaffSignInModal';
import { SystemAdminView } from './components/SystemAdminView';
import { TopBar, type AppRoute } from './components/TopBar';
import { VotingKioskView } from './components/VotingKioskView';
import { api, setAuthToken } from './lib/api';
import type { AuthSession, ElectionOverviewResponse, UserRole } from './types';

type StaffRole = Exclude<UserRole, 'voter'>;

const STAFF_TABS: Array<{ role: StaffRole; label: string; limit: string }> = [
  { role: 'enrollment_officer', label: 'Enrollment Officer', limit: 'Voter DB only · No ballot access' },
  { role: 'polling_officer', label: 'Polling Officer', limit: 'Stations & referrals · No choice access' },
  { role: 'system_admin', label: 'System Admin', limit: 'Infra & logs · Cannot decrypt ballots' },
  { role: 'election_authority', label: 'Election Authority', limit: 'Polling & 2-of-3 tally ceremony' },
];

export default function App() {
  const [route, setRoute] = useState<AppRoute>('overview');
  const [overview, setOverview] = useState<ElectionOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [session, setSession] = useState<AuthSession | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [signInTargetRole, setSignInTargetRole] = useState<StaffRole>('enrollment_officer');

  const refreshOverview = useCallback(async () => {
    try {
      const data = await api.getOverview();
      setOverview(data);
      setLoadError(null);
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshOverview();
  }, [refreshOverview]);

  const handleOpenRole = (role: StaffRole) => {
    if (session?.role === role) {
      setRoute('operations');
      return;
    }
    setSignInTargetRole(role);
    setSignInOpen(true);
  };

  const handleAuthenticated = (newSession: AuthSession) => {
    setSession(newSession);
    setRoute('operations');
    refreshOverview();
  };

  const handleSignOut = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore network error on logout
    }
    setAuthToken(null);
    setSession(null);
    if (route === 'operations') {
      setRoute('overview');
    }
    refreshOverview();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F3EE] text-[#1C2421]">
      <TopBar
        activeRoute={route}
        onNavigate={setRoute}
        session={session}
        onOpenSignIn={() => {
          setSignInTargetRole(session?.role && session.role !== 'voter' ? session.role : 'enrollment_officer');
          setSignInOpen(true);
        }}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-8 sm:px-6 lg:px-8">
        {loading && !overview ? (
          <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-sm text-[#535D57]">
            <RefreshCw size={22} className="animate-spin text-[#1B4332]" />
            <p>Loading isolated election databases and public encryption key...</p>
          </div>
        ) : loadError && !overview ? (
          <div className="mx-auto max-w-md rounded-xl border border-[#D9B5B5] bg-white p-8 text-center">
            <h2 className="font-display text-2xl font-semibold text-[#8E2A2A]">
              Unable to reach election server
            </h2>
            <p className="mt-2 text-sm text-[#535D57]">{loadError}</p>
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                refreshOverview();
              }}
              className="mt-5 rounded-lg bg-[#1B4332] px-5 py-2 text-sm font-semibold text-white hover:bg-[#143326] cursor-pointer"
            >
              Retry Connection
            </button>
          </div>
        ) : overview ? (
          <>
            {route === 'overview' && (
              <OverviewView
                overview={overview}
                onNavigate={setRoute}
                onOpenRole={handleOpenRole}
              />
            )}

            {route === 'kiosk' && (
              <VotingKioskView overview={overview} onRefresh={refreshOverview} />
            )}

            {route === 'architecture' && <ArchitectureView overview={overview} />}

            {route === 'operations' && (
              <div className="space-y-8">
                {/* Role Switcher / Access Guard Bar */}
                <div className="flex flex-col gap-3 rounded-xl border border-[#DDDAD2] bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-1">
                    {STAFF_TABS.map((tab) => {
                      const active = session?.role === tab.role;
                      return (
                        <button
                          key={tab.role}
                          type="button"
                          onClick={() => handleOpenRole(tab.role)}
                          className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#1B4332] text-white'
                              : 'text-[#535D57] hover:bg-[#EFECE6] hover:text-[#1C2421]'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>
                  {session ? (
                    <div className="inline-flex items-center gap-1.5 px-2 text-xs text-[#1B4332] whitespace-nowrap shrink-0">
                      <ShieldCheck size={14} />
                      <span className="font-semibold">{session.displayName}</span>
                    </div>
                  ) : null}
                </div>

                {!session ? (
                  <div className="mx-auto max-w-xl rounded-xl border border-[#DDDAD2] bg-white p-10 text-center">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#EFECE6] text-[#1C2421]">
                      <Lock size={22} />
                    </div>
                    <h2 className="mt-4 font-display text-2xl font-semibold text-[#1C2421]">
                      Staff Authentication Required
                    </h2>
                    <p className="mt-2 text-sm text-[#535D57]">
                      Select any operational role above or sign in below with MFA verification. The server enforces strict separation between Voter DB, Ballot DB, and Tally Decryption endpoints.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSignInTargetRole('enrollment_officer');
                        setSignInOpen(true);
                      }}
                      className="mt-6 rounded-lg bg-[#1B4332] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#143326] cursor-pointer"
                    >
                      Sign In With Role MFA
                    </button>
                  </div>
                ) : (
                  <>
                    {session.role === 'enrollment_officer' && (
                      <EnrollmentView overview={overview} onRefresh={refreshOverview} />
                    )}
                    {session.role === 'polling_officer' && (
                      <PollingOfficerView overview={overview} onRefresh={refreshOverview} />
                    )}
                    {session.role === 'system_admin' && (
                      <SystemAdminView overview={overview} onRefresh={refreshOverview} />
                    )}
                    {session.role === 'election_authority' && (
                      <AuthorityView overview={overview} onRefresh={refreshOverview} />
                    )}
                  </>
                )}
              </div>
            )}
          </>
        ) : null}
      </main>

      <footer className="border-t border-[#DDDAD2] bg-[#FAF9F6] py-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 text-xs text-[#6C756F] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>CivicSeal EVM · Controlled Mock Election Pilot</span>
          <span>
            Separate Voter &amp; Ballot Databases · No Raw Fingerprint Images Stored · Zero Ballot-to-Voter Linkage
          </span>
        </div>
      </footer>

      <StaffSignInModal
        open={signInOpen}
        initialRole={signInTargetRole}
        onClose={() => setSignInOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
