import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AuthSession } from '../types';

export type AppRoute = 'overview' | 'kiosk' | 'operations' | 'architecture';

interface TopBarProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  session: AuthSession | null;
  onOpenSignIn: () => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: AppRoute; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'kiosk', label: 'Voting Kiosk' },
  { id: 'operations', label: 'Operations' },
  { id: 'architecture', label: 'Architecture' },
];

export function TopBar({
  activeRoute,
  onNavigate,
  session,
  onOpenSignIn,
  onSignOut,
}: TopBarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[#DDDAD2] bg-[#F5F3EE]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => {
            onNavigate('overview');
            setMobileMenuOpen(false);
          }}
          className="font-display text-xl font-semibold tracking-tight text-[#1C2421] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1B4332]"
        >
          CivicSeal EVM
        </button>

        {/* Zone 2: 4 clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeRoute === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 ${
                  active
                    ? 'text-[#1B4332] font-semibold'
                    : 'text-[#535D57] hover:text-[#1C2421]'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#1B4332]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {session ? (
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-lg border border-[#C9C4B8] bg-white px-4 py-2 text-xs font-semibold text-[#1C2421] hover:bg-[#EFECE6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title={`Signed in as ${session.displayName}`}
            >
              Sign Out
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenSignIn}
              className="rounded-lg bg-[#1B4332] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143326] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Staff Sign In
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DDDAD2] bg-white text-[#1C2421] md:hidden cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* Responsive mobile drawer */}
      {mobileMenuOpen && (
        <nav className="border-t border-[#DDDAD2] bg-white px-4 py-3 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onNavigate(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                    active
                      ? 'bg-[#E9F0EC] text-[#1B4332] font-semibold'
                      : 'text-[#535D57] hover:bg-[#EFECE6]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
