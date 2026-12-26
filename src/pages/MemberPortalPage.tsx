import { Award, BookOpen, Download, LogOut, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { StatusText } from '../components/StatusText';
import { apiRequest } from '../lib/api';
import { LanguageSwitcher, useI18n } from '../lib/i18n';
import { generateCertificatePdf } from '../lib/pdfGenerator';
import type { BrandAsset, CertificateRecord, UserProfile } from '../shared/types';

interface MemberPortalPageProps {
  user: UserProfile;
  brandAssets: BrandAsset[];
  onSignOut: () => void;
  onNavigate: (path: string) => void;
}

interface EnrollmentRow {
  id: string;
  course_id: string;
  course_title: string;
  course_code: string;
  certification_abbreviation: string;
  department_code: string | null;
  status: string;
  progress_percent: number;
  enrolled_at: string;
}

interface MyApplication {
  id: string;
  certification_name: string;
  certification_abbreviation: string;
  tier_name: string | null;
  application_type: string;
  status: string;
  exam_score: number | null;
  created_at: string;
}

export function MemberPortalPage({ user, brandAssets, onSignOut, onNavigate }: MemberPortalPageProps) {
  const { t } = useI18n();
  const [certs, setCerts] = useState<CertificateRecord[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [apps, setApps] = useState<MyApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, eRes, aRes] = await Promise.all([
        apiRequest<{ certificates: CertificateRecord[] }>('/api/my/certificates'),
        apiRequest<{ enrollments: EnrollmentRow[] }>('/api/my/enrollments'),
        apiRequest<{ applications: MyApplication[] }>('/api/my/applications'),
      ]);
      setCerts(cRes.certificates);
      setEnrollments(eRes.enrollments);
      setApps(aRes.applications);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const requestRenewal = async (certificationId: string, certNumber: string) => {
    try {
      await apiRequest('/api/applications', {
        method: 'POST',
        body: {
          certification_id: certificationId,
          application_type: 'renewal',
          notes: `Renewal requested for ${certNumber}`,
        },
      });
      setNotice(`Renewal application submitted for ${certNumber}.`);
      await loadAll();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : 'Renewal request failed.');
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* Sidebar */}
      <aside className="lg:col-span-3 space-y-5">
        <div className="bg-[#0B1F3A] text-white rounded-sm p-6 space-y-4">
          <div className="flex items-center gap-3">
            <BrandMark code={user.department_code || 'MDPSA'} size={44} className="bg-white p-0.5 rounded-sm" />
            <div className="min-w-0">
              <p className="font-semibold text-sm truncate">{user.full_name}</p>
              <p className="text-xs text-[#CFB05C] capitalize">{user.role_code} · {user.department_code || 'MDPSA'}</p>
            </div>
          </div>
          <div className="pt-3 border-t border-white/10 text-xs text-slate-300 space-y-1">
            <p className="truncate">{user.email}</p>
            {user.badge_number && <p className="font-mono">ID: {user.badge_number}</p>}
          </div>
          <div className="pt-3 border-t border-white/10 space-y-1.5 text-sm">
            <button
              type="button"
              onClick={() => onNavigate('/training')}
              className="w-full text-left py-1.5 text-slate-200 hover:text-white flex items-center gap-2"
            >
              <BookOpen className="w-4 h-4" /> {t('portal.browse')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/certifications')}
              className="w-full text-left py-1.5 text-slate-200 hover:text-white flex items-center gap-2"
            >
              <Award className="w-4 h-4" /> {t('nav.certifications')}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full text-left py-1.5 text-slate-300 hover:text-white flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" /> {t('portal.signout')}
            </button>
          </div>
          <div className="pt-3 border-t border-white/10">
            <LanguageSwitcher dark />
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="lg:col-span-9 space-y-8">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase">{t('portal.kicker')}</p>
          <h1 className="font-serif text-3xl font-semibold text-[#0B1F3A]">{t('portal.title')}</h1>
        </div>

        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm px-4 py-3 rounded-sm">
            {notice}
          </div>
        )}

        {/* Active Enrollments */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">{t('portal.enrolled')}</h2>
            <button type="button" onClick={() => onNavigate('/training')} className="text-xs font-medium text-[#0B1F3A] underline underline-offset-2">
              {t('portal.browse')}
            </button>
          </div>
          <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
            {loading ? (
              <p className="p-6 text-sm text-slate-500">Loading courses...</p>
            ) : enrollments.length === 0 ? (
              <div className="p-6 text-sm text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span>You have not enrolled in any training courses yet.</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/training')}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] rounded-sm self-start"
                >
                  {t('portal.browse')}
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-4">Course</th>
                    <th className="py-3 px-4">Certification</th>
                    <th className="py-3 px-4 text-right">Progress</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {enrollments.map((enr) => (
                    <tr key={enr.id}>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {enr.course_title}
                        <span className="block font-mono text-xs text-slate-500">{enr.course_code}</span>
                      </td>
                      <td className="py-3 px-4 text-slate-600">{enr.certification_abbreviation}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{enr.progress_percent}%</td>
                      <td className="py-3 px-4 text-xs capitalize text-slate-700">{enr.status.replace('_', ' ')}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/courses/${enr.course_id}`)}
                          className="text-xs font-medium text-[#0B1F3A] underline underline-offset-2"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Earned Certificates */}
        <section className="space-y-3">
          <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">{t('portal.issued')}</h2>
          <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
            {certs.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                Completed courses and approved certification applications will appear here as downloadable PDF credentials.
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Certification</th>
                    <th className="py-3 px-4">Tier</th>
                    <th className="py-3 px-4">Expires</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {certs.map((cert) => (
                    <tr key={cert.id}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">
                        <button type="button" onClick={() => onNavigate(`/verify/${cert.certificate_number}`)} className="hover:underline">
                          {cert.certificate_number}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {cert.certification_name} ({cert.certification_abbreviation})
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{cert.tier_name}</td>
                      <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600">
                        {cert.expires_at ? new Date(cert.expires_at).toLocaleDateString('en-US') : 'Never'}
                      </td>
                      <td className="py-3 px-4"><StatusText status={cert.effective_status} /></td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => generateCertificatePdf(cert, { origin: window.location.origin, brandAssets })}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#0B1F3A] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" /> PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => requestRenewal(cert.certification_id, cert.certificate_number)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#9A7726] hover:underline"
                        >
                          <RefreshCw className="w-3.5 h-3.5" /> Renew
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* Applications */}
        <section className="space-y-3">
          <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">{t('portal.apps')}</h2>
          <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
            {apps.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No pending or historical certification applications.</p>
            ) : (
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-4">Certification</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Exam Score</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Submitted</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {apps.map((app) => (
                    <tr key={app.id}>
                      <td className="py-3 px-4 font-medium text-slate-900">{app.certification_name} ({app.certification_abbreviation})</td>
                      <td className="py-3 px-4 text-xs capitalize text-slate-600">{app.application_type}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{app.exam_score != null ? `${app.exam_score}%` : '—'}</td>
                      <td className="py-3 px-4 text-xs font-semibold uppercase text-slate-700">{app.status}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">{new Date(app.created_at).toLocaleDateString('en-US')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
