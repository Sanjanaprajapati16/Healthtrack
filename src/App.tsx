import { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, X } from 'lucide-react';
import { AppShell, type NavSection } from './components/AppShell';
import { AuthView } from './components/AuthView';
import { DashboardView } from './components/DashboardView';
import { EmergencyView } from './components/EmergencyView';
import { TrendsAnalyticsView } from './components/HealthCharts';
import { HealthHistoryView } from './components/HealthHistoryView';
import { ProfileView } from './components/ProfileView';
import { RecordFormView } from './components/RecordFormView';
import { ReportsAndSharingView } from './components/ReportsAndSharingView';
import { SettingsView } from './components/SettingsView';
import { SmartAlertsView } from './components/SmartAlertsView';
import { apiRequest, setAuthToken } from './lib/api';
import { ThemeProvider } from './lib/theme';
import type { DashboardData, HealthAlert, HealthRecord, UserProfile } from './types';

function HealthTrackApp() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [editingRecord, setEditingRecord] = useState<HealthRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [records, setRecords] = useState<HealthRecord[]>([]);
  const [alerts, setAlerts] = useState<HealthAlert[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [dataLoading, setDataLoading] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const refreshAllData = useCallback(async () => {
    setDataLoading(true);
    try {
      const [dashRes, recRes, notifRes] = await Promise.all([
        apiRequest<DashboardData>('/api/dashboard'),
        apiRequest<{ records: HealthRecord[] }>('/api/records'),
        apiRequest<{ notifications: HealthAlert[]; unreadCount: number }>('/api/notifications'),
      ]);
      setDashboard(dashRes);
      setRecords(recRes.records);
      setAlerts(notifRes.notifications);
      setUnreadCount(notifRes.unreadCount);
    } catch {
      // ignore transient errors; individual views show feedback if needed
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<{ profile: UserProfile }>('/api/auth/me')
      .then((res) => {
        if (active) {
          setProfile(res.profile);
        }
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (profile) {
      refreshAllData();
    }
  }, [profile, refreshAllData]);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // proceed to clear client state
    }
    setAuthToken(null);
    setProfile(null);
    setDashboard(null);
    setRecords([]);
    setAlerts([]);
    setUnreadCount(0);
    setActiveNav('dashboard');
  };

  const handleNavigate = (nav: NavSection) => {
    if (nav !== 'add-record') {
      setEditingRecord(null);
    }
    setActiveNav(nav);
  };

  const handleSearchSubmit = (q: string) => {
    setSearchQuery(q);
    setActiveNav('history');
  };

  const handleLoadSample = async () => {
    setSampleLoading(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/records/load-sample', {
        method: 'POST',
      });
      await refreshAllData();
      showToast(res.message);
    } finally {
      setSampleLoading(false);
    }
  };

  const handleClearSample = async () => {
    setSampleLoading(true);
    try {
      await apiRequest('/api/records/clear-sample', { method: 'DELETE' });
      await refreshAllData();
      showToast('Sample demo records were removed.');
    } finally {
      setSampleLoading(false);
    }
  };

  const handleMarkAlertRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    await refreshAllData();
  };

  const handleMarkAllAlertsRead = async () => {
    await apiRequest('/api/notifications/mark-all-read', { method: 'POST' });
    await refreshAllData();
  };

  const handleClearAlerts = async () => {
    await apiRequest('/api/notifications', { method: 'DELETE' });
    await refreshAllData();
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 text-slate-700 dark:bg-[#09111E] dark:text-slate-200">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0B1E3B] text-cyan-400">
          <Activity className="h-6 w-6 animate-pulse" />
        </div>
        <p className="mt-3 font-display text-sm font-semibold">Loading HealthTrack...</p>
      </div>
    );
  }

  if (!profile) {
    return <AuthView onAuthenticated={(p) => setProfile(p)} />;
  }

  return (
    <>
      <AppShell
        profile={profile}
        activeNav={activeNav}
        onNavigate={handleNavigate}
        searchQuery={searchQuery}
        onSearchSubmit={handleSearchSubmit}
        notifications={alerts}
        unreadCount={unreadCount}
        onMarkAlertRead={handleMarkAlertRead}
        onMarkAllAlertsRead={handleMarkAllAlertsRead}
        onClearAlerts={handleClearAlerts}
        onLogout={handleLogout}
      >
        {activeNav === 'dashboard' && (
          <DashboardView
            profile={profile}
            dashboard={dashboard}
            records={records}
            loading={dataLoading}
            onNavigate={handleNavigate}
            onLoadSample={handleLoadSample}
            onClearSample={handleClearSample}
            sampleLoading={sampleLoading}
          />
        )}

        {activeNav === 'add-record' && (
          <RecordFormView
            profile={profile}
            editingRecord={editingRecord}
            onSaved={async (generatedAlerts, wasEdit) => {
              await refreshAllData();
              if (wasEdit) {
                setEditingRecord(null);
                setActiveNav('history');
                showToast('Health record updated.');
              } else {
                showToast(
                  generatedAlerts.length > 0
                    ? `Record saved! ${generatedAlerts.length} new health alert(s) added.`
                    : 'Your health record has been saved.'
                );
              }
            }}
            onCancelEdit={() => {
              setEditingRecord(null);
              setActiveNav('history');
            }}
          />
        )}

        {activeNav === 'history' && (
          <HealthHistoryView
            records={records}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            onEditRecord={(rec) => {
              setEditingRecord(rec);
              setActiveNav('add-record');
            }}
            onAddRecord={() => {
              setEditingRecord(null);
              setActiveNav('add-record');
            }}
            onDeleted={async () => {
              await refreshAllData();
              showToast('Health record deleted.');
            }}
          />
        )}

        {activeNav === 'analytics' && (
          <TrendsAnalyticsView
            records={records}
            onAddRecord={() => {
              setEditingRecord(null);
              setActiveNav('add-record');
            }}
          />
        )}

        {activeNav === 'alerts' && (
          <SmartAlertsView
            profile={profile}
            alerts={alerts}
            onAlertsChanged={refreshAllData}
            onProfileUpdated={(updated) => {
              setProfile(updated);
              refreshAllData();
            }}
          />
        )}

        {activeNav === 'emergency' && <EmergencyView />}

        {activeNav === 'reports' && (
          <ReportsAndSharingView
            profile={profile}
            dashboard={dashboard}
            records={records}
            alerts={alerts}
          />
        )}

        {activeNav === 'profile' && (
          <ProfileView
            profile={profile}
            onProfileUpdated={(updated) => {
              setProfile(updated);
              showToast('Profile saved.');
            }}
          />
        )}

        {activeNav === 'settings' && (
          <SettingsView
            profile={profile}
            sampleRecordsCount={dashboard?.sampleRecordsCount ?? 0}
            onProfileUpdated={(updated) => {
              setProfile(updated);
              showToast('Settings saved.');
            }}
            onNavigate={handleNavigate}
            onLoadSample={handleLoadSample}
            onClearSample={handleClearSample}
            onAccountDeleted={() => {
              setAuthToken(null);
              setProfile(null);
            }}
          />
        )}
      </AppShell>

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-900 shadow-lg dark:border-slate-700 dark:bg-[#101D33] dark:text-slate-100"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span className="flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <HealthTrackApp />
    </ThemeProvider>
  );
}
