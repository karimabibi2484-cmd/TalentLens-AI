import { useEffect, useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { AuditView } from './components/AuditView';
import { CandidateProfileView } from './components/CandidateProfileView';
import { CandidatesView } from './components/CandidatesView';
import { CompareView } from './components/CompareView';
import { DashboardView } from './components/DashboardView';
import { JobsView } from './components/JobsView';
import { LandingPage } from './components/LandingPage';
import { MLStudioView } from './components/MLStudioView';
import { ProcessingView } from './components/ProcessingView';
import { ReportsView } from './components/ReportsView';
import { UploadView } from './components/UploadView';
import { WorkspaceShell, type WorkspaceTab } from './components/WorkspaceShell';
import { api, setAuthToken } from './lib/api';
import type { AuthUser, JobDescription, ScreeningSession } from './types/domain';

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [sessions, setSessions] = useState<ScreeningSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [preselectedJobId, setPreselectedJobId] = useState<string | null>(null);
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const [fairMode, setFairMode] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const loadSessions = async () => {
    const res = await api.getScreenings();
    setSessions(res.sessions);
    setActiveSessionId((prev) => {
      if (prev && res.sessions.some((s) => s.id === prev)) return prev;
      return res.sessions[0]?.id ?? null;
    });
  };

  const handleAuthenticated = async (authedUser: AuthUser) => {
    setUser(authedUser);
    setAuthModalMode(null);
    await loadSessions();
    setActiveTab('dashboard');
  };

  const handleStartDemo = async () => {
    setDemoLoading(true);
    try {
      const res = await api.loginDemo();
      setAuthToken(res.token);
      await handleAuthenticated(res.user);
    } finally {
      setDemoLoading(false);
    }
  };

  // Support ?autostart=1 to jump directly into the demo workspace for fast evaluation
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !user) {
      void handleStartDemo();
    }
  }, []);

  const handleSignOut = () => {
    setAuthToken(null);
    setUser(null);
    setSessions([]);
    setActiveSessionId(null);
    setSelectedCandidateId(null);
    setCompareIds([]);
    setActiveTab('dashboard');
  };

  if (!user) {
    return (
      <>
        <LandingPage
          onOpenAuth={(mode) => setAuthModalMode(mode)}
          onStartDemo={() => void handleStartDemo()}
          demoLoading={demoLoading}
        />
        {authModalMode && (
          <AuthModal
            initialMode={authModalMode}
            onClose={() => setAuthModalMode(null)}
            onAuthenticated={(u) => void handleAuthenticated(u)}
          />
        )}
      </>
    );
  }

  return (
    <WorkspaceShell
      user={user}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      sessions={sessions}
      activeSessionId={activeSessionId}
      onSelectSession={(id) => {
        setActiveSessionId(id);
        setCompareIds([]);
      }}
      fairMode={fairMode}
      onToggleFairMode={() => setFairMode((v) => !v)}
      darkMode={darkMode}
      onToggleDarkMode={() => setDarkMode((v) => !v)}
      onSignOut={handleSignOut}
    >
      {activeTab === 'dashboard' && (
        <DashboardView
          fairMode={fairMode}
          onNavigate={setActiveTab}
          onOpenSession={(id, targetTab) => {
            setActiveSessionId(id);
            setActiveTab(targetTab);
          }}
          onOpenCandidate={(id) => {
            setSelectedCandidateId(id);
            setActiveTab('profile');
          }}
        />
      )}

      {activeTab === 'jobs' && (
        <JobsView
          onStartBatchForJob={(job: JobDescription) => {
            setPreselectedJobId(job.id);
            setActiveTab('upload');
          }}
        />
      )}

      {activeTab === 'upload' && (
        <UploadView
          preselectedJobId={preselectedJobId}
          onSessionCreated={(s) => {
            setSessions((prev) => [s, ...prev.filter((x) => x.id !== s.id)]);
            setActiveSessionId(s.id);
          }}
          onOpenProcessing={(sessionId) => {
            setActiveSessionId(sessionId);
            void loadSessions();
            setActiveTab('processing');
          }}
        />
      )}

      {activeTab === 'processing' && (
        <ProcessingView
          sessionId={activeSessionId}
          onOpenResults={(sessionId) => {
            setActiveSessionId(sessionId);
            void loadSessions();
            setActiveTab('candidates');
          }}
          onOpenUpload={() => setActiveTab('upload')}
        />
      )}

      {activeTab === 'candidates' && (
        <CandidatesView
          sessionId={activeSessionId}
          fairMode={fairMode}
          onOpenCandidate={(id) => {
            setSelectedCandidateId(id);
            setActiveTab('profile');
          }}
          onCompareSelected={(ids) => {
            setCompareIds(ids);
            setActiveTab('compare');
          }}
          onGoToUpload={() => setActiveTab('upload')}
        />
      )}

      {activeTab === 'profile' && (
        <CandidateProfileView
          candidateId={selectedCandidateId}
          fairMode={fairMode}
          onBack={() => setActiveTab('candidates')}
          onOpenCandidate={(id) => setSelectedCandidateId(id)}
        />
      )}

      {activeTab === 'compare' && (
        <CompareView
          sessionId={activeSessionId}
          candidateIds={compareIds}
          fairMode={fairMode}
          onOpenCandidate={(id) => {
            setSelectedCandidateId(id);
            setActiveTab('profile');
          }}
        />
      )}

      {activeTab === 'reports' && <ReportsView sessionId={activeSessionId} fairMode={fairMode} />}

      {activeTab === 'ml' && <MLStudioView sessionId={activeSessionId} />}

      {activeTab === 'audit' && (
        <AuditView
          sessions={sessions}
          onSessionDeleted={(id) => {
            setSessions((prev) => {
              const next = prev.filter((s) => s.id !== id);
              if (activeSessionId === id) {
                setActiveSessionId(next[0]?.id ?? null);
              }
              return next;
            });
          }}
        />
      )}
    </WorkspaceShell>
  );
}
