import {
  Award,
  BarChart3,
  BookOpen,
  ClipboardList,
  Download,
  FileText,
  Image as ImageIcon,
  LogOut,
  Megaphone,
  Plus,
  ScrollText,
  Trash2,
  Users,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AssetManagerPanel } from '../components/AssetManagerPanel';
import { BrandMark } from '../components/BrandMark';
import { StatusText } from '../components/StatusText';
import { apiRequest } from '../lib/api';
import { generateCertificatePdf } from '../lib/pdfGenerator';
import type {
  AdminStats,
  Announcement,
  AuditLogEntry,
  BrandAsset,
  CertificateRecord,
  Certification,
  CertificationApplication,
  CourseSummary,
  Department,
  RoleCode,
  UserProfile,
} from '../shared/types';

type TabKey =
  | 'overview'
  | 'certificates'
  | 'applications'
  | 'certifications'
  | 'courses'
  | 'users'
  | 'assets'
  | 'announcements'
  | 'audit';

interface AdminDashboardPageProps {
  user: UserProfile;
  departments: Department[];
  certifications: Certification[];
  brandAssets: BrandAsset[];
  announcements: Announcement[];
  initialTab?: TabKey;
  onRefreshGlobal: () => Promise<void>;
  onSignOut: () => void;
  onNavigate: (path: string) => void;
}

