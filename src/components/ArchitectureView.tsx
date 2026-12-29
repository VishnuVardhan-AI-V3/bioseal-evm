import { CheckCircle2, Lock, Server, Shield, Smartphone } from 'lucide-react';
import type { ElectionOverviewResponse } from '../types';

interface ArchitectureViewProps {
  overview: ElectionOverviewResponse;
}

const FUNCTIONAL_REQUIREMENTS = [
  { id: 'FR-01', text: 'Store voter ID, name, DOB, address, constituency, and voting status (encrypted PII)', impl: 'Voter DB · AES-256-GCM' },
  { id: 'FR-02', text: 'Enroll fingerprints and store them as encrypted templates, not images', impl: 'Minutiae digest · 0 images' },
  { id: 'FR-03', text: 'Detect duplicate enrollment across all voters and fingers', impl: 'Global HMAC + similarity check' },
  { id: 'FR-04', text: 'Connect biometric device to local system and verify authorization', impl: 'Station device registry' },
  { id: 'FR-05', text: 'Connect local system to server over a secure private network', impl: 'Pause/resume link control' },
  { id: 'FR-06', text: 'Identify voter via 1:N fingerprint search against enrolled records', impl: 'Constituency-scoped match' },
  { id: 'FR-07', text: 'Open matching voter profile and check constituency eligibility', impl: 'Automatic eligibility gate' },
  { id: 'FR-08', text: 'Cast selected vote immediately after match via atomic transaction', impl: 'Commit or rollback snapshot' },
  { id: 'FR-09', text: 'Block a second vote by the same voter across all polling stations', impl: 'Global has_voted enforcement' },
  { id: 'FR-10', text: 'Encrypt each ballot before it leaves the local polling system', impl: 'Browser Web Crypto RSA-OAEP' },
  { id: 'FR-11', text: 'Store ballots in a database separate from voter identity data', impl: 'Isolated dir, random order' },
  { id: 'FR-12', text: 'Count votes only after polling closes and officials unlock key', impl: '2-of-3 Shamir key ceremony' },
  { id: 'FR-13', text: 'Log system and security events without recording any voter choice', impl: 'SHA-256 hash-chained log' },
];

const RISKS_AND_MITIGATIONS = [
  { risk: 'Worn or damaged fingerprints', mitigation: 'Multiple enrolled fingers (2+ required) and supervised alternative verification process.' },
  { risk: 'Wrong match in a large database', mitigation: 'Narrow 1:N search by constituency first and enforce strict acceptance threshold.' },
  { risk: 'Fake fingerprints (spoofing)', mitigation: 'Optical device liveness detection verified before any ballot commitment.' },
  { risk: 'Cyberattack on networked system', mitigation: 'Private network link, device authorization, RBAC MFA, and independent audit chain.' },
  { risk: 'Network outage during polling', mitigation: 'Automatic pause with zero partial votes recorded until link resumes.' },
  { risk: 'Identity and choice linked in capture step', mitigation: 'Ballot encrypted client-side first; identity stripped before Ballot DB insert; no combined logs.' },
  { risk: 'Voters cannot independently verify recorded vote', mitigation: 'Reviewed with Election Authority; neutral receipt reference confirms recording without revealing choice.' },
];

const DELIVERY_PHASES = [
  { step: '01', title: 'Requirements & Security Design', note: 'Dual-database architecture, threat model, and split-key threshold design' },
  { step: '02', title: 'Voter DB & Fingerprint Enrollment', note: 'AES-256-GCM PII encryption, 2+ finger template capture, global duplicate checks' },
  { step: '03', title: 'Biometric Device & EVM Integration', note: 'Authorized station scanner binding, liveness check, and standby replacement' },
  { step: '04', title: 'Voting Flow & Encrypted Ballot DB', note: 'Local RSA-OAEP-256 encryption, atomic commit/rollback, shuffled storage' },
  { step: '05', title: 'Testing & Security Audit', note: 'Hash-chain integrity log, 1-byte tamper detection, RBAC isolation verification' },
  { step: '06', title: 'Controlled Pilot (Mock Elections)', note: 'Active interactive simulation with all voters consolidated into 1 unified booth' },
];

