import { ChevronDown, ChevronUp, ShieldCheck, Search } from 'lucide-react';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../lib/i18n';
import type { Certification, Department, UserProfile } from '../shared/types';

interface CertificationsPageProps {
  certifications: Certification[];
  departments: Department[];
  user?: UserProfile | null;
  initialDepartment?: string;
  initialQuery?: string;
  onNavigate: (path: string) => void;
}

export function CertificationsPage({
  certifications,
  departments,
  user = null,
  initialDepartment = 'ALL',
  initialQuery = '',
  onNavigate,
}: CertificationsPageProps) {
  const { t } = useI18n();
  const isDeptScoped = Boolean(user && user.role_code !== 'admin' && user.department_id);
  const [selectedDept, setSelectedDept] = useState(
    isDeptScoped && user?.department_code ? user.department_code.toUpperCase() : initialDepartment.toUpperCase()
  );

  useEffect(() => {
    if (isDeptScoped && user?.department_code) {
      const own = user.department_code.toUpperCase();
      if (selectedDept !== 'ALL' && selectedDept !== 'COMMUNITY' && selectedDept !== own) {
        setSelectedDept(own);
      }
    }
  }, [isDeptScoped, user?.department_code, selectedDept]);
  const [query, setQuery] = useState(initialQuery);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const scopedCertifications = useMemo(() => {
    if (!isDeptScoped || !user?.department_id) return certifications;
    return certifications.filter(
      (c) => c.department_id === user.department_id || Boolean(c.is_community_wide) || !c.department_id
    );
  }, [certifications, isDeptScoped, user?.department_id]);

  const filterTabs = useMemo(() => {
    if (isDeptScoped && user?.department_code) {
      return [
        { code: 'ALL', label: t('cert.all_tab') },
        { code: user.department_code.toUpperCase(), label: user.department_code.toUpperCase() },
        { code: 'COMMUNITY', label: t('cert.community') },
      ];
    }
    return [
      { code: 'ALL', label: t('cert.all_tab') },
      ...departments.map((d) => ({ code: d.code, label: d.code })),
      { code: 'COMMUNITY', label: t('cert.community') },
    ];
  }, [departments, isDeptScoped, user?.department_code, t]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedCertifications.filter((c) => {
      if (selectedDept === 'COMMUNITY' && !c.is_community_wide) return false;
      if (selectedDept !== 'ALL' && selectedDept !== 'COMMUNITY' && (c.department_code || '').toUpperCase() !== selectedDept) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.abbreviation.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.department_code || '').toLowerCase().includes(q)
      );
    });
  }, [scopedCertifications, selectedDept, query]);

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-12 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase">
          {t('cert.kicker')}
        </p>
        <h1 className="font-serif text-3xl lg:text-4xl font-semibold text-[#0B1F3A]">
          {t('cert.title')}
        </h1>
        <p className="text-slate-600 max-w-3xl">
          {t('train.subtitle')}
        </p>
        {isDeptScoped && user?.department_code && (
          <div className="inline-flex items-center gap-2 text-xs font-medium text-[#0B1F3A] bg-[#CFB05C]/20 border border-[#B8933A]/40 px-3 py-1.5 rounded-sm mt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#9A7726]" />
            <span>
              {t('cert.dept_locked')}: <strong>{user.department_code}</strong> ({t('cert.community')})
            </span>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-sm p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div role="tablist" aria-label="Filter certifications by department" className="flex flex-wrap items-center gap-1 p-1 bg-[#F6F7F9] rounded-sm">
          {filterTabs.map((tab) => {
            const active = selectedDept === tab.code;
            return (
              <button
                key={tab.code}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedDept(tab.code)}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#0B1F3A] text-white'
                    : 'text-slate-600 hover:text-[#0B1F3A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search certifications"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('cert.search')}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-sm focus:border-[#0B1F3A] focus:outline-none"
          />
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-white border border-slate-200 rounded-sm overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No certifications matched your current filter.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                <th className="py-3 px-4">Abbr.</th>
                <th className="py-3 px-4">Certification Name</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4 text-right">Duration</th>
                <th className="py-3 px-4 text-right">Validity</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filtered.map((cert) => {
                const isExpanded = expandedId === cert.id;
                return (
                  <Fragment key={cert.id}>
                    <tr className="hover:bg-slate-50">
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">
                        {cert.abbreviation}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{cert.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5 max-w-lg">{cert.description}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                        {cert.is_community_wide ? 'Community-Wide' : cert.department_code}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {cert.duration_hours} hrs
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {cert.expiration_days} days
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-700 capitalize">
                        {cert.training_status}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          {cert.course_id && (
                            <button
                              type="button"
                              onClick={() => onNavigate(`/courses/${cert.course_id}`)}
                              className="px-3 py-1.5 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm whitespace-nowrap"
                            >
                              {t('cert.start')}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : cert.id)}
                            aria-expanded={isExpanded}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#0B1F3A] hover:text-[#9A7726]"
                          >
                            <span>{isExpanded ? t('cert.hide') : t('cert.details')}</span>
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-[#F6F7F9]">
                        <td colSpan={7} className="p-6">
                          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-sm">
                            <div className="space-y-2">
                              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">Requirements</h3>
                              <p className="text-slate-700 leading-relaxed">{cert.requirements}</p>
                              <p className="text-xs text-slate-500 pt-1">
                                Examination: {cert.exam_requirements}
                              </p>
                              <p className="text-xs text-slate-500">
                                Issuing Authority: {cert.issuing_authority}
                              </p>
                            </div>
                            <div className="lg:col-span-2 space-y-2">
                              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">Certification Tiers</h3>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {cert.tiers.map((tier) => (
                                  <div key={tier.id} className="bg-white border border-slate-200 p-3 rounded-sm space-y-1">
                                    <p className="font-medium text-[#0B1F3A] text-xs">{tier.name}</p>
                                    <p className="text-xs text-slate-600">{tier.description}</p>
                                    <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                                      Min exam score: {tier.min_exam_score}%
                                    </p>
                                  </div>
                                ))}
                              </div>
                              {cert.course_id && (
                                <div className="pt-2">
                                  <button
                                    type="button"
                                    onClick={() => onNavigate(`/courses/${cert.course_id}`)}
                                    className="px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm"
                                  >
                                    {t('cert.start')}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