export function AdminDashboardPage({
  user,
  departments,
  certifications,
  brandAssets,
  announcements,
  initialTab = 'overview',
  onRefreshGlobal,
  onSignOut,
  onNavigate,
}: AdminDashboardPageProps) {
  const [tab, setTab] = useState<TabKey>(initialTab);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [certFilterQ, setCertFilterQ] = useState('');
  const [certFilterStatus, setCertFilterStatus] = useState('ALL');
  const [applications, setApplications] = useState<CertificationApplication[]>([]);
  const [personnel, setPersonnel] = useState<UserProfile[]>([]);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [reviewNote, setReviewNote] = useState('');

  // Forms state
  const [issueUserId, setIssueUserId] = useState('');
  const [issueCertId, setIssueCertId] = useState('');
  const [issueTierId, setIssueTierId] = useState('');
  const [issueReason, setIssueReason] = useState('');

  const [newCertName, setNewCertName] = useState('');
  const [newCertAbbr, setNewCertAbbr] = useState('');
  const [newCertDeptId, setNewCertDeptId] = useState('');
  const [newCertHours, setNewCertHours] = useState(40);
  const [newCertDays, setNewCertDays] = useState(730);
  const [newCertDesc, setNewCertDesc] = useState('');

  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseCertId, setNewCourseCertId] = useState('');
  const [newCourseHours, setNewCourseHours] = useState(24);
  const [newCourseDesc, setNewCourseDesc] = useState('');

  const [annTitle, setAnnTitle] = useState('');
  const [annSummary, setAnnSummary] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annDeptId, setAnnDeptId] = useState('');

  const isAdmin = user.role_code === 'admin';
  const isSupervisorOrAdmin = user.role_code === 'supervisor' || user.role_code === 'admin';

  const loadWorkspace = useCallback(async () => {
    setError(null);
    try {
      const [sRes, cRes, aRes, pRes, coRes] = await Promise.all([
        apiRequest<AdminStats>('/api/admin/stats'),
        apiRequest<{ certificates: CertificateRecord[] }>('/api/certificates'),
        apiRequest<{ applications: CertificationApplication[] }>('/api/applications'),
        apiRequest<{ personnel: UserProfile[] }>('/api/personnel'),
        apiRequest<{ courses: CourseSummary[] }>('/api/courses'),
      ]);
      setStats(sRes);
      setCertificates(cRes.certificates);
      setApplications(aRes.applications);
      setPersonnel(pRes.personnel);
      setCourses(coRes.courses);

      setIssueUserId((prev) => prev || pRes.personnel[0]?.id || '');
      if (isSupervisorOrAdmin) {
        const lRes = await apiRequest<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs');
        setAuditLogs(lRes.logs);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load dashboard data.');
    }
  }, [isSupervisorOrAdmin]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    if (!issueCertId && certifications.length > 0) setIssueCertId(certifications[0].id);
    if (!newCourseCertId && certifications.length > 0) setNewCourseCertId(certifications[0].id);
  }, [certifications, issueCertId, newCourseCertId]);

  const selectedIssueCert = certifications.find((c) => c.id === issueCertId);

  const handleIssueCertificate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ certificate_number: string }>('/api/certificates', {
        method: 'POST',
        body: {
          user_id: issueUserId,
          certification_id: issueCertId,
          tier_id: issueTierId || selectedIssueCert?.tiers[0]?.id,
          reason: issueReason || 'Authorized academy issuance.',
        },
      });
      setNotice(`Issued certificate ${res.certificate_number}.`);
      setIssueReason('');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to issue certificate.');
    }
  };

  const handleCertAction = async (id: string, action: 'renew' | 'suspend' | 'reinstate' | 'revoke') => {
    setError(null);
    setNotice(null);
    try {
      const reasonText = actionReason.trim() || `Updated via supervisor console (${action}).`;
      await apiRequest(`/api/certificates/${encodeURIComponent(id)}/action`, {
        method: 'POST',
        body: { action, reason: reasonText },
      });
      setActionReason('');
      setNotice(`Certificate ${action} action completed.`);
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} certificate.`);
    }
  };

  const handleReviewApp = async (id: string, decision: 'approved' | 'rejected') => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ certificate_number?: string | null }>(
        `/api/applications/${encodeURIComponent(id)}/review`,
        {
          method: 'POST',
          body: {
            decision,
            reviewer_notes:
              reviewNote.trim() ||
              (decision === 'approved'
                ? 'Verified and approved by department supervisor.'
                : 'Rejected by department supervisor.'),
          },
        }
      );
      setReviewNote('');
      setNotice(
        decision === 'approved'
          ? `Application approved${res.certificate_number ? ` — issued ${res.certificate_number}` : ''}.`
          : 'Application rejected.'
      );
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review action failed.');
    }
  };

  const handleCreateCertification = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/certifications', {
        method: 'POST',
        body: {
          name: newCertName,
          abbreviation: newCertAbbr,
          department_id: newCertDeptId || null,
          is_community_wide: !newCertDeptId,
          duration_hours: Number(newCertHours),
          expiration_days: Number(newCertDays),
          description: newCertDesc,
        },
      });
      setNotice(`Created certification ${newCertName} (${newCertAbbr.toUpperCase()}).`);
      setNewCertName('');
      setNewCertAbbr('');
      setNewCertDesc('');
      await onRefreshGlobal();
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create certification.');
    }
  };

  const handleDeleteCertification = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/api/certifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setNotice('Certification deleted.');
      await onRefreshGlobal();
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete certification.');
    }
  };

  const handleCreateCourse = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      const targetCert = certifications.find((c) => c.id === newCourseCertId);
      await apiRequest('/api/courses', {
        method: 'POST',
        body: {
          title: newCourseTitle,
          code: newCourseCode,
          certification_id: newCourseCertId,
          department_id: targetCert?.department_id ?? null,
          duration_hours: Number(newCourseHours),
          description: newCourseDesc,
        },
      });
      setNotice(`Created course ${newCourseCode.toUpperCase()}.`);
      setNewCourseTitle('');
      setNewCourseCode('');
      setNewCourseDesc('');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create course.');
    }
  };

  const handleRoleChange = async (userId: string, role_code: RoleCode) => {
    setError(null);
    try {
      await apiRequest(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: { role_code },
      });
      setNotice('Member role updated.');
      await loadWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/announcements', {
        method: 'POST',
        body: {
          title: annTitle,
          summary: annSummary,
          body: annBody,
          department_id: annDeptId || null,
        },
      });
      setAnnTitle('');
      setAnnSummary('');
      setAnnBody('');
      setNotice('Announcement published.');
      await onRefreshGlobal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish announcement.');
    }
  };

  const filteredCerts = certificates.filter((c) => {
    if (certFilterStatus !== 'ALL' && c.effective_status !== certFilterStatus) return false;
    const q = certFilterQ.trim().toLowerCase();
    if (!q) return true;
    return (
      c.certificate_number.toLowerCase().includes(q) ||
      c.holder_name.toLowerCase().includes(q) ||
      c.certification_abbreviation.toLowerCase().includes(q)
    );
  });

  const navItems: Array<{ key: TabKey; label: string; icon: typeof BarChart3; show: boolean }> = [
    { key: 'overview', label: 'Overview', icon: BarChart3, show: true },
    { key: 'certificates', label: 'Certificates', icon: FileText, show: true },
    { key: 'applications', label: 'Applications', icon: ClipboardList, show: true },
    { key: 'certifications', label: 'Catalog Admin', icon: Award, show: isAdmin },
    { key: 'courses', label: 'Courses & Exams', icon: BookOpen, show: true },
    { key: 'users', label: 'Personnel & Roles', icon: Users, show: true },
    { key: 'assets', label: 'Brand Assets', icon: ImageIcon, show: isAdmin },
    { key: 'announcements', label: 'Announcements', icon: Megaphone, show: true },
    { key: 'audit', label: 'Audit Logs', icon: ScrollText, show: isSupervisorOrAdmin },
  ];

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col lg:flex-row bg-[#F6F7F9]">
      {/* Dark Navy Institutional Sidebar */}
      <aside className="lg:w-64 bg-[#0B1F3A] text-slate-200 shrink-0 border-r border-slate-800 flex flex-col justify-between">
        <div className="p-5 space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-white/10">
            <BrandMark code={user.department_code || 'MDPSA'} size={40} className="bg-white p-0.5 rounded-sm" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user.full_name}</p>
              <p className="text-[11px] font-medium text-[#CFB05C] uppercase tracking-wider">
                {user.role_code} Console
              </p>
            </div>
          </div>

          <nav aria-label="Console navigation" className="space-y-1">
            {navItems
              .filter((i) => i.show)
              .map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-sm transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white/12 text-white font-medium'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>

        <div className="p-5 border-t border-white/10">
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-300 hover:text-white hover:bg-white/5 rounded-sm"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="flex-1 p-6 lg:p-10 space-y-6 overflow-x-hidden">
        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-sm px-4 py-3 rounded-sm">
            {error}
          </div>
        )}
        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm px-4 py-3 rounded-sm">
            {notice}
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && stats && (
          <div className="space-y-8">
            <div>
              <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase">Academy Administration</p>
              <h1 className="font-serif text-3xl font-semibold text-[#0B1F3A]">Operational Dashboard</h1>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              {[
                { label: 'Registered Members', value: stats.total_members },
                { label: 'Active Certificates', value: stats.active_certificates },
                { label: 'Expiring Soon', value: stats.expiring_soon },
                { label: 'Expired Records', value: stats.expired_certificates },
                { label: 'Courses in Progress', value: stats.courses_in_progress },
                { label: 'Pending Reviews', value: stats.pending_applications },
              ].map((kpi) => (
                <div key={kpi.label} className="bg-white border border-slate-200 rounded-sm p-4">
                  <p className="text-xs text-slate-500">{kpi.label}</p>
                  <p className="font-mono text-2xl font-semibold tabular-nums text-[#0B1F3A] mt-1">{kpi.value}</p>
                </div>
              ))}
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-slate-200 rounded-sm p-5">
                <h2 className="text-sm font-semibold text-[#0B1F3A] mb-4">Certifications by Department</h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.certifications_by_department}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="department" tick={{ fontSize: 12 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Total" fill="#0B1F3A" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="active" name="Active" fill="#B8933A" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-sm p-5">
                <h2 className="text-sm font-semibold text-[#0B1F3A] mb-4">Monthly Certificates Issued</h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={stats.monthly_issued}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="count" name="Issued" stroke="#0B1F3A" strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-sm p-5">
                <h2 className="text-sm font-semibold text-[#0B1F3A] mb-4">Course Completion Rates</h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.course_completion_rates}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="course" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="completed" name="Completed" fill="#15803D" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="active" name="Active" fill="#64748B" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-sm p-5">
                <h2 className="text-sm font-semibold text-[#0B1F3A] mb-4">Certification Expiration Trends</h2>
                <div className="h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.expiration_trends}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="bucket" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Certificates" fill="#1D3F70" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#0B1F3A]">Recent Certificates Issued</h2>
                <button type="button" onClick={() => setTab('certificates')} className="text-xs font-medium text-[#0B1F3A] underline">
                  Manage all
                </button>
              </div>
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-2.5 px-4">ID</th>
                    <th className="py-2.5 px-4">Holder</th>
                    <th className="py-2.5 px-4">Certification</th>
                    <th className="py-2.5 px-4">Dept</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {stats.recent_certificates.map((ct) => (
                    <tr key={ct.id}>
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">
                        <button type="button" onClick={() => onNavigate(`/verify/${ct.certificate_number}`)} className="hover:underline">
                          {ct.certificate_number}
                        </button>
                      </td>
                      <td className="py-2.5 px-4">{ct.holder_name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{ct.certification_abbreviation} · {ct.tier_name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{ct.department_code || 'COMM'}</td>
                      <td className="py-2.5 px-4"><StatusText status={ct.effective_status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* CERTIFICATES */}
        {tab === 'certificates' && (
          <div className="space-y-6">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Certificate Issuance &amp; Lifecycle</h2>

            <form onSubmit={handleIssueCertificate} className="bg-white border border-slate-200 rounded-sm p-6 space-y-4">
              <h3 className="text-sm font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Issue New Certificate
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Recipient</label>
                  <select value={issueUserId} onChange={(e) => setIssueUserId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white">
                    {personnel.map((p) => (
                      <option key={p.id} value={p.id}>{p.full_name} ({p.department_code || 'MDPSA'})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Certification</label>
                  <select value={issueCertId} onChange={(e) => { setIssueCertId(e.target.value); setIssueTierId(''); }} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white">
                    {certifications.map((c) => (
                      <option key={c.id} value={c.id}>{c.abbreviation} — {c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Tier</label>
                  <select value={issueTierId} onChange={(e) => setIssueTierId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white">
                    {(selectedIssueCert?.tiers ?? []).map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Note / Basis</label>
                  <input type="text" value={issueReason} onChange={(e) => setIssueReason(e.target.value)} placeholder="Passed course exam" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm" />
                </div>
              </div>
              <button type="submit" className="px-5 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm">
                Issue Verifiable Certificate
              </button>
            </form>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="search"
                value={certFilterQ}
                onChange={(e) => setCertFilterQ(e.target.value)}
                placeholder="Search ID, holder, or abbreviation..."
                className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-sm"
              />
              <select
                value={certFilterStatus}
                onChange={(e) => setCertFilterStatus(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="VALID">VALID</option>
                <option value="EXPIRED">EXPIRED</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="REVOKED">REVOKED</option>
              </select>
              {isSupervisorOrAdmin && (
                <input
                  type="text"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Reason for suspend / revoke / reinstate..."
                  className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-sm"
                />
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">Holder</th>
                    <th className="py-3 px-4">Cert</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredCerts.map((ct) => (
                    <tr key={ct.id}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">
                        <button type="button" onClick={() => onNavigate(`/verify/${ct.certificate_number}`)} className="hover:underline">
                          {ct.certificate_number}
                        </button>
                      </td>
                      <td className="py-3 px-4">{ct.holder_name}</td>
                      <td className="py-3 px-4 text-slate-600">{ct.certification_abbreviation} · {ct.department_code || 'COMM'}</td>
                      <td className="py-3 px-4"><StatusText status={ct.effective_status} /></td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2 text-xs">
                        <button
                          type="button"
                          onClick={() => generateCertificatePdf(ct, { origin: window.location.origin, brandAssets })}
                          className="inline-flex items-center gap-1 font-medium text-[#0B1F3A] hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" /> PDF
                        </button>
                        {isSupervisorOrAdmin && (
                          <>
                            <button type="button" onClick={() => handleCertAction(ct.id, 'renew')} className="font-medium text-emerald-800 hover:underline">Renew</button>
                            {ct.effective_status === 'SUSPENDED' ? (
                              <button type="button" onClick={() => handleCertAction(ct.id, 'reinstate')} className="font-medium text-[#0B1F3A] hover:underline">Reinstate</button>
                            ) : (
                              <button type="button" onClick={() => handleCertAction(ct.id, 'suspend')} className="font-medium text-amber-800 hover:underline">Suspend</button>
                            )}
                            <button type="button" onClick={() => handleCertAction(ct.id, 'revoke')} className="font-medium text-red-800 hover:underline">Revoke</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* APPLICATIONS */}
        {tab === 'applications' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Certification Applications Queue</h2>
                <p className="text-xs text-slate-600 mt-1">
                  {isSupervisorOrAdmin
                    ? 'Supervisors approve or reject pending requests for their department. Approving immediately issues the verifiable certificate.'
                    : 'Only a department supervisor or academy administrator can approve or reject certification applications.'}
                </p>
              </div>
              {isSupervisorOrAdmin && (
                <input
                  type="text"
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Optional supervisor review note..."
                  className="w-full sm:w-80 px-3 py-2 text-sm bg-white border border-slate-300 rounded-sm"
                />
              )}
            </div>
            <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
              {applications.length === 0 ? (
                <p className="p-6 text-sm text-slate-500">No applications in queue.</p>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                      <th className="py-3 px-4">Applicant</th>
                      <th className="py-3 px-4">Dept</th>
                      <th className="py-3 px-4">Certification</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4 text-right">Exam</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {applications.map((app) => (
                      <tr key={app.id}>
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">{app.applicant_name}</p>
                          <p className="text-xs text-slate-500">{app.applicant_email}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700">{app.department_code || 'COMM'}</td>
                        <td className="py-3 px-4">{app.certification_name} ({app.certification_abbreviation})</td>
                        <td className="py-3 px-4 text-xs capitalize text-slate-600">{app.application_type}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{app.exam_score != null ? `${app.exam_score}%` : '—'}</td>
                        <td className="py-3 px-4 text-xs font-semibold uppercase">{app.status}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-2 text-xs">
                          {app.status === 'pending' && isSupervisorOrAdmin ? (
                            <>
                              <button type="button" onClick={() => handleReviewApp(app.id, 'approved')} className="px-3 py-1 bg-emerald-800 hover:bg-emerald-900 text-white rounded-sm">Approve</button>
                              <button type="button" onClick={() => handleReviewApp(app.id, 'rejected')} className="px-3 py-1 bg-red-800 hover:bg-red-900 text-white rounded-sm">Reject</button>
                            </>
                          ) : app.status === 'pending' ? (
                            <span className="text-slate-500">Awaiting Supervisor</span>
                          ) : (
                            <span className="text-slate-400">Reviewed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* CERTIFICATIONS CATALOG ADMIN */}
        {tab === 'certifications' && isAdmin && (
          <div className="space-y-6">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Manage Certification Catalog</h2>
            <form onSubmit={handleCreateCertification} className="bg-white border border-slate-200 rounded-sm p-6 space-y-4">
              <p className="text-xs text-slate-500">
                All aviation, aircraft, and ARFF certifications are strictly disabled on the server.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input required placeholder="Certification Name" value={newCertName} onChange={(e) => setNewCertName(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-sm" />
                <input required placeholder="Abbreviation (e.g. K9)" value={newCertAbbr} onChange={(e) => setNewCertAbbr(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-sm font-mono uppercase" />
                <select value={newCertDeptId} onChange={(e) => setNewCertDeptId(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white">
                  <option value="">Community-Wide</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.short_name}</option>)}
                </select>
                <input type="number" min={1} value={newCertHours} onChange={(e) => setNewCertHours(Number(e.target.value))} placeholder="Hours" className="px-3 py-2 text-sm border border-slate-300 rounded-sm" />
                <input type="number" min={1} value={newCertDays} onChange={(e) => setNewCertDays(Number(e.target.value))} placeholder="Expiration Days" className="px-3 py-2 text-sm border border-slate-300 rounded-sm" />
              </div>
              <textarea required rows={2} placeholder="Description" value={newCertDesc} onChange={(e) => setNewCertDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm" />
              <button type="submit" className="px-5 py-2 text-sm font-medium text-white bg-[#0B1F3A] rounded-sm">Create Certification</button>
            </form>

            <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-4">Abbr.</th>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4 text-right">Validity</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {certifications.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">{c.abbreviation}</td>
                      <td className="py-2.5 px-4">{c.name}</td>
                      <td className="py-2.5 px-4 text-slate-600">{c.is_community_wide ? 'Community-Wide' : c.department_code}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs">{c.expiration_days}d</td>
                      <td className="py-2.5 px-4 text-right">
                        <button type="button" onClick={() => handleDeleteCertification(c.id)} className="inline-flex items-center gap-1 text-xs text-red-700 hover:underline">
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* COURSES */}
        {tab === 'courses' && (
          <div className="space-y-6">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Training Courses &amp; Exams</h2>
            <form onSubmit={handleCreateCourse} className="bg-white border border-slate-200 rounded-sm p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <input required placeholder="Course Title" value={newCourseTitle} onChange={(e) => setNewCourseTitle(e.target.value)} className="md:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-sm" />
                <input required placeholder="Code (e.g. MDSO-CID-101)" value={newCourseCode} onChange={(e) => setNewCourseCode(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-sm font-mono uppercase" />
                <input type="number" min={1} value={newCourseHours} onChange={(e) => setNewCourseHours(Number(e.target.value))} placeholder="Hours" className="px-3 py-2 text-sm border border-slate-300 rounded-sm" />
              </div>
              <select value={newCourseCertId} onChange={(e) => setNewCourseCertId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white">
                {certifications.map((c) => <option key={c.id} value={c.id}>{c.abbreviation} — {c.name}</option>)}
              </select>
              <textarea required rows={2} placeholder="Course description" value={newCourseDesc} onChange={(e) => setNewCourseDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm" />
              <button type="submit" className="px-5 py-2 text-sm font-medium text-white bg-[#0B1F3A] rounded-sm">Create Course &amp; Exam Shell</button>
            </form>

            <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Title</th>
                    <th className="py-3 px-4">Cert</th>
                    <th className="py-3 px-4 text-right">Modules</th>
                    <th className="py-3 px-4 text-right">Open</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {courses.map((co) => (
                    <tr key={co.id}>
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">{co.code}</td>
                      <td className="py-3 px-4">{co.title}</td>
                      <td className="py-3 px-4 text-slate-600">{co.certification_abbreviation}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{co.module_count}</td>
                      <td className="py-3 px-4 text-right">
                        <button type="button" onClick={() => onNavigate(`/courses/${co.id}`)} className="text-xs font-medium text-[#0B1F3A] underline">
                          Edit Exam / View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PERSONNEL & ROLES */}
        {tab === 'users' && (
          <div className="space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Academy Personnel &amp; Roles</h2>
            <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Dept</th>
                    <th className="py-3 px-4">Badge</th>
                    <th className="py-3 px-4">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {personnel.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-medium text-slate-900">{p.full_name}</td>
                      <td className="py-3 px-4 text-slate-600 text-xs">{p.email}</td>
                      <td className="py-3 px-4 text-slate-600">{p.department_code || '—'}</td>
                      <td className="py-3 px-4 font-mono text-xs">{p.badge_number || '—'}</td>
                      <td className="py-3 px-4">
                        {isAdmin ? (
                          <select
                            aria-label={`Role for ${p.full_name}`}
                            value={p.role_code}
                            onChange={(e) => handleRoleChange(p.id, e.target.value as RoleCode)}
                            className="px-2 py-1 text-xs border border-slate-300 rounded-sm bg-white"
                          >
                            <option value="student">Student / Member</option>
                            <option value="instructor">Instructor</option>
                            <option value="supervisor">Department Supervisor</option>
                            <option value="admin">Academy Administrator</option>
                          </select>
                        ) : (
                          <span className="text-xs capitalize text-slate-700">{p.role_code}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* BRAND ASSETS */}
        {tab === 'assets' && isAdmin && (
          <AssetManagerPanel
            assets={brandAssets}
            departments={departments}
            onChanged={onRefreshGlobal}
          />
        )}

        {/* ANNOUNCEMENTS */}
        {tab === 'announcements' && (
          <div className="space-y-6">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Academy Announcements</h2>
            <form onSubmit={handleCreateAnnouncement} className="bg-white border border-slate-200 rounded-sm p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input required placeholder="Headline" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-sm" />
                <select value={annDeptId} onChange={(e) => setAnnDeptId(e.target.value)} className="px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white">
                  <option value="">Academy-Wide</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.code} — {d.short_name}</option>)}
                </select>
              </div>
              <input required placeholder="Short summary" value={annSummary} onChange={(e) => setAnnSummary(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm" />
              <textarea required rows={3} placeholder="Announcement text" value={annBody} onChange={(e) => setAnnBody(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm" />
              <button type="submit" className="px-5 py-2 text-sm font-medium text-white bg-[#0B1F3A] rounded-sm">Publish Bulletin</button>
            </form>
            <div className="bg-white border border-slate-200 rounded-sm divide-y divide-slate-200">
              {announcements.map((a) => (
                <div key={a.id} className="p-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">{a.department_code || 'Academy-Wide'} · {new Date(a.published_at).toLocaleDateString('en-US')}</p>
                    <h3 className="font-serif text-lg font-semibold text-[#0B1F3A]">{a.title}</h3>
                    <p className="text-sm text-slate-600 mt-1">{a.summary}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AUDIT LOGS */}
        {tab === 'audit' && isSupervisorOrAdmin && (
          <div className="space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Permanent Audit Logs</h2>
            <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F6F7F9] border-b border-slate-200 font-semibold text-slate-600 uppercase">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Entity</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap text-slate-500">{l.created_at}</td>
                      <td className="py-2.5 px-4 text-slate-800">{l.actor_email}</td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#0B1F3A]">{l.action}</td>
                      <td className="py-2.5 px-4 text-slate-600">{l.entity_type}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500 max-w-xs truncate">{l.details_json || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
