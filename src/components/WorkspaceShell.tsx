import { useState, type ReactNode } from 'react';
import {
  Activity,
  BarChart3,
  Briefcase,
  Cpu,
  Eye,
  EyeOff,
  GitCompare,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type { AuthUser, ScreeningSession } from '../types/domain';

export type WorkspaceTab =
  | 'dashboard'
  | 'jobs'
  | 'upload'
  | 'processing'
  | 'candidates'
  | 'profile'
  | 'compare'
  | 'reports'
  | 'ml'
  | 'audit';

interface WorkspaceShellProps {
  user: AuthUser;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  sessions: ScreeningSession[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  fairMode: boolean;
  onToggleFairMode: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'jobs', label: 'Jobs & JD Analyzer', icon: Briefcase },
  { id: 'upload', label: 'Bulk Upload', icon: Upload },
  { id: 'processing', label: 'Processing Center', icon: Activity },
  { id: 'candidates', label: 'Candidates', icon: Users },
  { id: 'compare', label: 'Compare', icon: GitCompare },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'ml', label: 'ML Studio', icon: Cpu },
  { id: 'audit', label: 'Audit & Privacy', icon: ShieldCheck },
];

const TAB_TITLES: Record<WorkspaceTab, string> = {
  dashboard: 'Dashboard',
  jobs: 'Jobs & JD Analyzer',
  upload: 'Bulk Resume Upload',
  processing: 'Processing Center',
  candidates: 'Candidate Rankings',
  profile: 'Candidate Profile',
  compare: 'Candidate Comparison',
  reports: 'Reports & Analytics',
  ml: 'ML & DSA Studio',
  audit: 'Audit & Privacy',
};

export function WorkspaceShell({
  user,
  activeTab,
  onSelectTab,
  sessions,
  activeSessionId,
  onSelectSession,
  fairMode,
  onToggleFairMode,
  darkMode,
  onToggleDarkMode,
  onSignOut,
  children,
}: WorkspaceShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onSelectTab('dashboard')}
            className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap dark:text-white"
          >
            TalentLens AI
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1 p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id || (activeTab === 'profile' && item.id === 'candidates');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 p-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <img
            src="/src/assets/images/recruiter_avatar_default_1798171379395.jpg"
            alt={user.name}
            referrerPolicy="no-referrer"
            className="h-9 w-9 shrink-0 rounded-full object-cover border border-slate-200 dark:border-slate-700"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{user.name}</p>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {user.isDemo ? 'Demo Workspace' : user.organization}
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-50 w-64 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="hidden text-slate-500 sm:inline dark:text-slate-400">Workspace</span>
              <span className="hidden text-slate-400 sm:inline dark:text-slate-600">/</span>
              <h1 className="truncate font-semibold text-slate-900 dark:text-white">{TAB_TITLES[activeTab]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {sessions.length > 0 && (
              <div className="hidden items-center gap-2 md:flex">
                <label htmlFor="active-batch-select" className="text-xs text-slate-500 dark:text-slate-400">
                  Batch
                </label>
                <select
                  id="active-batch-select"
                  value={activeSessionId ?? ''}
                  onChange={(e) => onSelectSession(e.target.value)}
                  className="max-w-[280px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={onToggleFairMode}
              aria-pressed={fairMode}
              title="Hide candidate names, emails, phones, and filenames during review"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                fairMode
                  ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              {fairMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{fairMode ? 'Fair Mode On' : 'Fair Mode'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
