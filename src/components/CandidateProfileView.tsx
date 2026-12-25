import { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, FileText } from 'lucide-react';
import { api } from '../lib/api';
import type { CandidateRecord, JobDescription, ReviewStatus } from '../types/domain';

interface CandidateProfileViewProps {
  candidateId: string | null;
  fairMode: boolean;
  onBack: () => void;
  onOpenCandidate: (id: string) => void;
}

export function CandidateProfileView({
  candidateId,
  fairMode,
  onBack,
  onOpenCandidate,
}: CandidateProfileViewProps) {
  const [candidate, setCandidate] = useState<CandidateRecord | null>(null);
  const [job, setJob] = useState<JobDescription | null>(null);
  const [similar, setSimilar] = useState<Array<{ similarity: number; candidate: CandidateRecord }>>([]);
  const [notes, setNotes] = useState('');
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>('unreviewed');
  const [fbLabel, setFbLabel] = useState<'relevant' | 'maybe' | 'not_relevant'>('relevant');
  const [fbReason, setFbReason] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!candidateId) return;
    setLoading(true);
    api
      .getCandidate(candidateId, fairMode)
      .then((res) => {
        setCandidate(res.candidate);
        setJob(res.job);
        setSimilar(res.similarCandidates);
        setNotes(res.candidate.recruiterNotes || '');
        setReviewStatus(res.candidate.reviewStatus);
        setError('');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load candidate.'))
      .finally(() => setLoading(false));
  }, [candidateId, fairMode]);

  const saveReview = async (nextStatus: ReviewStatus) => {
    if (!candidate) return;
    setError('');
    setMessage('');
    try {
      const res = await api.updateShortlist(candidate.id, nextStatus, notes);
      setCandidate((prev) => (prev ? { ...prev, reviewStatus: res.candidate.reviewStatus, recruiterNotes: res.candidate.recruiterNotes } : prev));
      setReviewStatus(nextStatus);
      setMessage(`Updated candidate status to "${nextStatus.replace('_', ' ')}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save review.');
    }
  };

  const sendFeedback = async () => {
    if (!candidate || fbReason.trim().length < 2) {
      setError('Enter a brief reason for your model feedback.');
      return;
    }
    setError('');
    setMessage('');
    try {
      const res = await api.submitFeedback(candidate.id, fbLabel, fbReason);
      setCandidate((prev) => (prev ? { ...prev, feedback: res.candidate.feedback } : prev));
      setFbReason('');
      setMessage('Feedback saved for future model evaluation (does not auto-retrain production).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback.');
    }
  };

  if (loading) {
    return <div className="h-96 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />;
  }

  if (error && !candidate) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!candidate) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Rankings</span>
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => saveReview('shortlisted')}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
              reviewStatus === 'shortlisted'
                ? 'bg-emerald-700 text-white'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {reviewStatus === 'shortlisted' ? 'Shortlisted' : 'Shortlist Candidate'}
          </button>
          <button
            type="button"
            onClick={() => saveReview('review_required')}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            Mark for Review
          </button>
          <button
            type="button"
            onClick={() => saveReview('saved')}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
          >
            Save
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {message}
        </div>
      )}

      {/* Overview Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              {candidate.name}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {candidate.email || 'Email not detected'} · {candidate.phone || 'Phone not detected'} ·{' '}
              {candidate.location || 'Location not specified'} · File: {candidate.resumeFileName}
            </p>
            {candidate.summary && (
              <p className="mt-3 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {candidate.summary}
              </p>
            )}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs text-slate-500 dark:text-slate-400">Rank #{candidate.rank ?? '—'} · Match Score</p>
            <p className="mt-1 font-mono text-4xl font-bold text-slate-900 tabular-nums dark:text-white">
              {candidate.score.overall}%
            </p>
            <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
              Extraction confidence: {Math.round(candidate.extractionConfidence * 100)}%
            </p>
          </div>
        </div>

        {/* Quality Alerts */}
        {candidate.qualityAlerts.length > 0 && (
          <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              <span>Resume Quality Alerts</span>
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {candidate.qualityAlerts.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Main Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 Cols: Score Breakdown, Evidence Mapping, Experience, Education, Projects */}
        <div className="space-y-6 lg:col-span-8">
          {/* Score & Requirement Comparison */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Matching Score Breakdown & Skill Gaps
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Reflects configured weighting against {job?.title ?? 'job description'}. Not a prediction of hiring success.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {[
                { label: 'Mandatory Skills', val: candidate.score.mandatorySkills },
                { label: 'Preferred Skills', val: candidate.score.preferredSkills },
                { label: 'TF-IDF Similarity', val: candidate.score.semanticSimilarity },
                { label: 'Relevant Experience', val: candidate.score.experience },
                { label: 'Education Relevance', val: candidate.score.education },
                { label: 'Projects & Certs', val: candidate.score.projectsAndCerts },
              ].map((b) => (
                <div key={b.label}>
                  <div className="mb-1 flex justify-between text-xs text-slate-700 dark:text-slate-300">
                    <span>{b.label}</span>
                    <span className="font-mono font-semibold tabular-nums">{b.val}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div className="h-full bg-blue-600" style={{ width: `${b.val}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Explicitly Matched Mandatory ({candidate.score.matchedMandatory.length})
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {candidate.score.matchedMandatory.join(' · ') || 'None explicitly matched'}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Missing Mandatory Requirements ({candidate.score.missingMandatory.length})
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {candidate.score.missingMandatory.join(' · ') || 'No mandatory gaps'}
                </p>
              </div>
            </div>

            {candidate.score.inferredMatches.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white">
                  Hidden Talent Discovery (Graph-Equivalent Skills)
                </p>
                <ul className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-300">
                  {candidate.score.inferredMatches.map((m, i) => (
                    <li key={i}>
                      Required <span className="font-medium">{m.required}</span> ↔ Candidate lists{' '}
                      <span className="font-medium">{m.candidateSkill}</span> (graph weight {m.weight}, hops {m.distance})
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Evidence Mapping */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Evidence Mapping ({candidate.evidence.length})
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Exact resume excerpts supporting every extracted skill, distinguishing explicit statements from synonym inferences.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Skill</th>
                    <th className="px-4 py-2.5 font-medium">Type</th>
                    <th className="px-4 py-2.5 font-medium">Section</th>
                    <th className="px-4 py-2.5 font-medium">Extracted Evidence</th>
                    <th className="px-4 py-2.5 text-right font-medium">Conf.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {candidate.evidence.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        No structured skill evidence extracted.
                      </td>
                    </tr>
                  ) : (
                    candidate.evidence.map((ev, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900 whitespace-nowrap dark:text-white">
                          {ev.skill}
                        </td>
                        <td className="px-4 py-2.5 whitespace-nowrap">
                          <span
                            className={
                              ev.matchType === 'explicit'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }
                          >
                            {ev.matchType === 'explicit' ? 'Explicit' : 'Inferred'}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap dark:text-slate-400">
                          {ev.section}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          {ev.evidence}
                          {ev.relatedTo && (
                            <span className="ml-1 text-slate-400">({ev.relatedTo})</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {Math.round(ev.confidence * 100)}%
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Experience, Projects, Education & Achievements */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Experience ({candidate.totalExperienceYears} yrs detected)
              </h3>
              <div className="mt-3 space-y-3">
                {candidate.experience.length === 0 ? (
                  <p className="text-xs text-slate-500">No structured work experience lines detected.</p>
                ) : (
                  candidate.experience.map((exp, i) => (
                    <div key={i} className="border-b border-slate-100 pb-3 last:border-0 last:pb-0 dark:border-slate-800">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{exp.role}</p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{exp.summary}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Projects</h3>
              <div className="mt-3 space-y-3">
                {candidate.projects.length === 0 ? (
                  <p className="text-xs text-slate-500">No projects section detected.</p>
                ) : (
                  candidate.projects.map((p, i) => (
                    <div key={i}>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{p.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{p.description}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="grid gap-6 border-t border-slate-200 pt-5 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Education</h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {candidate.education.length === 0 ? (
                    <li>{candidate.educationLabel}</li>
                  ) : (
                    candidate.education.map((ed, i) => <li key={i}>{ed.degree}</li>)
                  )}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Certifications</h3>
                <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {candidate.certifications.length === 0 ? (
                    <li>None detected</li>
                  ) : (
                    candidate.certifications.map((cert, i) => <li key={i}>{cert}</li>)
                  )}
                </ul>
              </div>
            </div>

            {candidate.achievements.length > 0 && (
              <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Achievements</h3>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-slate-600 dark:text-slate-300">
                  {candidate.achievements.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        {/* Right 4 Cols: Recruiter Notes, Feedback, KNN Similar Profiles */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Recruiter Notes</h3>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Document interview observations or questions for the hiring panel..."
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <button
              type="button"
              onClick={() => saveReview(reviewStatus)}
              className="mt-2.5 w-full rounded-lg bg-slate-900 py-2 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
            >
              Save Notes
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Feedback on AI Recommendation
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Stored for future model evaluation; does not auto-retrain production models.
            </p>
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['relevant', 'maybe', 'not_relevant'] as const).map((lbl) => (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setFbLabel(lbl)}
                  className={`rounded-md py-1.5 text-[11px] font-medium capitalize transition-colors ${
                    fbLabel === lbl
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {lbl.replace('_', ' ')}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={fbReason}
              onChange={(e) => setFbReason(e.target.value)}
              placeholder="Brief reason..."
              className="mt-2.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950"
            />
            <button
              type="button"
              onClick={sendFeedback}
              className="mt-2.5 w-full rounded-lg border border-slate-300 bg-white py-2 text-xs font-medium text-slate-900 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              Submit Feedback
            </button>

            {candidate.feedback.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                {candidate.feedback.map((f) => (
                  <div key={f.id} className="text-xs">
                    <div className="flex items-center justify-between font-medium text-slate-900 dark:text-slate-100">
                      <span className="capitalize">{f.label.replace('_', ' ')}</span>
                      <span className="text-[11px] text-slate-400">{f.authorName}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400">{f.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* KNN Similar Candidates */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Similar Profiles (KNN Discovery)
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Nearest feature-vector neighbors across the current batch.
            </p>
            <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
              {similar.length === 0 ? (
                <p className="py-3 text-xs text-slate-500">Not enough processed candidates to compute neighbors.</p>
              ) : (
                similar.map((item) => (
                  <button
                    key={item.candidate.id}
                    type="button"
                    onClick={() => onOpenCandidate(item.candidate.id)}
                    className="flex w-full items-center justify-between gap-2 py-2.5 text-left text-xs hover:text-blue-700 dark:hover:text-blue-400"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {item.candidate.name}
                      </p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Score {item.candidate.score.overall}% · {item.candidate.totalExperienceYears}y exp
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-slate-600 tabular-nums dark:text-slate-300">
                      {item.similarity}% sim
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Original Text Excerpt */}
          {candidate.rawTextSnippet && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                <FileText className="h-4 w-4 text-slate-400" />
                <span>Extracted Text Preview</span>
              </div>
              <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700 dark:bg-slate-950 dark:text-slate-300">
                {candidate.rawTextSnippet}
              </pre>
            </div>
          )}

          {reviewStatus === 'shortlisted' && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Ready for human hiring panel interview scheduling.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
