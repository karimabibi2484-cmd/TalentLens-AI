import { useEffect, useState } from 'react';
import { Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { DEFAULT_SCORE_WEIGHTS, type JobDescription, type ScoreWeights } from '../types/domain';

interface JobsViewProps {
  onStartBatchForJob: (job: JobDescription) => void;
}

export function JobsView({ onStartBatchForJob }: JobsViewProps) {
  const [jobs, setJobs] = useState<JobDescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [category, setCategory] = useState('Software Engineering');
  const [rawText, setRawText] = useState('');
  const [minExperienceYears, setMinExperienceYears] = useState(3);
  const [requiredEducation, setRequiredEducation] = useState("Bachelor's Degree");
  const [mandatorySkillsText, setMandatorySkillsText] = useState('');
  const [preferredSkillsText, setPreferredSkillsText] = useState('');
  const [certificationsText, setCertificationsText] = useState('');
  const [softSkillsText, setSoftSkillsText] = useState('');
  const [responsibilities, setResponsibilities] = useState<string[]>([]);
  const [weights, setWeights] = useState<ScoreWeights>({ ...DEFAULT_SCORE_WEIGHTS });

  const loadJobs = async () => {
    setLoading(true);
    try {
      const res = await api.getJobs();
      setJobs(res.jobs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load job descriptions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadJobs();
  }, []);

  const parseCommaList = (val: string) =>
    val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleAnalyze = async () => {
    setError('');
    setMessage('');
    if (rawText.trim().length < 20) {
      setError('Paste a complete job description (at least 20 characters) before running NLP analysis.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await api.analyzeJob(rawText);
      setMandatorySkillsText(res.mandatorySkills.join(', '));
      setPreferredSkillsText(res.preferredSkills.join(', '));
      setCertificationsText(res.certifications.join(', '));
      setSoftSkillsText(res.softSkills.join(', '));
      setMinExperienceYears(res.minExperienceYears);
      setRequiredEducation(res.requiredEducation);
      setResponsibilities(res.responsibilities);
      setMessage(
        `Extracted ${res.mandatorySkills.length} mandatory skills, ${res.preferredSkills.length} preferred skills, and ${res.certifications.length} certifications. Review and edit below before saving.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'NLP analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSave = async () => {
    setError('');
    setMessage('');
    if (!title.trim() || !company.trim() || rawText.trim().length < 20) {
      setError('Please enter Job Title, Company Name, and Job Description text.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.createJob({
        title: title.trim(),
        company: company.trim(),
        category,
        rawText: rawText.trim(),
        minExperienceYears,
        requiredEducation,
        mandatorySkills: parseCommaList(mandatorySkillsText),
        preferredSkills: parseCommaList(preferredSkillsText),
        certifications: parseCommaList(certificationsText),
        softSkills: parseCommaList(softSkillsText),
        responsibilities,
        weights,
      });
      setJobs((prev) => [res.job, ...prev]);
      setMessage(`Saved "${res.job.title}". You can now start a screening batch of up to 1,500 resumes.`);
      setTitle('');
      setCompany('');
      setRawText('');
      setMandatorySkillsText('');
      setPreferredSkillsText('');
      setCertificationsText('');
      setSoftSkillsText('');
      setResponsibilities([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save job description.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteJob(id);
      setJobs((prev) => prev.filter((j) => j.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const weightTotal =
    weights.mandatorySkills +
    weights.preferredSkills +
    weights.semanticSimilarity +
    weights.experience +
    weights.education +
    weights.projectsAndCerts;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Create Job Description
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Paste a role description to automatically separate mandatory requirements from preferred qualifications.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form */}
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="jd-title" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Job title
              </label>
              <input
                id="jd-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Backend Python Engineer"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="jd-company" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Company name
              </label>
              <input
                id="jd-company"
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Northstar Systems"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="jd-category" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                id="jd-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option>Software Engineering</option>
                <option>Data Science & ML</option>
                <option>Cloud & DevOps</option>
                <option>Cybersecurity</option>
                <option>Frontend Engineering</option>
                <option>QA & Automation</option>
              </select>
            </div>
            <div>
              <label htmlFor="jd-exp" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Min. experience (yrs)
              </label>
              <input
                id="jd-exp"
                type="number"
                min={0}
                max={30}
                value={minExperienceYears}
                onChange={(e) => setMinExperienceYears(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="jd-edu" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Required education
              </label>
              <select
                id="jd-edu"
                value={requiredEducation}
                onChange={(e) => setRequiredEducation(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option>Bachelor's Degree</option>
                <option>Master's Degree</option>
                <option>PhD / Doctorate</option>
                <option>Associate / Diploma</option>
                <option>High School / Bootcamp</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="jd-text" className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Complete job description
              </label>
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{analyzing ? 'Analyzing...' : 'Analyze with NLP'}</span>
              </button>
            </div>
            <textarea
              id="jd-text"
              rows={7}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={'Requirements\n- 3+ years experience with Python, SQL, FastAPI, Docker, AWS\n\nPreferred\n- Kubernetes, Redis, CI/CD, Machine Learning'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm leading-relaxed outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="jd-mandatory" className="mb-1 block text-xs font-medium text-slate-900 dark:text-slate-100">
                Mandatory skills (comma separated)
              </label>
              <input
                id="jd-mandatory"
                type="text"
                value={mandatorySkillsText}
                onChange={(e) => setMandatorySkillsText(e.target.value)}
                placeholder="Python, SQL, FastAPI, AWS"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="jd-preferred" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Preferred skills (comma separated)
              </label>
              <input
                id="jd-preferred"
                type="text"
                value={preferredSkillsText}
                onChange={(e) => setPreferredSkillsText(e.target.value)}
                placeholder="Kubernetes, Redis, Terraform"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="jd-certs" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Optional certifications
              </label>
              <input
                id="jd-certs"
                type="text"
                value={certificationsText}
                onChange={(e) => setCertificationsText(e.target.value)}
                placeholder="AWS Certified Solutions Architect"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="jd-soft" className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Soft skills
              </label>
              <input
                id="jd-soft"
                type="text"
                value={softSkillsText}
                onChange={(e) => setSoftSkillsText(e.target.value)}
                placeholder="Communication, Leadership"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Scoring Weights
              </h3>
              <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                Total: {weightTotal}% (auto-normalized)
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(
                [
                  ['mandatorySkills', 'Mandatory Skills'],
                  ['preferredSkills', 'Preferred Skills'],
                  ['semanticSimilarity', 'TF-IDF Similarity'],
                  ['experience', 'Experience'],
                  ['education', 'Education'],
                  ['projectsAndCerts', 'Projects & Certs'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block text-xs">
                  <div className="mb-1 flex justify-between text-slate-700 dark:text-slate-300">
                    <span>{label}</span>
                    <span className="font-mono tabular-nums">{weights[key]}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={weights[key]}
                    onChange={(e) => setWeights((w) => ({ ...w, [key]: Number(e.target.value) }))}
                    className="w-full accent-blue-600"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Job Description'}</span>
            </button>
          </div>
        </div>

        {/* Saved Jobs List */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Saved Jobs ({jobs.length})
          </h3>
          {loading ? (
            <div className="mt-4 space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-24 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : jobs.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Create your first job description to start screening.</p>
          ) : (
            <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
              {jobs.map((job) => (
                <div key={job.id} className="py-4 first:pt-0 last:pb-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{job.title}</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {job.company} · {job.category} · {job.minExperienceYears}+ yrs
                  </p>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-slate-900 dark:text-white">Mandatory:</span>{' '}
                    {job.mandatorySkills.join(', ') || 'None specified'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium">Preferred:</span>{' '}
                    {job.preferredSkills.join(', ') || 'None specified'}
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onStartBatchForJob(job)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Screen Resumes</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(job.id)}
                      aria-label={`Delete ${job.title}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
