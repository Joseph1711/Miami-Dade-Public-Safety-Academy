import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandMark } from '../components/BrandMark';
import { apiRequest } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { Announcement, Certification, CourseSummary, Department, UserProfile } from '../shared/types';

interface DepartmentsPageProps {
  slug?: string;
  departments: Department[];
  user?: UserProfile | null;
  onNavigate: (path: string) => void;
}

interface DeptDetailResponse {
  department: Department;
  certifications: Certification[];
  courses: CourseSummary[];
  announcements: Announcement[];
}

export function DepartmentsPage({ slug, departments, user = null, onNavigate }: DepartmentsPageProps) {
  const { t } = useI18n();
  const [detail, setDetail] = useState<DeptDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) {
      setDetail(null);
      return;
    }
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<DeptDetailResponse>(`/api/departments/${encodeURIComponent(slug)}`)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load department profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  if (!slug) {
    return (
      <div className="max-w-[1280px] mx-auto px-6 py-12 space-y-8">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase mb-1">
            Partner Agencies
          </p>
          <h1 className="font-serif text-3xl lg:text-4xl font-semibold text-[#0B1F3A]">
            Departments &amp; Training Divisions
          </h1>
          <p className="text-slate-600 mt-2 max-w-2xl">
            Each partner department maintains its own institutional colors, authorized academy seal, signatory records, and dedicated certification curriculum.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {departments.map((dept) => (
            <button
              key={dept.id}
              type="button"
              onClick={() => onNavigate(`/departments/${dept.slug}`)}
              className="text-left bg-white border border-slate-200 hover:border-[#0B1F3A] rounded-sm p-6 transition-colors flex flex-col justify-between gap-6"
            >
              <div className="flex items-start gap-4">
                <BrandMark code={dept.code} logoUrl={dept.logo_url} size={64} className="border border-slate-100" />
                <div>
                  <p className="font-mono text-xs font-semibold text-slate-500">
                    {dept.code} · Est. {dept.established_year}
                  </p>
                  <h2 className="font-serif text-xl font-semibold text-[#0B1F3A] mt-0.5">
                    {dept.name}
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">{dept.headquarters}</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{dept.description}</p>
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-600 tabular-nums">
                  {dept.cert_count ?? 0} Certifications · {dept.active_certificate_count ?? 0} Active Records
                </span>
                <span className="font-medium text-[#0B1F3A] inline-flex items-center gap-1">
                  Open profile <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-6 py-16 text-sm text-slate-500">
        Loading department records...
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="max-w-[1280px] mx-auto px-6 py-16 space-y-4">
        <p className="text-sm text-red-700">{error || 'Department not found.'}</p>
        <button
          type="button"
          onClick={() => onNavigate('/departments')}
          className="text-sm font-medium text-[#0B1F3A] underline underline-offset-2"
        >
          Back to Departments
        </button>
      </div>
    );
  }

  const { department, certifications, courses, announcements } = detail;
  const canEnrollInDept = !user || user.role_code === 'admin' || !user.department_id || user.department_id === department.id;

  return (
    <div className="pb-16">
      <section
        className="text-white border-b border-slate-200"
        style={{ backgroundColor: department.primary_color }}
      >
        <div className="max-w-[1280px] mx-auto px-6 py-12 space-y-6">
          <button
            type="button"
            onClick={() => onNavigate('/departments')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white/80 hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All Departments
          </button>

          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <BrandMark code={department.code} logoUrl={department.logo_url} size={84} className="bg-white p-1.5 rounded-sm" />
            <div className="space-y-2">
              <p className="font-mono text-xs font-semibold tracking-wider text-white/80 uppercase">
                {department.code} · Established {department.established_year} · {department.headquarters}
              </p>
              <h1 className="font-serif text-3xl lg:text-4xl font-semibold text-white">
                {department.name}
              </h1>
              <p className="text-sm text-white/90 max-w-2xl leading-relaxed">
                {department.description}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-white/15 flex flex-wrap gap-x-8 gap-y-2 text-xs text-white/85">
            <span>Authorized Signatory: <strong className="text-white">{department.signatory_name}</strong></span>
            <span>Role: {department.signatory_title}</span>
            <span>Credentials: <strong className="text-white">{t('disclaimer.banner')}</strong></span>
          </div>
        </div>
      </section>

      <div className="max-w-[1280px] mx-auto px-6 py-12 space-y-12">
        <section className="space-y-5">
          <div className="flex items-end justify-between">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Department Certifications ({certifications.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate(`/certifications?department=${department.code}`)}
              className="text-sm font-medium text-[#0B1F3A] hover:underline underline-offset-2"
            >
              Filter in catalog
            </button>
          </div>
          <div className="overflow-x-auto bg-white border border-slate-200 rounded-sm">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Abbr.</th>
                  <th className="py-3 px-4">Program Title</th>
                  <th className="py-3 px-4">Tiers</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4 text-right">Expires</th>
                  <th className="py-3 px-4">Status</th>
                  {canEnrollInDept && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {certifications.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4 font-mono text-xs font-semibold text-[#0B1F3A]">
                      {cert.abbreviation}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-slate-900">{cert.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5 max-w-xl">{cert.description}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">
                      {cert.tiers.map((t) => t.name.split('–')[0].trim()).join(' · ')}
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
                    {canEnrollInDept && (
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {cert.course_id && (
                          <button
                            type="button"
                            onClick={() => onNavigate(`/courses/${cert.course_id}`)}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm"
                          >
                            {t('cert.start')}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {canEnrollInDept && (
          <section className="space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Published Training Courses
            </h2>
            {courses.length === 0 ? (
              <p className="text-sm text-slate-600 bg-white border border-slate-200 rounded-sm p-6">
                Department-specific coursework is managed in the Training Catalog. Enroll in community-wide prerequisites at any time.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {courses.map((course) => (
                  <div key={course.id} className="bg-white border border-slate-200 rounded-sm p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <p className="font-mono text-xs font-semibold text-slate-500">
                        {course.code} · {course.certification_abbreviation} · {course.duration_hours} hrs
                      </p>
                      <h3 className="font-serif text-lg font-semibold text-[#0B1F3A]">{course.title}</h3>
                      <p className="text-sm text-slate-600 leading-relaxed">{course.description}</p>
                    </div>
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                      <span>{course.module_count} modules · {course.lesson_count} lessons</span>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/courses/${course.id}`)}
                        className="inline-flex items-center gap-1.5 font-medium text-[#0B1F3A] hover:underline underline-offset-2"
                      >
                        <BookOpen className="w-3.5 h-3.5" /> {t('train.view_course')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {announcements.length > 0 && (
          <section className="space-y-4">
            <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">
              Department Bulletins
            </h2>
            <div className="bg-white border border-slate-200 rounded-sm divide-y divide-slate-200">
              {announcements.map((a) => (
                <div key={a.id} className="p-5 space-y-1">
                  <p className="text-xs text-slate-500 tabular-nums">
                    {new Date(a.published_at).toLocaleDateString('en-US')} · {a.author_name}
                  </p>
                  <h3 className="font-serif text-lg font-semibold text-[#0B1F3A]">{a.title}</h3>
                  <p className="text-sm text-slate-600">{a.body}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
