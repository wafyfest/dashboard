import React from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  ArrowLeft,
  Lock,
  Database,
  EyeOff,
  FileText,
  CheckCircle2,
  Camera,
  Cookie,
  Mail,
} from 'lucide-react';
import {
  SunlitAtmosphereOverlay,
  OrganicStalksFrame,
} from '@/components/fest/sunlit/SunlitArtwork';
import { FloatingPillNav } from '@/components/fest/sunlit/FloatingPillNav';

const HIGHLIGHTS = [
  {
    icon: EyeOff,
    title: 'Double-Blind Judging',
    text: 'Surrogate chest codes shield every participant’s name and campus during jury scoring.',
    accent: '#E62E2D',
  },
  {
    icon: Camera,
    title: 'On-Device Selfie AI',
    text: 'Face matching in Find My Photos runs locally in your browser—your selfie is never uploaded.',
    accent: '#569E26',
  },
  {
    icon: Cookie,
    title: 'Zero Ad Tracking',
    text: 'No advertising or marketing profiling cookies; storage is strictly for portal operation.',
    accent: '#D97706',
  },
];

const QUICK_LINKS = [
  { id: 'mandate', label: '1. Mandate' },
  { id: 'collection', label: '2. Data Collected' },
  { id: 'blind-judging', label: '3. Blind Judging' },
  { id: 'photo-gallery', label: '4. AI Gallery' },
  { id: 'security', label: '5. Security & Retention' },
  { id: 'cookies', label: '6. Storage & Analytics' },
  { id: 'contact', label: '7. Contact' },
];