export function ArchitectureView({ overview }: ArchitectureViewProps) {
  return (
    <div className="space-y-12 pb-16">
      <div className="border-b border-[#DDDAD2] pb-5">
        <p className="text-xs font-medium text-[#535D57]">
          System Architecture &amp; Compliance Reference · PRD Version 1.0
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-[#1C2421]">
          Dual-Database Cryptographic Architecture
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#535D57]">
          Voter identity records and encrypted ballots are stored in strictly separated databases with independent access credentials and encryption keys. No single account can read both.
        </p>
      </div>

      {/* Visual Architecture Diagram (PRD Section 8) */}
      <section className="rounded-xl border border-[#DDDAD2] bg-white p-6 lg:p-8">
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-9">
          <div className="rounded-xl border border-[#DDDAD2] bg-[#FAF9F6] p-4 text-center lg:col-span-2">
            <Smartphone size={22} className="mx-auto text-[#1B4332]" />
            <div className="mt-2 font-display text-base font-semibold text-[#1C2421]">
              Biometric Device
            </div>
            <p className="mt-1 text-[11px] text-[#535D57]">
              Authorized scanner · Liveness check · Templates only
            </p>
          </div>

          <div className="text-center font-mono text-xs text-[#6C756F]">→</div>

          <div className="rounded-xl border border-[#DDDAD2] bg-[#FAF9F6] p-4 text-center lg:col-span-2">
            <Shield size={22} className="mx-auto text-[#2C4A5E]" />
            <div className="mt-2 font-display text-base font-semibold text-[#1C2421]">
              Local Polling (EVM)
            </div>
            <p className="mt-1 text-[11px] text-[#535D57]">
              Local RSA-OAEP-256 encryption before leaving booth
            </p>
          </div>

          <div className="text-center font-mono text-[10px] text-[#6C756F]">
            {overview.networkOnline ? 'Private TLS →' : 'Link Paused ✕'}
          </div>

          <div className="space-y-3 lg:col-span-2">
            <div className="rounded-xl border border-[#DDDAD2] bg-[#E9F0EC] p-3.5 text-center">
              <Server size={18} className="mx-auto text-[#1B4332]" />
              <div className="mt-1 text-xs font-semibold text-[#1C2421]">Application Server</div>
              <p className="text-[10px] text-[#535D57]">Atomic commit · Identity stripped</p>
            </div>

            <div className="rounded-lg border border-[#C9C4B8] bg-white p-3">
              <div className="text-xs font-semibold text-[#1C2421]">Voter Database</div>
              <p className="mt-0.5 text-[10px] text-[#535D57]">
                Encrypted profile, templates &amp; has_voted (Key A)
              </p>
            </div>

            <div className="rounded-lg border border-[#C9C4B8] bg-white p-3">
              <div className="flex items-center gap-1 text-xs font-semibold text-[#1C2421]">
                <Lock size={12} className="text-[#2C4A5E]" />
                Ballot Database
              </div>
              <p className="mt-0.5 text-[10px] text-[#535D57]">
                Random ID, ciphertext &amp; HMAC (Key B · Shuffled)
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* FR-01 to FR-13 Matrix */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#1C2421]">
          Functional Requirements Coverage (FR-01 – FR-13)
        </h2>
        <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] font-semibold text-[#535D57]">
                <th className="px-4 py-3">ID</th>
                <th className="px-4 py-3">Requirement</th>
                <th className="px-4 py-3">Implemented Mechanism</th>
                <th className="px-4 py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {FUNCTIONAL_REQUIREMENTS.map((req) => (
                <tr key={req.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3 font-mono font-semibold text-[#1C2421]">{req.id}</td>
                  <td className="px-4 py-3 text-[#1C2421]">{req.text}</td>
                  <td className="px-4 py-3 font-mono text-[11px] text-[#535D57]">{req.impl}</td>
                  <td className="px-4 py-3 text-right font-semibold text-[#1B4332]">
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 size={13} /> Active
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Risks & Mitigations + Delivery Phases */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <section className="space-y-3 lg:col-span-7">
          <h2 className="font-display text-2xl font-semibold text-[#1C2421]">
            Risks &amp; Mitigations
          </h2>
          <div className="overflow-x-auto rounded-xl border border-[#DDDAD2] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#DDDAD2] bg-[#FAF9F6] font-semibold text-[#535D57]">
                  <th className="px-4 py-3">Risk</th>
                  <th className="px-4 py-3">Mitigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {RISKS_AND_MITIGATIONS.map((item) => (
                  <tr key={item.risk}>
                    <td className="px-4 py-3 font-semibold text-[#1C2421] align-top">{item.risk}</td>
                    <td className="px-4 py-3 text-[#535D57]">{item.mitigation}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="space-y-3 lg:col-span-5">
          <h2 className="font-display text-2xl font-semibold text-[#1C2421]">
            Delivery Phases
          </h2>
          <ol className="divide-y divide-[#EFECE6] rounded-xl border border-[#DDDAD2] bg-white">
            {DELIVERY_PHASES.map((phase) => (
              <li key={phase.step} className="flex items-start gap-3 px-4 py-3.5">
                <span className="font-mono text-xs font-semibold text-[#1B4332] pt-0.5">
                  {phase.step}.
                </span>
                <div>
                  <div className="text-sm font-semibold text-[#1C2421]">{phase.title}</div>
                  <div className="mt-0.5 text-xs text-[#535D57]">{phase.note}</div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
}
