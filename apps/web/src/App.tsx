import React, { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { BookOpen, Cpu, FolderOpen, Home, Play, Settings, Trophy } from 'lucide-react';
import {
  ChallengeDetailPage,
  ChallengesListPage,
  HomePage,
  PlaygroundPage,
  PracticeListPage,
  PracticeWorkspacePage,
  ProjectsPage,
  ReferencePage,
  SettingsPage,
} from './app/Pages';
import { storage, type ChallengeRecord, type PracticeProgress } from './storage/db';
import type { AppSettings, CircuitDocument } from './types/circuit';

export const App: React.FC = () => {
  const [projects, setProjects] = useState<CircuitDocument[]>([]);
  const [practiceProgress, setPracticeProgress] = useState<PracticeProgress[]>([]);
  const [challengeRecords, setChallengeRecords] = useState<ChallengeRecord[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() => storage.loadSettings());

  const refreshData = useCallback(async () => {
    const [proj, prac, chal] = await Promise.all([
      storage.listProjects(),
      storage.listPracticeProgress(),
      storage.listChallenges(),
    ]);
    setProjects(proj);
    setPracticeProgress(prac);
    setChallengeRecords(chal);
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
  }, [settings.theme]);

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    storage.saveSettings(next);
  };

  const navItems = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/playground', label: 'Playground', icon: Play },
    { to: '/practice', label: 'Practice', icon: BookOpen },
    { to: '/challenges', label: 'Challenges', icon: Trophy },
    { to: '/projects', label: 'My Projects', icon: FolderOpen },
    { to: '/reference', label: 'Components', icon: Cpu },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const shared = {
    projects,
    practiceProgress,
    challengeRecords,
    settings,
    onUpdateSettings: handleUpdateSettings,
    onRefreshData: refreshData,
  };

  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <div className="flex h-screen flex-col overflow-hidden bg-[var(--cv-bg)] text-[var(--cv-text)]">
        <nav className="flex h-[50px] shrink-0 items-center justify-between border-b border-[var(--cv-border)] bg-[var(--cv-surface)] px-4">
          <div className="flex items-center gap-5">
            <NavLink to="/" className="flex items-center gap-2.5 font-bold tracking-tight text-[var(--cv-text)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--cv-accent)]/40 bg-[#0b1522] text-[#22d3ee] shadow-sm">
                <svg viewBox="0 0 20 20" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <rect x="5" y="5" width="10" height="10" rx="1.5" />
                  <circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none" />
                  <path d="M8 2v3M12 2v3M8 15v3M12 15v3M2 8h3M2 12h3M15 8h3M15 12h3" strokeLinecap="round" />
                </svg>
              </span>
              <span className="text-sm tracking-wide">CIRCUITVERSE</span>
            </NavLink>

            <div className="hidden items-center gap-1 lg:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        isActive
                          ? 'bg-[var(--cv-surface-elevated)] text-[var(--cv-accent-text)]'
                          : 'text-[var(--cv-text-muted)] hover:text-[var(--cv-text)]'
                      }`
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </NavLink>
                );
              })}
            </div>
          </div>

          <div className="font-mono-tech hidden items-center gap-3 text-[11px] text-[var(--cv-text-muted)] sm:flex">
            <span>
              Practice {practiceProgress.filter((p) => p.status === 'completed').length}/5
            </span>
            <span>·</span>
            <span>
              Challenges {challengeRecords.filter((c) => c.status === 'completed').length}/10
            </span>
          </div>
        </nav>

        {/* Mobile & Tablet (<1024px) Navigation Strip */}
        <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-[var(--cv-border)] bg-[var(--cv-surface)] px-3 py-1.5 lg:hidden">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex shrink-0 items-center gap-1 rounded px-2.5 py-1 text-xs font-medium ${
                    isActive
                      ? 'bg-[var(--cv-surface-elevated)] text-[var(--cv-accent-text)]'
                      : 'text-[var(--cv-text-muted)]'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </NavLink>
            );
          })}
        </div>

        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <Routes>
            <Route path="/" element={<HomePage {...shared} />} />
            <Route path="/playground" element={<PlaygroundPage {...shared} />} />
            <Route path="/playground/:docId" element={<PlaygroundPage {...shared} />} />
            <Route path="/practice" element={<PracticeListPage {...shared} />} />
            <Route path="/practice/:projectId" element={<PracticeWorkspacePage {...shared} />} />
            <Route path="/challenges" element={<ChallengesListPage {...shared} />} />
            <Route path="/challenges/:challengeId" element={<ChallengeDetailPage {...shared} />} />
            <Route path="/projects" element={<ProjectsPage {...shared} />} />
            <Route path="/reference" element={<ReferencePage />} />
            <Route path="/settings" element={<SettingsPage {...shared} />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
};

export default App;
