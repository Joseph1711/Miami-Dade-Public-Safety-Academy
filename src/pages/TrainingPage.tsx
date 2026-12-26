import { ArrowRight, BookOpen, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useI18n } from '../lib/i18n';
import type { CourseSummary, UserProfile } from '../shared/types';

interface TrainingPageProps {
  user: UserProfile | null;
  onNavigate: (path: string) => void;
}

export function TrainingPage({ user, onNavigate }: TrainingPageProps) {
  const { t } = useI18n();
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isDeptScoped = Boolean(user && user.role_code !== 'admin' && user.department_id);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<{ courses: CourseSummary[] }>('/api/courses')
      .then((res) => {
        if (active) setCourses(res.courses);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Unable to load training courses.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="text-xs font-semibold tracking-wider text-[#9A7726] uppercase">
            {t('train.kicker')}
          </p>
          <h1 className="font-serif text-3xl lg:text-4xl font-semibold text-[#0B1F3A]">
            {t('train.title')}
          </h1>
          <p className="text-slate-600 max-w-2xl">
            {t('train.subtitle')}
          </p>
          {isDeptScoped && user?.department_code && (
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#0B1F3A] bg-[#CFB05C]/20 border border-[#B8933A]/40 px-3 py-1.5 rounded-sm mt-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#9A7726]" />
              <span>
                {t('train.dept_only_banner')} <strong>{user.department_code}</strong> {t('train.dept_plus_comm')}
              </span>
            </div>
          )}
        </div>
        {!user && (
          <button
            type="button"
            onClick={() => onNavigate('/login?mode=register')}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm whitespace-nowrap shrink-0 self-start"
          >
            {t('train.register_cta')}
          </button>
        )}
      </div>

      {loading && <p className="text-sm text-slate-500">Loading training catalog...</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}

      {!loading && courses.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-sm p-8 text-sm text-slate-600">
          {t('train.empty')}
        </div>
      )}

      {!loading && courses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {courses.map((course) => (
            <div key={course.id} className="bg-white border border-slate-200 rounded-sm p-6 flex flex-col justify-between gap-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#0B1F3A]">
                    {course.code} · {course.department_code || 'Community-Wide'}
                  </span>
                  <span className="tabular-nums">{course.duration_hours} hrs</span>
                </div>
                <h2 className="font-serif text-xl font-semibold text-[#0B1F3A]">
                  {course.title}
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {course.description}
                </p>
                <p className="text-xs text-slate-500 pt-1">
                  Leads to: <strong className="text-slate-800">{course.certification_name} ({course.certification_abbreviation})</strong>
                  {course.instructor_name ? ` · Instructor: ${course.instructor_name}` : ''}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {course.module_count} modules · {course.lesson_count} lessons
                    {course.has_exam ? ' · Exam' : ''}
                  </span>
                </div>

                {course.enrollment_status === 'completed' ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/courses/${course.id}`)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline underline-offset-2"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> {t('train.completed')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/courses/${course.id}`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm whitespace-nowrap shrink-0"
                  >
                    <span>{course.enrollment_status ? `${t('train.continue')} (${course.progress_percent}%)` : t('train.view_course')}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
