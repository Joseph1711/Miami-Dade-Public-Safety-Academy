import { LanguageSwitcher, useI18n } from '../lib/i18n';
import { BrandMark } from './BrandMark';

export function Footer({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { t } = useI18n();
  return (
    <footer className="bg-[#0B1F3A] text-slate-200 border-t border-[#C5A049]/40">
      <div className="max-w-[1280px] mx-auto px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/10">
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <BrandMark code="MDPSA" size={44} className="bg-white p-0.5 rounded-full" />
              <div>
                <p className="font-serif text-lg font-semibold text-white">
                  {t('brand.full')}
                </p>
                <p className="text-xs text-slate-300">
                  {t('disclaimer.sub')}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">
              {t('hero.body')}
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-[#CFB05C] uppercase">Public Portal</h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>
                <a href="/departments" onClick={(e) => { e.preventDefault(); onNavigate('/departments'); }} className="hover:text-white transition-colors">
                  {t('nav.departments')}
                </a>
              </li>
              <li>
                <a href="/certifications" onClick={(e) => { e.preventDefault(); onNavigate('/certifications'); }} className="hover:text-white transition-colors">
                  {t('nav.certifications')}
                </a>
              </li>
              <li>
                <a href="/training" onClick={(e) => { e.preventDefault(); onNavigate('/training'); }} className="hover:text-white transition-colors">
                  {t('nav.training')}
                </a>
              </li>
              <li>
                <a href="/verify" onClick={(e) => { e.preventDefault(); onNavigate('/verify'); }} className="hover:text-white transition-colors">
                  {t('nav.verify')}
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-[#CFB05C] uppercase">Member Access</h3>
            <ul className="space-y-2 text-sm text-slate-300">
              <li>
                <a href="/login" onClick={(e) => { e.preventDefault(); onNavigate('/login'); }} className="hover:text-white transition-colors">
                  Sign In to Academy Portal
                </a>
              </li>
              <li>
                <a href="/login?mode=register" onClick={(e) => { e.preventDefault(); onNavigate('/login?mode=register'); }} className="hover:text-white transition-colors">
                  Register Member Account
                </a>
              </li>
              <li>
                <a href="/supervisor" onClick={(e) => { e.preventDefault(); onNavigate('/supervisor'); }} className="text-[#CFB05C] hover:text-white font-medium transition-colors">
                  {t('nav.supervisor_zone')}
                </a>
              </li>
              <li>
                <span className="text-slate-400">records@mdpsa-roleplay.org</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-slate-300">
          <p className="font-semibold tracking-wide text-[#CFB05C]">
            {t('disclaimer.banner')}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <LanguageSwitcher dark />
            <p className="text-slate-400">
              © 2026 {t('brand.short')} · {t('disclaimer.sub')}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
