import { ArrowRight, Search } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { useI18n } from '../lib/i18n';
import type { Announcement, Certification, Department, UserProfile } from '../shared/types';

interface HomePageProps {
  departments: Department[];
  certifications: Certification[];
  announcements: Announcement[];
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}

export function HomePage({ departments, certifications, announcements, user, onNavigate }: HomePageProps) {
  const { t } = useI18n();
  const [verifyQuery, setVerifyQuery] = useState('');

  const handleVerifySubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = verifyQuery.trim();
    if (!trimmed) {
      onNavigate('/verify');
      return;
    }
    if (/^CERT-\d{4}-[A-Z0-9]{8}$/i.test(trimmed)) {
      onNavigate(`/verify/${encodeURIComponent(trimmed.toUpperCase())}`);
    } else {
      onNavigate(`/verify?q=${encodeURIComponent(trimmed)}`);
    }
  };

  const featuredCerts = certifications.slice(0, 6);
  const totalCerts = certifications.length;

  return (
    <div className="bg-[#F6F7F9]">
      {/* Institutional Hero Split */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                <BrandMark code="MDPSA" size={48} className="rounded-full border border-slate-200 p-0.5" />
                <div className="text-xs font-medium tracking-wider text-slate-600 uppercase">
                  {t('hero.kicker')}
                </div>
              </div>

              <h1 className="font-serif text-4xl lg:text-[2.9rem] font-semibold tracking-tight leading-[1.12] text-[#0B1F3A]">
                {t('hero.title')}
              </h1>

              <p className="text-base text-slate-600 leading-relaxed max-w-[58ch]">
                {t('hero.body')}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {user ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(user.role_code === 'admin' ? '/admin' : user.role_code === 'supervisor' ? '/supervisor' : user.role_code === 'instructor' ? '/instructor' : '/portal')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm transition-colors"
                  >
                    <span>{t('hero.open_portal')}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('/login?mode=register')}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm transition-colors"
                    >
                      <span>{t('hero.register')}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/login')}
                      className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:border-[#0B1F3A] rounded-sm transition-colors"
                    >
                      {t('nav.signin')}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Inline Quick Verification Bar */}
            <form onSubmit={handleVerifySubmit} className="pt-6 border-t border-slate-200 space-y-2">
              <label htmlFor="hero-verify-input" className="block text-xs font-semibold tracking-wider text-slate-600 uppercase">
                {t('hero.verify_label')}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  <input
                    id="hero-verify-input"
                    type="text"
                    value={verifyQuery}
                    onChange={(e) => setVerifyQuery(e.target.value)}
                    placeholder={t('hero.verify_placeholder')}
                    className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#F6F7F9] border border-slate-300 rounded-sm focus:bg-white focus:border-[#0B1F3A] focus:outline-none font-mono"
                  />
                </div>
                <button
                  type="submit"
                  className="px-5 py-2.5 text-sm font-medium text-[#0B1F3A] bg-[#CFB05C]/30 hover:bg-[#CFB05C]/45 border border-[#B8933A]/50 rounded-sm transition-colors whitespace-nowrap shrink-0"
                >
                  {t('hero.verify_btn')}
                </button>
              </div>
              <p className="text-xs text-slate-500">
                {t('verify.empty_hint')}{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('/supervisor')}
                  className="font-medium text-[#0B1F3A] underline underline-offset-2 hover:text-[#9A7726]"
                >
                  {t('nav.supervisor_zone')}
                </button>
              </p>
            </form>
          </div>

          <div className="lg:col-span-6 relative min-h-[280px] lg:min-h-[420px] rounded-sm overflow-hidden border border-slate-200 bg-[#0B1F3A]">
            <img
              src="/src/assets/images/hero_academy_campus_1798320588699.jpg"
              alt="Miami-Dade Public Safety Academy headquarters campus courtyard"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#061325]/95 via-[#061325]/70 to-transparent pt-12 pb-5 px-6">
              <p className="text-xs text-[#E5C975] font-semibold tracking-wider uppercase">
                {t('hero.hq_kicker')}
              </p>
              <p className="text-sm text-white mt-0.5">
                {t('hero.hq_sub')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Institutional Facts Row */}
      <section className="bg-[#0B1F3A] text-white border-b border-slate-800">
        <div className="max-w-[1280px] mx-auto px-6 py-7 grid grid-cols-2 lg:grid-cols-4 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          <div className="pt-2 lg:pt-0 lg:pr-6">
            <p className="font-mono text-2xl font-semibold tabular-nums text-[#CFB05C]">{departments.length}</p>
            <p className="text-xs text-slate-300 mt-1">{t('stats.depts')}</p>
          </div>
          <div className="pt-2 lg:pt-0 lg:px-6">
            <p className="font-mono text-2xl font-semibold tabular-nums text-white">{totalCerts}</p>
            <p className="text-xs text-slate-300 mt-1">{t('stats.certs')}</p>
          </div>
          <div className="pt-2 lg:pt-0 lg:px-6">
            <p className="font-mono text-2xl font-semibold tabular-nums text-white">3</p>
            <p className="text-xs text-slate-300 mt-1">{t('stats.tiers')}</p>
          </div>
          <div className="pt-2 lg:pt-0 lg:pl-6">
            <p className="font-mono text-2xl font-semibold tabular-nums text-white">QR</p>
            <p className="text-xs text-slate-300 mt-1">{t('stats.qr')}</p>
          </div>
        </div>
      </section>

      {/* Department Directory */}
      <section className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase mb-1">
              {t('home.depts_kicker')}
            </p>
            <h2 className="font-serif text-3xl font-semibold text-[#0B1F3A]">
              {t('home.depts_title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/departments')}
            className="text-sm font-medium text-[#0B1F3A] hover:text-[#9A7726] inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <span>{t('home.depts_all')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {departments.map((dept) => (
            <button
              key={dept.id}
              type="button"
              onClick={() => onNavigate(`/departments/${dept.slug}`)}
              className="text-left bg-white border border-slate-200 hover:border-[#0B1F3A] p-6 rounded-sm transition-colors flex flex-col justify-between gap-5 group"
            >
              <div className="flex items-start gap-4">
                <BrandMark code={dept.code} logoUrl={dept.logo_url} size={52} className="border border-slate-100" />
                <div className="min-w-0">
                  <p className="font-mono text-xs font-semibold text-slate-500">{dept.code}</p>
                  <h3 className="font-serif text-lg font-semibold text-[#0B1F3A] group-hover:underline underline-offset-2 leading-snug">
                    {dept.name}
                  </h3>
                </div>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                {dept.description}
              </p>
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500 tabular-nums">
                <span>
                  {dept.cert_count ?? 0} certifications · Est. {dept.established_year}
                </span>
                <span className="font-medium text-[#0B1F3A]">{t('home.open_profile')}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Featured Certification Programs */}
      <section className="bg-white border-y border-slate-200">
        <div className="max-w-[1280px] mx-auto px-6 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase mb-1">
                {t('home.certs_kicker')}
              </p>
              <h2 className="font-serif text-3xl font-semibold text-[#0B1F3A]">
                {t('home.certs_title')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/certifications')}
              className="text-sm font-medium text-[#0B1F3A] hover:text-[#9A7726] inline-flex items-center gap-1.5 self-start sm:self-auto"
            >
              <span>{t('home.certs_all')} ({totalCerts})</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-sm">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Certification</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Renewal Cycle</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {featuredCerts.map((cert) => (
                  <tr
                    key={cert.id}
                    onClick={() => onNavigate(`/certifications?q=${encodeURIComponent(cert.abbreviation)}`)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">
                      {cert.abbreviation}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">
                      {cert.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600">
                      {cert.is_community_wide ? 'Community-Wide' : cert.department_code}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {cert.duration_hours} hrs
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {cert.expiration_days} days
                    </td>
                    <td className="py-3.5 px-4 text-xs font-medium text-slate-700 capitalize">
                      {cert.training_status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Latest Announcements */}
      <section id="announcements" className="max-w-[1280px] mx-auto px-6 py-16">
        <div className="mb-8">
          <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase mb-1">
            {t('home.ann_kicker')}
          </p>
          <h2 className="font-serif text-3xl font-semibold text-[#0B1F3A]">
            {t('home.ann_title')}
          </h2>
        </div>

        <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-sm">
          {announcements.map((ann) => (
            <article key={ann.id} className="p-6 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>{ann.department_code || 'Academy-Wide'}</span>
                <span aria-hidden="true">·</span>
                <span>{new Date(ann.published_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</span>
                <span aria-hidden="true">·</span>
                <span>{ann.author_name}</span>
                {ann.is_pinned ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#9A7726]">Pinned Notice</span>
                  </>
                ) : null}
              </div>
              <h3 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                {ann.title}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                {ann.body}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
