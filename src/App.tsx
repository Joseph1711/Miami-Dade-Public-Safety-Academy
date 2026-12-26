import { useCallback, useEffect, useState } from 'react';
import { Footer } from './components/Footer';
import { TopNav } from './components/TopNav';
import { apiRequest, setAuthToken } from './lib/api';
import { LanguageSwitcher, useI18n } from './lib/i18n';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AuthPage } from './pages/AuthPage';
import { CertificationsPage } from './pages/CertificationsPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { HomePage } from './pages/HomePage';
import { MemberPortalPage } from './pages/MemberPortalPage';
import { TrainingPage } from './pages/TrainingPage';
import { VerifyPage } from './pages/VerifyPage';
import type { Announcement, BrandAsset, Certification, Department, UserProfile } from './shared/types';

function parseLocation() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  return { path, params };
}

export default function App() {
  const { t } = useI18n();
  const [loc, setLoc] = useState(parseLocation);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [brandAssets, setBrandAssets] = useState<BrandAsset[]>([]);
  const [bootError, setBootError] = useState<string | null>(null);

  const loadPublicData = useCallback(async () => {
    try {
      const [dRes, cRes, aRes, bRes] = await Promise.all([
        apiRequest<{ departments: Department[] }>('/api/departments'),
        apiRequest<{ certifications: Certification[] }>('/api/certifications'),
        apiRequest<{ announcements: Announcement[] }>('/api/announcements'),
        apiRequest<{ assets: BrandAsset[] }>('/api/assets'),
      ]);
      setDepartments(dRes.departments);
      setCertifications(cRes.certifications);
      setAnnouncements(aRes.announcements);
      setBrandAssets(bRes.assets);
    } catch (e) {
      setBootError(e instanceof Error ? e.message : 'Unable to connect to MDPSA registry.');
    }
  }, []);

  useEffect(() => {
    loadPublicData();
    const onPop = () => setLoc(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [loadPublicData]);

  const navigate = useCallback((to: string) => {
    window.history.pushState({}, '', to);
    setLoc(parseLocation());
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleAuthenticated = (profile: UserProfile) => {
    setUser(profile);
    if (profile.role_code === 'admin') navigate('/admin');
    else if (profile.role_code === 'supervisor') navigate('/supervisor');
    else if (profile.role_code === 'instructor') navigate('/instructor');
    else navigate('/portal');
  };

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    navigate('/');
  };

  const renderMain = () => {
    const { path, params } = loc;

    if (path === '/') {
      return (
        <HomePage
          departments={departments}
          certifications={certifications}
          announcements={announcements}
          user={user}
          onNavigate={navigate}
        />
      );
    }

    if (path === '/departments') {
      return <DepartmentsPage departments={departments} user={user} onNavigate={navigate} />;
    }

    const deptMatch = path.match(/^\/departments\/([a-z0-9-]+)$/i);
    if (deptMatch) {
      return <DepartmentsPage slug={deptMatch[1]} departments={departments} user={user} onNavigate={navigate} />;
    }

    if (path === '/certifications') {
      return (
        <CertificationsPage
          certifications={certifications}
          departments={departments}
          user={user}
          initialDepartment={params.get('department') || 'ALL'}
          initialQuery={params.get('q') || ''}
          onNavigate={navigate}
        />
      );
    }

    if (path === '/verify') {
      return <VerifyPage initialQuery={params.get('q') || ''} brandAssets={brandAssets} onNavigate={navigate} />;
    }

    const verifyMatch = path.match(/^\/verify\/([^/]+)$/);
    if (verifyMatch) {
      return (
        <VerifyPage
          certNumber={decodeURIComponent(verifyMatch[1])}
          brandAssets={brandAssets}
          onNavigate={navigate}
        />
      );
    }

    if (path === '/training') {
      return <TrainingPage user={user} onNavigate={navigate} />;
    }

    const courseMatch = path.match(/^\/courses\/([^/]+)$/);
    if (courseMatch) {
      return (
        <CourseDetailPage
          courseId={decodeURIComponent(courseMatch[1])}
          user={user}
          brandAssets={brandAssets}
          onNavigate={navigate}
        />
      );
    }

    if (path === '/login') {
      const m = params.get('mode');
      return (
        <AuthPage
          departments={departments}
          initialMode={m === 'register' ? 'register' : m === 'setup' ? 'setup' : 'login'}
          onAuthenticated={handleAuthenticated}
          onNavigate={navigate}
        />
      );
    }

    if (path === '/portal') {
      if (!user) {
        return <AuthPage departments={departments} onAuthenticated={handleAuthenticated} onNavigate={navigate} />;
      }
      return <MemberPortalPage user={user} brandAssets={brandAssets} onSignOut={handleSignOut} onNavigate={navigate} />;
    }

    if (path === '/admin' || path === '/admin/assets' || path === '/instructor' || path === '/supervisor') {
      if (!user || !['instructor', 'supervisor', 'admin'].includes(user.role_code)) {
        return <AuthPage departments={departments} onAuthenticated={handleAuthenticated} onNavigate={navigate} />;
      }
      return (
        <AdminDashboardPage
          user={user}
          departments={departments}
          certifications={certifications}
          brandAssets={brandAssets}
          announcements={announcements}
          initialTab={path === '/admin/assets' ? 'assets' : 'overview'}
          onRefreshGlobal={loadPublicData}
          onSignOut={handleSignOut}
          onNavigate={navigate}
        />
      );
    }

    return (
      <div className="max-w-[720px] mx-auto px-6 py-20 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0B1F3A]">Page Not Found</h1>
        <p className="text-sm text-slate-600">The requested academy page does not exist.</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] rounded-sm"
        >
          Return to Homepage
        </button>
      </div>
    );
  };

  const isConsoleView =
    user && ['/admin', '/admin/assets', '/instructor', '/supervisor'].includes(loc.path);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F7F9]">
      <div className="bg-[#061325] text-slate-200 border-b border-[#B8933A]/40">
        <div className="max-w-[1280px] mx-auto px-6 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="font-semibold tracking-wider text-[#CFB05C]">
              {t('disclaimer.banner')}
            </span>
            <span className="hidden md:inline text-slate-400">·</span>
            <span className="hidden md:inline text-slate-300">
              {t('disclaimer.sub')}
            </span>
          </div>
          <LanguageSwitcher dark />
        </div>
      </div>
      <TopNav currentPath={loc.path} user={user} onNavigate={navigate} />
      {bootError && (
        <div role="alert" className="bg-red-50 border-b border-red-200 px-6 py-2.5 text-center text-xs text-red-800">
          {bootError}
        </div>
      )}
      <div className="flex-1">{renderMain()}</div>
      {!isConsoleView && <Footer onNavigate={navigate} />}
    </div>
  );
}