export default function PrivacyPolicyPage() {
  return (
    <div
      className="relative min-h-screen flex flex-col overflow-x-hidden font-body text-[#2D1B06] selection:bg-[#E62E2D] selection:text-[#FFFDF5]"
      style={{
        background:
          'linear-gradient(180deg, #FFD23F 0%, #FFB800 28%, #FFA200 60%, #F3E2A9 100%)',
      }}
    >
      <SunlitAtmosphereOverlay />
      <OrganicStalksFrame />
      <FloatingPillNav />

      {/* Main Content */}
      <main className="relative z-10 flex-1 pt-28 pb-16 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto space-y-8">
          {/* Top Breadcrumb & Title Header */}
          <div className="rounded-[2rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-9 shadow-[0_18px_48px_rgba(146,64,14,0.11)] space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFDF5]/90 border border-[#F59E0B]/30 text-xs font-body font-bold text-[#3D2409] hover:text-[#E62E2D] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[#E62E2D]" />
                <span>Return to Homepage</span>
              </Link>

              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#569E26]/15 border border-[#569E26]/30 text-[11px] font-body font-bold uppercase tracking-wider text-[#3F7D18]">
                <ShieldCheck className="w-3.5 h-3.5" />
                WSF &amp; CIC Official Policy
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="font-display font-bold text-3xl sm:text-5xl text-[#2D1B06] leading-tight">
                Privacy Policy &amp; Data Security
              </h1>
              <p className="font-body text-xs sm:text-sm font-medium text-[#5C3811]">
                Effective Date: December 2026 • 14th State Wafy Wafiyya Arts Fest • Coordination of Islamic Colleges (CIC)
              </p>
            </div>

            {/* 3-Pillar Privacy Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/25 p-4 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-7 h-7 rounded-xl flex items-center justify-center bg-[#FFF8E7] border border-[#F59E0B]/25"
                        style={{ color: item.accent }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <h2 className="font-display font-bold text-base text-[#2D1B06]">
                        {item.title}
                      </h2>
                    </div>
                    <p className="font-body text-xs text-[#4A2C0A]/90 leading-relaxed">
                      {item.text}
                    </p>
                  </div>
                );
              })}
            </div>

            {/* Quick-Jump Pills */}
            <nav aria-label="Privacy policy sections" className="flex flex-wrap gap-1.5 pt-1">
              {QUICK_LINKS.map((link) => (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  className="px-3 py-1 rounded-full bg-[#FFFDF5]/80 hover:bg-[#FFFDF5] border border-[#F59E0B]/25 text-[11px] font-body font-semibold text-[#5C3811] hover:text-[#E62E2D] transition-colors"
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>

          {/* Section 1: Mandate */}
          <section
            id="mandate"
            className="scroll-mt-24 rounded-[1.75rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-8 shadow-[0_14px_36px_rgba(146,64,14,0.08)] space-y-3"
          >
            <h2 className="font-display font-bold text-2xl text-[#2D1B06] flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#E62E2D]/12 text-[#E62E2D] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <span>1. Institutional Mandate &amp; Scope</span>
            </h2>
            <p className="text-sm text-[#4A2C0A] leading-relaxed">
              This Privacy Policy governs the collection, processing, confidentiality, and storage of participant and institutional data across the <strong>14th State Wafy Wafiyya Arts Fest Portal</strong>, operated under the joint jurisdiction of the <strong>Coordination of Islamic Colleges (CIC)</strong> and the <strong>Wafy Students Federation (WSF)</strong>.
            </p>
            <p className="text-sm text-[#4A2C0A] leading-relaxed">
              We are committed to maintaining the highest standards of data security, identity protection, and academic integrity for all participating students, faculty mentors, and fest officials.
            </p>
          </section>

          {/* Section 2: Data Collection */}
          <section
            id="collection"
            className="scroll-mt-24 rounded-[1.75rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-8 shadow-[0_14px_36px_rgba(146,64,14,0.08)] space-y-4"
          >
            <h2 className="font-display font-bold text-2xl text-[#2D1B06] flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#D97706]/15 text-[#B45309] flex items-center justify-center shrink-0">
                <Database className="w-4 h-4" />
              </span>
              <span>2. Information We Collect</span>
            </h2>
            <div className="grid grid-cols-1 gap-3 text-sm text-[#4A2C0A]">
              <div className="p-4 rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/20 space-y-1">
                <strong className="text-[#2D1B06] block">Participant &amp; Student Information</strong>
                <p>Official CIC Admission Number, full name, affiliated college name, competition category, enrolled arts events, and official Hall Ticket portrait photograph.</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/20 space-y-1">
                <strong className="text-[#2D1B06] block">Institutional Officer Information</strong>
                <p>Authorized college representative email, designated role (Admin, Convenor, Stage Controller, Result Tabulator), and audit transaction timestamps.</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/20 space-y-1">
                <strong className="text-[#2D1B06] block">Community &amp; Fest Mood Submissions</strong>
                <p>Optional display names, campus affiliations, wishes/duas, and Fest Mood captions or cheers voluntarily submitted on public festival boards.</p>
              </div>
            </div>
          </section>

          {/* Section 3: Double Blind Judging */}
          <section
            id="blind-judging"
            className="scroll-mt-24 rounded-[1.75rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-8 shadow-[0_14px_36px_rgba(146,64,14,0.08)] space-y-4"
          >
            <h2 className="font-display font-bold text-2xl text-[#2D1B06] flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#569E26]/15 text-[#3F7D18] flex items-center justify-center shrink-0">
                <EyeOff className="w-4 h-4" />
              </span>
              <span>3. Double-Blind Judging &amp; Identity Anonymity</span>
            </h2>
            <div className="p-4 rounded-2xl bg-[#569E26]/10 border border-[#569E26]/25 space-y-2 text-sm text-[#4A2C0A]">
              <div className="flex items-center gap-2 text-[#3F7D18] font-bold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Full Identity Shielding Protocol</span>
              </div>
              <p className="leading-relaxed">
                To eliminate bias, jury scoring sheets operate through decoupled surrogate codes (chest numbers / blind submission IDs). At no point during evaluation do judges have access to a participant&apos;s real name, institutional affiliation, or personal identity. De-anonymization only occurs automatically upon final centralized validation by the Chief Tabulation Board.
              </p>
            </div>
          </section>

          {/* Section 4: AI Photo Gallery */}
          <section
            id="photo-gallery"
            className="scroll-mt-24 rounded-[1.75rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-8 shadow-[0_14px_36px_rgba(146,64,14,0.08)] space-y-3"
          >
            <h2 className="font-display font-bold text-2xl text-[#2D1B06] flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#E62E2D]/12 text-[#E62E2D] flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4" />
              </span>
              <span>4. AI Photo Gallery &amp; On-Device Face Matching</span>
            </h2>
            <p className="text-sm text-[#4A2C0A] leading-relaxed">
              The official <strong>Find My Photos</strong> gallery uses privacy-first, on-device AI face matching so attendees can locate their own stage and campus photographs without browsing other participants&apos; photos. Your selfie is processed locally in your browser and is never uploaded to or stored on our servers. Attendees may request removal of any official event photograph by writing to{' '}
              <a href="mailto:fest@wafycic.com" className="text-[#E62E2D] font-bold hover:underline">
                fest@wafycic.com
              </a>
              .
            </p>
          </section>

          {/* Section 5: Storage & Security */}
          <section
            id="security"
            className="scroll-mt-24 rounded-[1.75rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-8 shadow-[0_14px_36px_rgba(146,64,14,0.08)] space-y-3"
          >
            <h2 className="font-display font-bold text-2xl text-[#2D1B06] flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#D97706]/15 text-[#B45309] flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </span>
              <span>5. Storage, Encryption, Retention &amp; Access Control</span>
            </h2>
            <p className="text-sm text-[#4A2C0A] leading-relaxed">
              All data records are stored in high-availability enterprise database clusters backed by Supabase with Postgres Row-Level Security (RLS). All data in transit is encrypted using TLS 1.3 standards. Strict Role-Based Access Control (RBAC) ensures college coordinators may only view registered students belonging exclusively to their affiliated institution.
            </p>
            <p className="text-sm text-[#4A2C0A] leading-relaxed">
              Official competition records and championship results are archived for institutional history, while temporary operational data and portrait assets are retained only as long as required for verification, appeals, and certificate issuance. Participants may request data correction or deletion through their college coordinator or the Directorate.
            </p>
          </section>

          {/* Section 6: Cookies, Local Storage & Analytics */}
          <section
            id="cookies"
            className="scroll-mt-24 rounded-[1.75rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-8 shadow-[0_14px_36px_rgba(146,64,14,0.08)] space-y-3"
          >
            <h2 className="font-display font-bold text-2xl text-[#2D1B06] flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#569E26]/15 text-[#3F7D18] flex items-center justify-center shrink-0">
                <Cookie className="w-4 h-4" />
              </span>
              <span>6. Cookies, Local Storage &amp; Analytics</span>
            </h2>
            <p className="text-sm text-[#4A2C0A] leading-relaxed">
              We do not use advertising or marketing profiling cookies. Browser storage is used strictly for technical operation, alongside optional aggregate page-view analytics to monitor portal stability and traffic:
            </p>
            <ul className="list-disc list-inside text-sm text-[#4A2C0A] space-y-1.5 pl-1">
              <li>
                <code className="px-1.5 py-0.5 rounded bg-[#FFFDF5] border border-[#F59E0B]/25 text-xs font-mono text-[#2D1B06]">
                  arts_fest_theme
                </code>
                : Saves your preferred visual theme (Dark / Light mode).
              </li>
              <li>
                <code className="px-1.5 py-0.5 rounded bg-[#FFFDF5] border border-[#F59E0B]/25 text-xs font-mono text-[#2D1B06]">
                  sb-auth-token
                </code>
                : Secure encrypted session token to maintain authorized login sessions.
              </li>
              <li>
                <code className="px-1.5 py-0.5 rounded bg-[#FFFDF5] border border-[#F59E0B]/25 text-xs font-mono text-[#2D1B06]">
                  wsf_preloader_seen
                </code>
                : Session flag so the opening animation is not replayed on repeat page loads.
              </li>
            </ul>
          </section>

          {/* Section 7: Inquiries & Redressal */}
          <section
            id="contact"
            className="scroll-mt-24 rounded-[1.75rem] bg-[#FFF8E7]/85 backdrop-blur-md border border-[#FFFDF5]/90 p-6 sm:p-8 shadow-[0_14px_36px_rgba(146,64,14,0.08)] space-y-4"
          >
            <h2 className="font-display font-bold text-2xl text-[#2D1B06] flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-[#E62E2D]/12 text-[#E62E2D] flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </span>
              <span>7. Contact &amp; Grievance Redressal</span>
            </h2>
            <p className="text-sm text-[#4A2C0A] leading-relaxed">
              For data inquiries, rectification or deletion requests, or official verification, please contact the WSF IT &amp; Tabulation Directorate:
            </p>
            <div className="p-4 rounded-2xl bg-[#FFFDF5]/85 border border-[#F59E0B]/25 text-xs space-y-1">
              <p className="font-bold text-[#2D1B06] text-sm">
                Coordination of Islamic Colleges (CIC) - WSF Directorate
              </p>
              <p className="text-[#4A2C0A]">
                14th State Wafy Wafiyya Arts Fest Central Secretariat
              </p>
              <p className="text-[#78440E]">
                Valanchery, Malappuram District, Kerala - 676552
              </p>
              <p className="pt-1.5">
                <a
                  href="mailto:fest@wafycic.com"
                  className="inline-flex items-center gap-1.5 text-[#E62E2D] font-bold hover:underline"
                >
                  <Mail className="w-3.5 h-3.5" />
                  fest@wafycic.com
                </a>
              </p>
            </div>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 mt-auto border-t border-[#9A5B13]/20 bg-[#F3E2A9]/80 backdrop-blur-sm py-6 text-center text-xs text-[#5C3811]">
        <p>© {new Date().getFullYear()} Coordination of Islamic Colleges (CIC) &amp; Wafy Students Federation. All rights reserved.</p>
      </footer>
    </div>
  );
}
