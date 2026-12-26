import { ArrowLeft, CheckCircle2, ClipboardCheck, Download, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { generateCertificatePdf } from '../lib/pdfGenerator';
import type { BrandAsset, CertificateRecord, CourseDetail, UserProfile } from '../shared/types';

interface CourseDetailPageProps {
  courseId: string;
  user: UserProfile | null;
  brandAssets?: BrandAsset[];
  onNavigate: (path: string) => void;
}

export function CourseDetailPage({ courseId, user, brandAssets = [], onNavigate }: CourseDetailPageProps) {
  const { t } = useI18n();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [examResult, setExamResult] = useState<{
    score_percent: number;
    passed: boolean;
    correct_count: number;
    total_questions: number;
    attempt_number: number;
    application_id?: string | null;
    pending_approval?: boolean;
    certificate_number?: string | null;
    certificate?: CertificateRecord | null;
  } | null>(null);
  const [submittingExam, setSubmittingExam] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Instructor quick question form
  const [qType, setQType] = useState<'multiple_choice' | 'true_false'>('multiple_choice');
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState('Option A\nOption B\nOption C\nOption D');
  const [qCorrect, setQCorrect] = useState('');
  const [qPoints, setQPoints] = useState(25);

  const isStaff = user && ['instructor', 'supervisor', 'admin'].includes(user.role_code);

  const loadCourse = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ course: CourseDetail }>(`/api/courses/${encodeURIComponent(courseId)}`);
      setCourse(res.course);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load course.');
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    loadCourse();
  }, [loadCourse, user?.id]);

  const handleEnroll = async () => {
    if (!user) {
      onNavigate('/login');
      return;
    }
    setError(null);
    try {
      await apiRequest(`/api/courses/${encodeURIComponent(courseId)}/enroll`, { method: 'POST' });
      setMessage('Enrolled in course. Complete each lesson below, then submit the examination.');
      await loadCourse();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Enrollment failed.');
    }
  };

  const handleCompleteLesson = async (lessonId: string) => {
    if (!user) {
      onNavigate('/login');
      return;
    }
    setError(null);
    try {
      await apiRequest(`/api/lessons/${encodeURIComponent(lessonId)}/complete`, { method: 'POST' });
      await loadCourse();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to mark lesson complete.');
    }
  };

  const handleExamSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!course?.examination) return;
    setError(null);
    setMessage(null);
    setSubmittingExam(true);
    try {
      const res = await apiRequest<NonNullable<typeof examResult>>(
        `/api/examinations/${encodeURIComponent(course.examination.id)}/submit`,
        {
          method: 'POST',
          body: { answers },
        }
      );
      setExamResult(res);
      await loadCourse();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit examination.');
    } finally {
      setSubmittingExam(false);
    }
  };

  const handleAddQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!course?.examination) return;
    setError(null);
    try {
      const options =
        qType === 'true_false'
          ? ['True', 'False']
          : qOptions.split('\n').map((o) => o.trim()).filter(Boolean);
      await apiRequest(`/api/examinations/${encodeURIComponent(course.examination.id)}/questions`, {
        method: 'POST',
        body: {
          question_type: qType,
          prompt: qPrompt,
          options,
          correct_answer: qCorrect,
          points: Number(qPoints) || 25,
        },
      });
      setQPrompt('');
      setQCorrect('');
      setMessage('Examination question added.');
      await loadCourse();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add question.');
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    try {
      await apiRequest(`/api/questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadCourse();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete question.');
    }
  };

  const handleDownloadCertificate = async () => {
    if (!examResult?.certificate) return;
    setDownloadingPdf(true);
    try {
      await generateCertificatePdf(examResult.certificate, {
        origin: window.location.origin,
        brandAssets,
      });
    } finally {
      setDownloadingPdf(false);
    }
  };

  if (loading) {
    return <div className="max-w-[1000px] mx-auto px-6 py-12 text-sm text-slate-500">Loading course...</div>;
  }

  if (!course) {
    return (
      <div className="max-w-[1000px] mx-auto px-6 py-12 space-y-4">
        <p className="text-sm text-red-700">{error || 'Course not found.'}</p>
        <button type="button" onClick={() => onNavigate('/training')} className="text-sm text-[#0B1F3A] underline">
          {t('course.back')}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1040px] mx-auto px-6 py-10 space-y-8">
      <button
        type="button"
        onClick={() => onNavigate('/training')}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1F3A]"
      >
        <ArrowLeft className="w-4 h-4" /> {t('course.back')}
      </button>

      {/* Course Header */}
      <div className="bg-white border border-slate-200 rounded-sm p-7 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <p className="font-mono text-xs font-semibold text-[#9A7726]">
              {course.code} · {course.department_code || 'Community-Wide'} · {course.duration_hours} hrs
            </p>
            <h1 className="font-serif text-3xl font-semibold text-[#0B1F3A]">{course.title}</h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">{course.description}</p>
            <p className="text-xs text-slate-500 pt-1">
              Target certification: <strong className="text-slate-800">{course.certification_name} ({course.certification_abbreviation})</strong>
              {course.instructor_name ? ` · Instructor: ${course.instructor_name}` : ''}
            </p>
          </div>

          <div className="shrink-0">
            {course.enrollment ? (
              <div className="text-right space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Progress</p>
                <p className="font-mono text-2xl font-semibold text-[#0B1F3A] tabular-nums">
                  {course.enrollment.progress_percent}%
                </p>
                <p className="text-xs text-slate-600 capitalize">{course.enrollment.status.replace('_', ' ')}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleEnroll}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm whitespace-nowrap"
              >
                {user ? t('course.enroll') : t('course.signin_enroll')}
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-800 text-sm px-4 py-3 rounded-sm">
          {error}
        </div>
      )}
      {message && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm px-4 py-3 rounded-sm">
          {message}
        </div>
      )}

      {/* Modules & Lessons */}
      <section className="space-y-4">
        <h2 className="font-serif text-2xl font-semibold text-[#0B1F3A]">Course Modules &amp; Lessons</h2>
        {course.modules.length === 0 ? (
          <p className="bg-white border border-slate-200 rounded-sm p-6 text-sm text-slate-500">
            No modules published for this course yet.
          </p>
        ) : (
          course.modules.map((mod) => (
            <div key={mod.id} className="bg-white border border-slate-200 rounded-sm overflow-hidden">
              <div className="px-6 py-4 bg-[#F6F7F9] border-b border-slate-200">
                <h3 className="font-serif text-lg font-semibold text-[#0B1F3A]">{mod.title}</h3>
                {mod.description && <p className="text-xs text-slate-600 mt-0.5">{mod.description}</p>}
              </div>
              <div className="divide-y divide-slate-200">
                {mod.lessons.map((lesson) => (
                  <div key={lesson.id} className="p-6 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h4 className="font-semibold text-slate-900 text-sm">
                        {lesson.title} <span className="font-normal text-slate-500">· {lesson.duration_minutes} min</span>
                      </h4>
                      {course.enrollment && (
                        lesson.completed ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {t('course.completed')}
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleCompleteLesson(lesson.id)}
                            className="px-3 py-1.5 text-xs font-medium text-[#0B1F3A] border border-slate-300 hover:border-[#0B1F3A] rounded-sm whitespace-nowrap self-start"
                          >
                            {t('course.mark_complete')}
                          </button>
                        )
                      )}
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">{lesson.content_markdown}</p>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </section>

      {/* Examination Player */}
      {course.examination && (
        <section className="bg-white border border-slate-200 rounded-sm overflow-hidden">
          <div className="px-6 py-5 bg-[#0B1F3A] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-[#CFB05C] uppercase flex items-center gap-1.5">
                <ClipboardCheck className="w-3.5 h-3.5" /> Server-Graded Assessment
              </p>
              <h2 className="font-serif text-xl font-semibold text-white mt-0.5">{course.examination.title}</h2>
            </div>
            <div className="text-xs text-slate-300 tabular-nums">
              Pass: &gt; 70 pts ({Math.max(course.examination.passing_score, 71)}%) · Attempts: {course.examination.max_attempts >= 9999 ? t('course.unlimited') : course.examination.max_attempts}
            </div>
          </div>

          <div className="p-6 space-y-6">
            <p className="text-sm text-slate-600 leading-relaxed">{t('course.field_assumed')}</p>

            {examResult && (
              <div
                className={`p-5 border rounded-sm text-sm space-y-3 ${
                  examResult.passed
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <p className="font-semibold">
                  Attempt {examResult.attempt_number}: {examResult.score_percent}% ({examResult.correct_count}/{examResult.total_questions} correct) — {examResult.passed ? 'PASSED' : 'DID NOT PASS'}
                </p>
                {examResult.passed ? (
                  <div className="space-y-3">
                    <p className="text-xs leading-relaxed">
                      {examResult.pending_approval
                        ? t('course.pending_approval_msg')
                        : examResult.certificate_number
                          ? `${t('course.issued_msg')} `
                          : 'Your passing result has been verified server-side.'}
                      {examResult.certificate_number && (
                        <strong className="font-mono">{examResult.certificate_number}</strong>
                      )}
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      {examResult.pending_approval && (
                        <button
                          type="button"
                          onClick={() => onNavigate('/portal')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm"
                        >
                          <span>{t('course.view_portal')}</span>
                        </button>
                      )}
                      {examResult.certificate && (
                        <button
                          type="button"
                          disabled={downloadingPdf}
                          onClick={handleDownloadCertificate}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm disabled:opacity-60"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{downloadingPdf ? '...' : t('course.download_pdf')}</span>
                        </button>
                      )}
                      {examResult.certificate_number && (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/verify/${encodeURIComponent(examResult.certificate_number!)}`)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#0B1F3A] bg-white border border-slate-300 hover:border-[#0B1F3A] rounded-sm"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{t('course.view_verify')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs mt-1">
                    Score above 70 points (minimum 71%) to submit your request. You have unlimited attempts — review the lessons above and try again.
                  </p>
                )}
              </div>
            )}

            {course.attempts.length > 0 && (
              <div className="border border-slate-200 rounded-sm overflow-hidden">
                <div className="px-4 py-2 bg-[#F6F7F9] border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                  Previous Attempts
                </div>
                <div className="divide-y divide-slate-200 text-xs">
                  {course.attempts.map((a) => (
                    <div key={a.id} className="px-4 py-2.5 flex items-center justify-between tabular-nums">
                      <span>
                        Attempt #{a.attempt_number} · <strong>{a.score_percent}%</strong> · {a.passed ? 'Passed' : 'Not Passed'}
                      </span>
                      <span className="text-slate-500 font-mono">{new Date(a.submitted_at).toLocaleDateString('en-US')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {course.examination.questions.length === 0 ? (
              <p className="text-sm text-slate-500">No examination questions have been added yet.</p>
            ) : (
              <form onSubmit={handleExamSubmit} className="space-y-6">
                {course.examination.questions.map((q, idx) => (
                  <fieldset key={q.id} className="space-y-2.5 pb-5 border-b border-slate-100">
                    <legend className="text-sm font-semibold text-slate-900">
                      {idx + 1}. {q.prompt}
                      <span className="ml-2 text-xs font-normal text-slate-500 tabular-nums">({q.points} pts)</span>
                    </legend>
                    <div className="space-y-2 pl-1">
                      {q.options.map((opt) => (
                        <label key={opt} className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            value={opt}
                            checked={answers[q.id] === opt}
                            onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                            className="mt-1 accent-[#0B1F3A]"
                            required
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                    {isStaff && (
                      <div className="flex items-center justify-between pt-1 text-xs text-slate-500">
                        <span>Instructor answer key: <strong className="text-emerald-800">{q.correct_answer}</strong></span>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q.id)}
                          className="inline-flex items-center gap-1 text-red-700 hover:underline"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      </div>
                    )}
                  </fieldset>
                ))}

                {course.enrollment ? (
                  <button
                    type="submit"
                    disabled={submittingExam}
                    className="px-6 py-2.5 text-sm font-medium text-white bg-[#0B1F3A] hover:bg-[#132D52] rounded-sm disabled:opacity-60"
                  >
                    {submittingExam ? t('course.grading') : t('course.submit_exam')}
                  </button>
                ) : (
                  <p className="text-xs text-slate-500">
                    Enroll in this course above to submit your examination answers.
                  </p>
                )}
              </form>
            )}

            {/* Instructor Exam Builder */}
            {isStaff && (
              <form onSubmit={handleAddQuestion} className="pt-6 border-t border-slate-200 space-y-4">
                <h3 className="text-sm font-semibold text-[#0B1F3A] flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> Add Examination Question (Instructor)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Question Type</label>
                    <select
                      value={qType}
                      onChange={(e) => {
                        const t = e.target.value as 'multiple_choice' | 'true_false';
                        setQType(t);
                        if (t === 'true_false') setQCorrect('True');
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm bg-white"
                    >
                      <option value="multiple_choice">Multiple Choice</option>
                      <option value="true_false">True / False</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Points</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={qPoints}
                      onChange={(e) => setQPoints(Number(e.target.value))}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Question Prompt</label>
                  <input
                    type="text"
                    required
                    value={qPrompt}
                    onChange={(e) => setQPrompt(e.target.value)}
                    placeholder="Enter question text..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm"
                  />
                </div>
                {qType === 'multiple_choice' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Options (one per line)</label>
                    <textarea
                      rows={3}
                      value={qOptions}
                      onChange={(e) => setQOptions(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Correct Answer (exact text)</label>
                  <input
                    type="text"
                    required
                    value={qCorrect}
                    onChange={(e) => setQCorrect(e.target.value)}
                    placeholder={qType === 'true_false' ? 'True or False' : 'Exact matching option text'}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-[#0B1F3A] bg-[#CFB05C]/30 hover:bg-[#CFB05C]/45 border border-[#B8933A]/50 rounded-sm"
                >
                  Save Question
                </button>
              </form>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
