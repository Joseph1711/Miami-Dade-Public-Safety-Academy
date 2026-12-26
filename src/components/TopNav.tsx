import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { LanguageSwitcher, useI18n } from '../lib/i18n';
import type { UserProfile } from '../shared/types';

interface TopNavProps {
  currentPath: string;
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}

const NAV_LINKS = [
  { key: 'nav.departments', path: '/departments' },
  { key: 'nav.certifications', path: '/certifications' },
  { key: 'nav.training', path: '/training' },
  { key: 'nav.verify', path: '/verify' },
  { key: 'nav.announcements', path: '/#announcements' },
];

export function TopNav({ currentPath, user, onNavigate }: TopNavProps) {
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (path: string) => {
    setMobileOpen(false);
    if (path === '/#announcements') {
      onNavigate('/');
      setTimeout(() => {
        document.getElementById('announcements')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    onNavigate(path);
  };

  const primaryActionLabel = user
    ? user.role_code === 'admin'
      ? t('nav.portal.admin')
      : user.role_code === 'supervisor'
        ? t('nav.portal.supervisor')
        : user.role_code === 'instructor'
          ? t('nav.portal.instructor')
          : t('nav.portal.member')
    : t('nav.signin');

  const primaryActionPath = user
    ? user.role_code === 'admin'
      ? '/admin'
      : user.role_code === 'supervisor'
        ? '/supervisor'
        : user.role_code === 'instructor'
          ? '/instructor'
          : '/portal'
    : '/login';

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleLink('/');
          }}
          className="font-serif text-lg font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B1F3A]"
        >
          <span className="hidden sm:inline">{t('brand.full')}</span>
          <span className="sm:hidden">{t('brand.short')}</span>
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7">
          {NAV_LINKS.map((link) => {
            const active =
              link.path !== '/#announcements' &&
              (currentPath === link.path || (link.path !== '/' && currentPath.startsWith(link.path)));
            return (
              <a
                key={link.path}
                href={link.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleLink(link.path);
                }}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 ${
                  active
                    ? 'text-[#0B1F3A] border-b border-[#B8933A]'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {t(link.key)}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLink(primaryActionPath)}
            className="hidden sm:inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B8933A]"
          >
            {primaryActionLabel}
          </button>
          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="lg:hidden p-2 text-slate-700 hover:text-[#0B1F3A] rounded-sm focus-visible:outline-2 focus-visible:outline-[#0B1F3A]"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 bg-white px-6 py-4 space-y-3">
          {NAV_LINKS.map((link) => (
            <a
              key={link.path}
              href={link.path}
              onClick={(e) => {
                e.preventDefault();
                handleLink(link.path);
              }}
              className="block py-1.5 text-sm font-medium text-slate-700 hover:text-[#0B1F3A]"
            >
              {t(link.key)}
            </a>
          ))}
          <div className="pt-2 border-t border-slate-100">
            <LanguageSwitcher />
          </div>
          <button
            type="button"
            onClick={() => handleLink(primaryActionPath)}
            className="w-full mt-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm"
          >
            {primaryActionLabel}
          </button>
        </div>
      )}
    </header>
  );
}
