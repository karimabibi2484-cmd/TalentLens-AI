import { ArrowRight, CheckCircle2, FileSearch, Lock, Scale, Layers } from 'lucide-react';

interface LandingPageProps {
  onOpenAuth: (mode: 'login' | 'register') => void;
  onStartDemo: () => void;
  demoLoading: boolean;
}

export function LandingPage({ onOpenAuth, onStartDemo, demoLoading }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-white"
          >
            TalentLens AI
          </a>

          <nav aria-label="Primary" className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex dark:text-slate-300">
            <a href="#how-it-works" className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white">
              How It Works
            </a>
            <a href="#features" className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white">
              Features
            </a>
            <a href="#technology" className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white">
              Technology
            </a>
            <a href="#security" className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 dark:hover:text-white">
              Security
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onOpenAuth('login')}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            Sign In
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="mx-auto max-w-7xl px-6 py-16 lg:py-20">
          <div className="grid items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-blue-700 dark:text-blue-400">
                Look Beyond Keywords. Discover Real Potential.
              </p>
              <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900 text-balance sm:text-5xl dark:text-white">
                Explainable resume screening built for <span className="whitespace-nowrap">1,500-candidate</span> batches.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                Submit one job description and process up to 1,500 PDF or DOCX resumes in an asynchronous queue.
                TalentLens AI extracts evidence-backed qualifications, highlights mandatory skill gaps, and gives
                recruiters complete control over weighting and human review.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onStartDemo}
                  disabled={demoLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap transition-colors hover:bg-blue-700 disabled:opacity-60"
                >
                  <span>{demoLoading ? 'Opening Workspace...' : 'Explore Demo Workspace'}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-900 whitespace-nowrap transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  Create Recruiter Account
                </button>
              </div>
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                Assistant only · Never auto-rejects candidates · Protected attributes excluded from ranking
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] overflow-hidden rounded-xl border border-slate-200 bg-slate-900 dark:border-slate-800">
                <img
                  src="/src/assets/images/talentlens_hero_workspace_1798171378608.jpg"
                  alt="Enterprise recruitment team reviewing structured candidate documentation in a modern glass workspace"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/95 via-slate-950/65 to-transparent p-6 pt-16 text-white">
                  <p className="text-xs font-medium text-slate-200">
                    Evidence Mapping · Chunked Batch Pipeline · Fair Screening Mode
                  </p>
                  <p className="mt-1 text-base font-semibold">
                    Every score traces directly back to verified lines in the candidate’s resume.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column enterprise strip below hero split */}
          <div className="mt-12 grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-800">
            <div className="bg-white p-6 dark:bg-slate-900">
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">1,500</p>
              <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">Resumes per batch</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Chunked multipart uploads with bounded concurrency.</p>
            </div>
            <div className="bg-white p-6 dark:bg-slate-900">
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">100%</p>
              <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">Transparent weights</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Adjust mandatory, preferred, TF-IDF, and experience weights live.</p>
            </div>
            <div className="bg-white p-6 dark:bg-slate-900">
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">0%</p>
              <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">Automatic rejections</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Flags gaps clearly while preserving human hiring judgment.</p>
            </div>
            <div className="bg-white p-6 dark:bg-slate-900">
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums dark:text-white">PDF / DOCX</p>
              <p className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">Validated parsing</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Signature checks, SHA-256 deduplication, and error isolation.</p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                How screening works end to end
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Designed so a first-time recruiter can move from job description to an explainable shortlist in minutes.
              </p>
            </div>
            <div className="mt-10 grid gap-8 md:grid-cols-3">
              <div>
                <p className="font-mono text-xs font-medium text-blue-700 dark:text-blue-400">01. Analyze job requirements</p>
                <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">Separate mandatory from preferred</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Paste your job description to automatically extract required skills, nice-to-haves, certifications, education, and minimum years of experience—editable before screening begins.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-medium text-blue-700 dark:text-blue-400">02. Upload & process asynchronously</p>
                <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">Queue up to 1,500 files safely</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Files upload in small chunks, undergo duplicate hash fingerprinting, and run through a FIFO worker queue so one unreadable PDF never stops the rest of your batch.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-medium text-blue-700 dark:text-blue-400">03. Review evidence & shortlist</p>
                <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-white">Verify why every candidate ranked</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  Open Evidence Mapping to inspect exact resume excerpts, compare up to five finalists side by side, toggle Fair Screening Mode, and export CSV, Excel, or print reports.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Key Features — Asymmetric Grid */}
        <section id="features" className="mx-auto max-w-7xl px-6 py-16">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
              Built for transparency and recruiter control
            </h2>
          </div>
          <div className="mt-10 grid gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
              <FileSearch className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                Evidence Mapping & Skill Gap Intelligence
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Every matched qualification links to the extracted snippet, resume section, extraction confidence, and whether it was stated explicitly or matched via synonym/graph equivalence—while missing mandatory requirements remain clearly visible.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <Scale className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">Fair Screening Mode</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Mask candidate names, contact info, and filenames with a single switch during initial human evaluation.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <Layers className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">Smart Natural-Language Search</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Search phrases like “Python, SQL, AWS and at least 3 years” and see the exact structured filter chips applied.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
              <CheckCircle2 className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
                Explainable NLP, ML Studio & Side-by-Side Comparison
              </h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Explore candidate skill families with K-Means + 2D PCA, inspect honest benchmark metrics across Logistic Regression, Decision Tree, Random Forest, Linear SVM, and Soft-Voting Ensemble, and discover adjacent profiles via KNN.
              </p>
            </div>
          </div>
        </section>

        {/* Technology & Security */}
        <section id="technology" className="border-t border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto grid max-w-7xl gap-12 px-6 lg:grid-cols-2">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Real algorithms doing real work
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                No black-box magic or simulated progress bars. Every stage is engineered for clarity and speed:
              </p>
              <dl className="mt-6 space-y-4 text-sm">
                <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
                  <dt className="font-semibold text-slate-900 dark:text-white">Technical-Safe NLP & Sparse TF-IDF</dt>
                  <dd className="mt-1 text-slate-600 dark:text-slate-400">
                    Preserves tokens like C++, C#, .NET, Node.js, AWS, SQL, and CI/CD across unigrams, bigrams, and cosine similarity.
                  </dd>
                </div>
                <div className="border-b border-slate-200 pb-3 dark:border-slate-800">
                  <dt className="font-semibold text-slate-900 dark:text-white">DSA Performance Engine</dt>
                  <dd className="mt-1 text-slate-600 dark:text-slate-400">
                    Hash Maps for O(1) synonym normalization, MaxHeap Top-K retrieval, SkillTrie prefix autocomplete, BFS weighted SkillGraph, Binary Search score range filtering, and LRU caching.
                  </dd>
                </div>
                <div className="pb-1">
                  <dt className="font-semibold text-slate-900 dark:text-white">Honest Model Evaluation</dt>
                  <dd className="mt-1 text-slate-600 dark:text-slate-400">
                    Separates classification metrics (Confusion Matrix, Precision, Recall, F1, Specificity, AUC-ROC) from ranking metrics (Precision@K, Recall@K, NDCG@K) on held-out validation splits.
                  </dd>
                </div>
              </dl>
            </div>

            <div id="security" className="rounded-xl border border-slate-200 bg-slate-50 p-8 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <Lock className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                <h2 className="text-xl font-bold tracking-tight">Security, privacy, and fairness</h2>
              </div>
              <ul className="mt-5 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <li>Salted scrypt password hashing and server-verified session tokens held in memory.</li>
                <li>Strict PDF/DOCX file signature checks, size limits, and per-file error isolation.</li>
                <li>CSV/Excel export sanitization and rate-limited API endpoints.</li>
                <li>Immutable audit logs tracking job criteria, weight updates, exports, and shortlisting.</li>
                <li>Zero protected personal characteristics included in candidate scoring vectors.</li>
              </ul>
              <button
                type="button"
                onClick={onStartDemo}
                className="mt-7 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
              >
                <span>Open Interactive Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-8 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 text-xs text-slate-500 sm:flex-row dark:text-slate-400">
          <p>TalentLens AI · Explainable Resume Screening Assistant</p>
          <p>Designed for human-in-the-loop hiring · Supports PDF, DOCX, and TXT batches up to 1,500 files</p>
        </div>
      </footer>
    </div>
  );
}
