import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Crown,
  Eye,
  Link2,
  LogOut,
  Music,
  RefreshCw,
  Save,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { CURATED_MUSIC_PRESETS } from '../data/musicTracks';
import { AdminStatsResponse, clearInMemoryAuthToken, fetchAdminStats } from '../services/authClient';
import {
  DEFAULT_SITE_SETTINGS,
  SiteSettings,
  loadSiteSettings,
  saveSiteSettings,
} from '../services/siteSettingsService';
import { AppUserProfile } from '../services/userProfileService';
import { PlayerAvatar } from './PlayerAvatar';
import { NatashaManagerPanel } from './NatashaManagerPanel';

interface AdminDashboardProps {
  adminProfile: AppUserProfile;
  onBackToStudio: () => void;
  onSignedOut: () => void;
}

type AdminSubView = 'overview' | 'visitors' | 'accounts' | 'natasha' | 'settings';

function buildSmoothCurvePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

const HATCH_STYLE: React.CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(-45deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 3px, transparent 3px, transparent 7px)',
};

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminProfile,
  onBackToStudio,
  onSignedOut,
}) => {
  const [subView, setSubView] = useState<AdminSubView>('overview');
  const [stats, setStats] = useState<AdminStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [metricMode, setMetricMode] = useState<'count' | 'percent'>('count');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(6);
  const [searchQuery, setSearchQuery] = useState('');

  // Site settings (Store links & Default start music)
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, settingsData] = await Promise.all([
        fetchAdminStats(),
        loadSiteSettings(),
      ]);
      setStats(data);
      setSiteSettings(settingsData);
      if (data.dailySeries.length > 0) {
        setSelectedDayIdx(data.dailySeries.length - 1);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSaveSiteSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg(null);
    try {
      const saved = await saveSiteSettings({
        storeLinks: siteSettings.storeLinks,
        defaultMusicTrackId: siteSettings.defaultMusicTrackId,
      });
      setSiteSettings(saved);
      setSettingsMsg({
        kind: 'ok',
        text: 'Settings saved. Release links and default start music are now live.',
      });
    } catch (err) {
      setSettingsMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Unable to save settings.',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const handleSignOut = () => {
    clearInMemoryAuthToken();
    onSignedOut();
  };

  const engagementPct = useMemo(() => {
    if (!stats || stats.totalSignedUpAccounts === 0) return 0;
    return Math.min(
      100,
      Math.round(
        ((stats.chessComSyncedCount + stats.activeSolversCount) /
          (stats.totalSignedUpAccounts * 2)) *
          100
      )
    );
  }, [stats]);

  const statusBreakdown = useMemo(() => {
    const total = Math.max(1, stats?.totalSignedUpAccounts ?? 0);
    const solvers = stats?.activeSolversCount ?? 0;
    const synced = stats?.chessComSyncedCount ?? 0;
    const joinedToday = stats?.todaySignups ?? 0;
    const sum = Math.max(1, solvers + synced + joinedToday);

    const solversPct = Math.round((solvers / total) * 100);
    const syncedPct = Math.round((synced / total) * 100);
    const todayPct = Math.round((joinedToday / total) * 100);

    // Circumference for r=54 ring (2 * PI * 54 = 339.29)
    const circ = 339.29;
    const greenLen = Math.max(24, (solvers / sum) * (circ - 36));
    const pinkLen = Math.max(24, (synced / sum) * (circ - 36));
    const blueLen = Math.max(24, (joinedToday / sum) * (circ - 36));

    return {
      totalAccounts: stats?.totalSignedUpAccounts ?? 0,
      solvers,
      synced,
      joinedToday,
      solversPct,
      syncedPct,
      todayPct,
      circ,
      greenLen,
      pinkLen,
      blueLen,
    };
  }, [stats]);

  const chartGeometry = useMemo(() => {
    const series = stats?.dailySeries ?? [];
    const width = 320;
    const height = 112;
    const padX = 18;
    const padY = 14;

    if (series.length === 0) {
      return {
        visitPath: '',
        signupPath: '',
        visitPoints: [] as Array<{ x: number; y: number }>,
        signupPoints: [] as Array<{ x: number; y: number }>,
      };
    }

    const maxVisits = Math.max(4, ...series.map((d) => d.visits));
    const maxSignups = Math.max(4, ...series.map((d) => d.signups));
    const xStep = series.length > 1 ? (width - padX * 2) / (series.length - 1) : 0;

    const visitPoints = series.map((d, idx) => ({
      x: padX + idx * xStep,
      y: height - padY - (d.visits / maxVisits) * (height - padY * 2) - 18,
    }));

    const signupPoints = series.map((d, idx) => ({
      x: padX + idx * xStep,
      y: height - padY - (d.signups / maxSignups) * (height - padY * 2) + 8,
    }));

    return {
      visitPath: buildSmoothCurvePath(visitPoints),
      signupPath: buildSmoothCurvePath(signupPoints),
      visitPoints,
      signupPoints,
    };
  }, [stats]);

  const selectedDay = stats?.dailySeries[selectedDayIdx] ?? stats?.dailySeries[stats.dailySeries.length - 1];

  const filteredAccounts = useMemo(() => {
    const list = stats?.recentAccounts ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.displayName.toLowerCase().includes(q) ||
        (a.email || '').toLowerCase().includes(q) ||
        (a.chessComUsername || '').toLowerCase().includes(q) ||
        (a.chessComCountry || '').toLowerCase().includes(q)
    );
  }, [stats, searchQuery]);

  return (
    <div
      className="min-h-screen w-full p-2 sm:p-6 lg:p-10 flex items-start sm:items-center justify-center bg-[#D7D9DE] overflow-x-hidden"
      style={{
        backgroundImage: 'radial-gradient(#BFC3CB 1.4px, transparent 1.4px)',
        backgroundSize: '16px 16px',
      }}
    >
      <div className="w-full max-w-[1220px] min-w-0 rounded-2xl sm:rounded-[32px] bg-[#F5F6F8] border border-white/80 shadow-[0_30px_70px_-15px_rgba(15,23,42,0.22)] p-3 sm:p-6 lg:p-8 space-y-4 sm:space-y-6 text-[#181A1F] overflow-x-hidden">
        {/* Top Floating Navigation Bar */}
        <header className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4">
          <div className="inline-flex items-center gap-2 sm:gap-2.5 bg-white rounded-full pl-2 sm:pl-3 pr-3 sm:pr-4 py-1.5 sm:py-2 shadow-[0_2px_10px_rgba(15,23,42,0.04)] border border-[#EBEDF2] shrink-0">
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#181A1F] text-white flex items-center justify-center">
              <Crown className="w-3.5 h-3.5 text-[#58CC02]" />
            </div>
            <span className="font-display font-black text-xs sm:text-sm tracking-tight text-[#181A1F]">
              LOVE CHESS
            </span>
            <span className="text-[10px] sm:text-[11px] font-bold text-[#64748B] bg-[#F1F5F9] px-1.5 sm:px-2 py-0.5 rounded-full">
              Admin
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 md:order-3">
            <button
              type="button"
              onClick={() => void loadStats()}
              disabled={loading}
              title="Refresh analytics"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white border border-[#E7E9EF] flex items-center justify-center text-[#475569] hover:text-[#181A1F] shadow-2xs cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title="Sign Out"
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white border border-[#E7E9EF] flex items-center justify-center text-[#475569] hover:text-[#EF4444] shadow-2xs cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            <div className="relative flex items-center gap-2 bg-white border border-[#E7E9EF] rounded-full p-1 sm:pl-1.5 sm:pr-3 sm:py-1 shadow-2xs">
              <div className="relative w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-[#1B1D21] to-[#3B4252] text-white flex items-center justify-center text-[11px] sm:text-xs font-black">
                AS
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#22C55E] ring-2 ring-white" />
              </div>
              <div className="hidden sm:block text-left leading-tight">
                <div className="text-[11px] font-bold text-[#181A1F]">{adminProfile.displayName}</div>
                <div className="text-[10px] font-semibold text-[#64748B]">@{adminProfile.chessComUsername}</div>
              </div>
            </div>
          </div>

          <nav
            className="w-full md:w-auto md:order-2 flex items-center gap-1 sm:gap-1.5 bg-white/80 p-1 rounded-full border border-[#E7E9EF] overflow-x-auto no-scrollbar max-w-full flex-nowrap"
            aria-label="Admin Navigation"
          >
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'visitors', label: 'Visitors' },
                { id: 'accounts', label: 'Accounts' },
                { id: 'natasha', label: 'Natasha Manager' },
                { id: 'settings', label: 'Settings' },
              ] as const
            ).map((tab) => {
              const active = subView === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubView(tab.id)}
                  className={`px-3 sm:px-5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1B1D21] text-white shadow-sm'
                      : 'text-[#5A606D] hover:text-[#181A1F] hover:bg-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onBackToStudio}
              className="px-3 sm:px-5 py-1.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap shrink-0 text-[#5A606D] hover:text-[#181A1F] hover:bg-white transition-all cursor-pointer"
            >
              Chess Studio
            </button>
          </nav>
        </header>

        {/* Page Title & Primary Action */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 pt-0.5 sm:pt-1">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-[31px] font-semibold tracking-tight text-[#15171A] leading-tight">
              {subView === 'overview'
                ? 'Platform Overview'
                : subView === 'visitors'
                  ? 'Visitor Traffic Log'
                  : subView === 'accounts'
                    ? 'Signed-Up Accounts'
                    : subView === 'natasha'
                      ? 'Natasha Website Manager'
                      : 'Site Settings'}
            </h1>
            <p className="text-[11.5px] sm:text-xs font-medium text-[#6B7280] mt-0.5">
              {subView === 'natasha'
                ? 'Give Natasha plain-language instructions to update puzzles, music, news, and live chat'
                : 'Real-time website visitors and registered member accounts for LOVE CHESS'}
            </p>
          </div>

          <button
            type="button"
            onClick={onBackToStudio}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 sm:gap-2 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full bg-[#1B1D21] hover:bg-[#2B2E34] text-white text-[11.5px] sm:text-xs font-semibold shadow-sm cursor-pointer transition-colors shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#22C55E]" />
            <span>Open Chess Studio</span>
          </button>
        </div>

        {error && (
          <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs font-semibold text-[#B91C1C]">
            {error}
          </div>
        )}

        {subView === 'overview' && (
          <>
            {/* Row 1: 3 Primary KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-5">
              {/* Card 1: Total Visitors */}
              <div className="bg-white rounded-2xl sm:rounded-[24px] p-4 sm:p-6 border border-[#ECEEF3] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3.5 sm:gap-5 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#16A34A] text-white flex items-center justify-center ring-4 ring-[#DCFCE7] shrink-0">
                      <Eye className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                    </div>
                    <div className="text-sm sm:text-[15px] font-semibold text-[#181A1F] leading-snug">
                      Total
                      <br />
                      Visitors
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubView('visitors')}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F5F6F8] hover:bg-[#ECEEF3] text-[#475569] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    aria-label="Inspect Visitors"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#15171A] tabular-nums">
                    {(stats?.totalVisitors ?? 0).toLocaleString()}
                  </span>
                  <span className="text-xs font-semibold text-[#16A34A]">
                    ↑ {stats?.todayVisitors ?? 0} today
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280]">
                    <Activity className="w-3.5 h-3.5 text-[#16A34A]" />
                    All-time visits
                  </span>
                  <span className="px-3 py-1 rounded-full border border-[#E5E7EB] text-[11px] font-semibold text-[#4B5563]">
                    Live
                  </span>
                </div>
              </div>

              {/* Card 2: Signed-Up Accounts */}
              <div className="bg-white rounded-2xl sm:rounded-[24px] p-4 sm:p-6 border border-[#ECEEF3] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3.5 sm:gap-5 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#2563EB] text-white flex items-center justify-center ring-4 ring-[#DBEAFE] shrink-0">
                      <UserCheck className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                    </div>
                    <div className="text-sm sm:text-[15px] font-semibold text-[#181A1F] leading-snug">
                      Signed-Up
                      <br />
                      Accounts
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubView('accounts')}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F5F6F8] hover:bg-[#ECEEF3] text-[#475569] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    aria-label="Inspect Accounts"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#15171A] tabular-nums">
                    {(stats?.totalSignedUpAccounts ?? 0).toLocaleString()}
                  </span>
                  <span className="text-xs font-semibold text-[#16A34A]">
                    ↑ {stats?.todaySignups ?? 0} today
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280]">
                    <TrendingUp className="w-3.5 h-3.5 text-[#2563EB]" />
                    Registered members
                  </span>
                  <span className="px-3 py-1 rounded-full border border-[#E5E7EB] text-[11px] font-semibold text-[#4B5563]">
                    Accounts
                  </span>
                </div>
              </div>

              {/* Card 3: Unique Visitors */}
              <div className="bg-white rounded-2xl sm:rounded-[24px] p-4 sm:p-6 border border-[#ECEEF3] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-3.5 sm:gap-5 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 sm:gap-3">
                    <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#EC4899] text-white flex items-center justify-center ring-4 ring-[#FCE7F3] shrink-0">
                      <Users className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                    </div>
                    <div className="text-sm sm:text-[15px] font-semibold text-[#181A1F] leading-snug">
                      Unique
                      <br />
                      Visitors
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSubView('visitors')}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#F5F6F8] hover:bg-[#ECEEF3] text-[#475569] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                    aria-label="Inspect Unique Visitors"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-baseline gap-2.5">
                  <span className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#15171A] tabular-nums">
                    {(stats?.uniqueVisitors ?? 0).toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs font-medium text-[#6B7280]">Latest Accounts</span>
                  <div className="flex items-center -space-x-2">
                    <button
                      type="button"
                      onClick={() => setSubView('accounts')}
                      className="w-8 h-8 rounded-full bg-[#F5F6F8] border-2 border-white flex items-center justify-center text-xs font-bold text-[#4B5563] cursor-pointer"
                      title="View all accounts"
                    >
                      +
                    </button>
                    {(stats?.recentAccounts ?? []).slice(0, 3).map((acc) => (
                      <PlayerAvatar
                        key={acc.uid}
                        src={acc.avatarUrl}
                        username={acc.chessComUsername || acc.displayName}
                        alt={acc.displayName}
                        sizeClass="w-8 h-8"
                        roundedClass="rounded-full"
                        borderClass="border-2 border-white"
                        fit="contain"
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Row 2: 3 Analytics Visual Cards */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-5">
              {/* Visual Card 1: Member Engagement & Hatched Blocks */}
              <div className="bg-white rounded-2xl sm:rounded-[24px] p-4 sm:p-6 border border-[#ECEEF3] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-4 sm:gap-5 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] sm:text-[16px] font-semibold text-[#181A1F]">
                      Visitor Engagement
                    </h2>
                    <div className="mt-3 sm:mt-4">
                      <div className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#15171A] tabular-nums">
                        {engagementPct}%
                      </div>
                      <div className="text-[11px] font-medium text-[#6B7280] mt-1">
                        Account sync & puzzle rate
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5 sm:space-y-3 min-w-[104px] sm:min-w-[120px]">
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-md bg-[#EC4899] text-white flex items-center justify-center text-[10px] font-bold">
                        V
                      </span>
                      <div>
                        <div className="text-[10px] text-[#6B7280] font-medium">Today Visits</div>
                        <div className="text-sm font-bold text-[#15171A] tabular-nums">
                          {stats?.todayVisitors ?? 0}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-md bg-[#2563EB] text-white flex items-center justify-center text-[10px] font-bold">
                        U
                      </span>
                      <div>
                        <div className="text-[10px] text-[#6B7280] font-medium">Unique</div>
                        <div className="text-sm font-bold text-[#15171A] tabular-nums">
                          {stats?.uniqueVisitors ?? 0}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-md bg-[#16A34A] text-white flex items-center justify-center text-[10px] font-bold">
                        A
                      </span>
                      <div>
                        <div className="text-[10px] text-[#6B7280] font-medium">Accounts</div>
                        <div className="text-sm font-bold text-[#15171A] tabular-nums">
                          {stats?.totalSignedUpAccounts ?? 0}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Overlapping Hatched Geometric Blocks matching reference */}
                <div className="relative h-[168px] w-full mt-1">
                  {/* Pink Tall Block */}
                  <div
                    className="absolute left-0 bottom-0 w-[44%] h-[164px] rounded-2xl p-2.5 text-white shadow-sm overflow-hidden"
                    style={{
                      background: 'linear-gradient(180deg, #FF3D8B 0%, #FB7185 100%)',
                    }}
                  >
                    <div className="absolute inset-x-0 bottom-0 h-[70%] opacity-85" style={HATCH_STYLE} />
                    <span className="relative z-10 inline-flex px-2.5 py-0.5 rounded-full bg-black/20 text-[11px] font-semibold">
                      {stats?.totalVisitors ?? 0}
                    </span>
                  </div>

                  {/* Blue Overlap Block */}
                  <div
                    className="absolute left-[22%] bottom-0 w-[38%] h-[112px] rounded-2xl p-2.5 text-white shadow-md border-2 border-white overflow-hidden z-10"
                    style={{
                      background: 'linear-gradient(180deg, #1D4ED8 0%, #3B82F6 100%)',
                    }}
                  >
                    <div className="absolute inset-x-0 bottom-0 h-[38%] opacity-85" style={HATCH_STYLE} />
                    <span className="relative z-10 inline-flex px-2.5 py-0.5 rounded-full bg-black/20 text-[11px] font-semibold">
                      {stats?.uniqueVisitors ?? 0}
                    </span>
                  </div>

                  {/* Green Right Block */}
                  <div
                    className="absolute right-0 bottom-0 w-[44%] h-[128px] rounded-2xl p-2.5 text-white shadow-md border-2 border-white overflow-hidden z-20"
                    style={{
                      background: 'linear-gradient(180deg, #15803D 0%, #22C55E 100%)',
                    }}
                  >
                    <div className="absolute inset-x-0 bottom-0 h-[72%] opacity-85" style={HATCH_STYLE} />
                    <span className="relative z-10 inline-flex px-2.5 py-0.5 rounded-full bg-black/20 text-[11px] font-semibold">
                      {stats?.totalSignedUpAccounts ?? 0}
                    </span>
                  </div>
                </div>
              </div>

              {/* Visual Card 2: Account Activity Ring */}
              <div className="bg-white rounded-2xl sm:rounded-[24px] p-4 sm:p-6 border border-[#ECEEF3] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-4 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold text-[#181A1F]">Member Status</h2>
                  <div className="inline-flex items-center rounded-full bg-[#F3F4F6] p-0.5">
                    <button
                      type="button"
                      onClick={() => setMetricMode('count')}
                      className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center cursor-pointer transition-colors ${
                        metricMode === 'count' ? 'bg-white text-[#181A1F] shadow-2xs' : 'text-[#6B7280]'
                      }`}
                    >
                      Σ
                    </button>
                    <button
                      type="button"
                      onClick={() => setMetricMode('percent')}
                      className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center cursor-pointer transition-colors ${
                        metricMode === 'percent' ? 'bg-white text-[#181A1F] shadow-2xs' : 'text-[#6B7280]'
                      }`}
                    >
                      %
                    </button>
                  </div>
                </div>

                {/* Multi-Segment Donut Ring */}
                <div className="relative flex items-center justify-center py-1">
                  <svg viewBox="0 0 140 140" className="w-[150px] h-[150px]">
                    <circle
                      cx="70"
                      cy="70"
                      r="54"
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="9"
                    />
                    {/* Pink Arc (Chess.com Synced) */}
                    <circle
                      cx="70"
                      cy="70"
                      r="54"
                      fill="none"
                      stroke="#FF4D8D"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={`${statusBreakdown.pinkLen} ${statusBreakdown.circ}`}
                      transform="rotate(-85 70 70)"
                    />
                    {/* Blue Arc (Joined Today) */}
                    <circle
                      cx="70"
                      cy="70"
                      r="54"
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={`${statusBreakdown.blueLen} ${statusBreakdown.circ}`}
                      transform="rotate(42 70 70)"
                    />
                    {/* Green Arc (Puzzle Solvers) */}
                    <circle
                      cx="70"
                      cy="70"
                      r="54"
                      fill="none"
                      stroke="#22C55E"
                      strokeWidth="9"
                      strokeLinecap="round"
                      strokeDasharray={`${statusBreakdown.greenLen} ${statusBreakdown.circ}`}
                      transform="rotate(175 70 70)"
                    />
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-semibold tracking-tight text-[#15171A] tabular-nums">
                      {statusBreakdown.totalAccounts}
                    </span>
                    <span className="text-[11px] font-medium text-[#6B7280]">accounts</span>
                  </div>

                  <div className="absolute left-3 top-7 bg-white border border-[#E5E7EB] rounded-full px-2.5 py-0.5 text-[10px] font-semibold text-[#15171A] shadow-xs inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                    <span>
                      {statusBreakdown.solvers} ({statusBreakdown.solversPct}%)
                    </span>
                  </div>
                </div>

                {/* 3 Diagonal-Striped Progress Bars */}
                <div className="space-y-3">
                  {[
                    {
                      label: 'Puzzle Solvers',
                      value: statusBreakdown.solvers,
                      pct: statusBreakdown.solversPct,
                      color: 'linear-gradient(90deg, #16A34A, #22C55E)',
                    },
                    {
                      label: 'Chess.com Synced',
                      value: statusBreakdown.synced,
                      pct: statusBreakdown.syncedPct,
                      color: 'linear-gradient(90deg, #EC4899, #FB7185)',
                    },
                    {
                      label: 'Joined Today',
                      value: statusBreakdown.joinedToday,
                      pct: statusBreakdown.todayPct,
                      color: 'linear-gradient(90deg, #2563EB, #60A5FA)',
                    },
                  ].map((bar) => (
                    <div key={bar.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-[#6B7280]">{bar.label}</span>
                        <span className="font-semibold text-[#181A1F] tabular-nums">
                          {metricMode === 'count'
                            ? `${bar.value}/${statusBreakdown.totalAccounts}`
                            : `${bar.pct}%`}
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.max(8, bar.pct)}%`,
                            backgroundImage: `${HATCH_STYLE.backgroundImage}, ${bar.color}`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Visual Card 3: Traffic & Signups Trend */}
              <div className="bg-white rounded-2xl sm:rounded-[24px] p-4 sm:p-6 border border-[#ECEEF3] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] flex flex-col justify-between gap-4 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold text-[#181A1F]">Traffic Trend</h2>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#E5E7EB] text-[11px] font-semibold text-[#374151]">
                    <Calendar className="w-3 h-3 text-[#6B7280]" />
                    Daily
                    <ChevronDown className="w-3 h-3 text-[#6B7280]" />
                  </span>
                </div>

                <div className="rounded-2xl bg-[#F7F8FA] p-3.5 space-y-3">
                  <div className="flex items-center justify-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1B1D21] text-white text-[11px] font-semibold tabular-nums">
                      <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
                      {selectedDay?.visits ?? 0} visits
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#E5E7EB] text-[#181A1F] text-[11px] font-semibold tabular-nums">
                      <span className="w-2 h-2 rounded-full bg-[#EC4899]" />
                      {selectedDay?.signups ?? 0} signups
                    </span>
                  </div>

                  {/* Dual Smooth SVG Line Chart */}
                  <div className="w-full h-[112px]">
                    <svg viewBox="0 0 320 112" className="w-full h-full overflow-visible">
                      {chartGeometry.visitPoints[selectedDayIdx] && (
                        <line
                          x1={chartGeometry.visitPoints[selectedDayIdx].x}
                          y1={8}
                          x2={chartGeometry.visitPoints[selectedDayIdx].x}
                          y2={106}
                          stroke="#D1D5DB"
                          strokeWidth="1.2"
                          strokeDasharray="3 3"
                        />
                      )}
                      {chartGeometry.visitPath && (
                        <path
                          d={chartGeometry.visitPath}
                          fill="none"
                          stroke="#2563EB"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                      )}
                      {chartGeometry.signupPath && (
                        <path
                          d={chartGeometry.signupPath}
                          fill="none"
                          stroke="#EC4899"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                      )}
                      {chartGeometry.visitPoints[selectedDayIdx] && (
                        <circle
                          cx={chartGeometry.visitPoints[selectedDayIdx].x}
                          cy={chartGeometry.visitPoints[selectedDayIdx].y}
                          r="4.5"
                          fill="#2563EB"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                      )}
                      {chartGeometry.signupPoints[selectedDayIdx] && (
                        <circle
                          cx={chartGeometry.signupPoints[selectedDayIdx].x}
                          cy={chartGeometry.signupPoints[selectedDayIdx].y}
                          r="4.5"
                          fill="#EC4899"
                          stroke="#FFFFFF"
                          strokeWidth="2"
                        />
                      )}
                    </svg>
                  </div>

                  {/* Day Selector Strip */}
                  <div className="grid grid-cols-7 gap-1 pt-1">
                    {(stats?.dailySeries ?? []).map((day, idx) => {
                      const active = idx === selectedDayIdx;
                      return (
                        <button
                          key={day.date}
                          type="button"
                          onClick={() => setSelectedDayIdx(idx)}
                          className={`py-1 rounded-full text-[10px] font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'bg-white border border-[#181A1F] text-[#181A1F] shadow-2xs'
                              : 'text-[#6B7280] hover:text-[#181A1F]'
                          }`}
                        >
                          {day.dayLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <div className="text-[11px] font-medium text-[#6B7280]">Total visitors</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-2xl font-semibold text-[#15171A] tabular-nums">
                        {stats?.totalVisitors ?? 0}
                      </span>
                      <span className="text-[11px] font-semibold text-[#16A34A]">
                        ↑ {stats?.todayVisitors ?? 0}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-[#6B7280]">Puzzles solved</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-2xl font-semibold text-[#15171A] tabular-nums">
                        {stats?.totalPuzzlesSolved ?? 0}
                      </span>
                      <span className="text-[11px] font-semibold text-[#2563EB]">
                        all users
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {subView === 'visitors' && (
          <div className="bg-white rounded-2xl sm:rounded-[24px] p-3.5 sm:p-6 border border-[#ECEEF3] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] space-y-4 sm:space-y-5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-[#181A1F]">7-Day Visitor & Signup Log</h2>
                <p className="text-[11.5px] sm:text-xs text-[#6B7280]">
                  Total Visits: {stats?.totalVisitors ?? 0} • Unique Visitors: {stats?.uniqueVisitors ?? 0}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSubView('overview')}
                className="px-3.5 sm:px-4 py-1.5 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-xs font-semibold text-[#181A1F] cursor-pointer"
              >
                Back to Overview
              </button>
            </div>

            <div className="overflow-x-auto -mx-1 px-1">
              <table className="w-full min-w-[360px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E7EB] text-[#6B7280]">
                    <th className="py-2.5 pr-4 font-semibold">Date</th>
                    <th className="py-2.5 pr-4 font-semibold">Day</th>
                    <th className="py-2.5 pr-4 font-semibold text-right">Site Visits</th>
                    <th className="py-2.5 font-semibold text-right">New Accounts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {(stats?.dailySeries ?? []).map((row) => (
                    <tr key={row.date} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 pr-4 font-mono font-semibold text-[#181A1F] whitespace-nowrap">{row.date}</td>
                      <td className="py-3 pr-4 font-medium text-[#4B5563] whitespace-nowrap">{row.dayLabel}</td>
                      <td className="py-3 pr-4 text-right font-semibold text-[#2563EB] tabular-nums">
                        {row.visits}
                      </td>
                      <td className="py-3 text-right font-semibold text-[#16A34A] tabular-nums">
                        {row.signups}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subView === 'accounts' && (
          <div className="bg-white rounded-2xl sm:rounded-[24px] p-3.5 sm:p-6 border border-[#ECEEF3] shadow-[0_10px_28px_-14px_rgba(15,23,42,0.08)] space-y-4 sm:space-y-5 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-[#181A1F]">
                  Registered Accounts ({stats?.totalSignedUpAccounts ?? 0})
                </h2>
                <p className="text-[11.5px] sm:text-xs text-[#6B7280]">
                  Member accounts signed up with Chess.com ID sync
                </p>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search member..."
                  className="flex-1 sm:flex-none min-w-0 px-3.5 py-1.5 rounded-full bg-[#F5F6F8] border border-[#E5E7EB] text-xs font-medium text-[#181A1F] focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setSubView('overview')}
                  className="px-3.5 sm:px-4 py-1.5 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-xs font-semibold text-[#181A1F] cursor-pointer shrink-0"
                >
                  Overview
                </button>
              </div>
            </div>

            {filteredAccounts.length === 0 ? (
              <div className="py-10 text-center text-xs font-medium text-[#6B7280]">
                No signed-up accounts match your search yet.
              </div>
            ) : (
              <div className="overflow-x-auto -mx-1 px-1">
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5E7EB] text-[#6B7280]">
                      <th className="py-2.5 pr-4 font-semibold">Player</th>
                      <th className="py-2.5 pr-4 font-semibold">Email</th>
                      <th className="py-2.5 pr-4 font-semibold">Chess.com Check</th>
                      <th className="py-2.5 pr-4 font-semibold">Country</th>
                      <th className="py-2.5 pr-4 font-semibold text-right">Rapid</th>
                      <th className="py-2.5 pr-4 font-semibold text-right">Puzzles</th>
                      <th className="py-2.5 font-semibold text-right">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {filteredAccounts.map((acc) => (
                      <tr key={acc.uid} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar
                              src={acc.avatarUrl}
                              username={acc.chessComUsername || acc.displayName}
                              alt={acc.displayName}
                              sizeClass="w-7 h-7"
                              roundedClass="rounded-full"
                              borderClass="border border-[#E5E7EB]"
                              fit="contain"
                            />
                            <span className="font-semibold text-[#181A1F]">{acc.displayName}</span>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-[#334155]">
                          <span>{acc.email || '—'}</span>
                        </td>
                        <td className="py-3 pr-4 font-mono font-semibold text-[#2563EB]">
                          {acc.chessComUsername ? `@${acc.chessComUsername}` : '—'}
                        </td>
                        <td className="py-3 pr-4 text-[#4B5563]">{acc.chessComCountry || '—'}</td>
                        <td className="py-3 pr-4 text-right font-semibold text-[#181A1F] tabular-nums">
                          {acc.ratings?.rapid ?? '—'}
                        </td>
                        <td className="py-3 pr-4 text-right font-semibold text-[#16A34A] tabular-nums">
                          {acc.puzzleSolvedCount ?? 0}
                        </td>
                        <td className="py-3 text-right text-[#6B7280] font-mono">
                          {typeof acc.createdAt === 'string'
                            ? acc.createdAt.slice(0, 10)
                            : acc.syncedAt.slice(0, 10)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Natasha Website Manager Tab (Admin Only) */}
        {subView === 'natasha' && (
          <NatashaManagerPanel
            siteSettings={siteSettings}
            onSiteSettingsUpdated={setSiteSettings}
          />
        )}

        {/* Settings Tab: Store Links & Default Start Music */}
        {subView === 'settings' && (
          <form onSubmit={(e) => void handleSaveSiteSettings(e)} className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-6">
              {/* Platform Store Release Links */}
              <div className="rounded-2xl sm:rounded-[26px] bg-white border border-[#ECEEF2] p-3.5 sm:p-6 space-y-4 sm:space-y-5 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] min-w-0">
                <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#EEF2FF] text-[#2563EB] flex items-center justify-center shrink-0">
                      <Link2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-display font-extrabold text-[#181A1F]">
                        App Store Release Links
                      </h2>
                      <p className="text-xs font-medium text-[#64748B]">
                        Adding a link removes &ldquo;Link will be assigned soon&rdquo; on the Home screen.
                      </p>
                    </div>
                  </div>
                </div>

                {(
                  [
                    {
                      key: 'android',
                      label: 'Get for Android',
                      placeholder: 'https://play.google.com/store/apps/details?id=...',
                    },
                    {
                      key: 'microsoft',
                      label: 'Get on Microsoft Store',
                      placeholder: 'https://apps.microsoft.com/detail/...',
                    },
                    {
                      key: 'macos',
                      label: 'Get for macOS',
                      placeholder: 'https://apps.apple.com/app/...',
                    },
                  ] as const
                ).map((field) => {
                  const val = siteSettings.storeLinks[field.key];
                  const isLive = Boolean(val.trim());
                  return (
                    <div key={field.key} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`admin-link-${field.key}`}
                          className="text-xs font-bold text-[#181A1F]"
                        >
                          {field.label}
                        </label>
                        <span
                          className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                            isLive
                              ? 'bg-[#DCFCE7] text-[#15803D]'
                              : 'bg-[#F1F5F9] text-[#64748B]'
                          }`}
                        >
                          {isLive ? 'Live' : 'Unassigned'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          id={`admin-link-${field.key}`}
                          type="url"
                          value={val}
                          onChange={(e) =>
                            setSiteSettings((prev) => ({
                              ...prev,
                              storeLinks: {
                                ...prev.storeLinks,
                                [field.key]: e.target.value,
                              },
                            }))
                          }
                          placeholder={field.placeholder}
                          className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-medium text-[#181A1F] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#2563EB]"
                        />
                        {isLive && (
                          <button
                            type="button"
                            onClick={() =>
                              setSiteSettings((prev) => ({
                                ...prev,
                                storeLinks: {
                                  ...prev.storeLinks,
                                  [field.key]: '',
                                },
                              }))
                            }
                            className="px-3 py-2.5 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[11px] font-bold text-[#475569] cursor-pointer shrink-0"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Default Start Music Choice */}
              <div className="rounded-2xl sm:rounded-[26px] bg-white border border-[#ECEEF2] p-3.5 sm:p-6 space-y-4 sm:space-y-5 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] flex flex-col min-w-0">
                <div className="flex items-center gap-3 border-b border-[#F1F5F9] pb-4">
                  <div className="w-10 h-10 rounded-2xl bg-[#ECFDF5] text-[#059669] flex items-center justify-center shrink-0">
                    <Music className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-display font-extrabold text-[#181A1F]">
                      Start Music Choice
                    </h2>
                    <p className="text-xs font-medium text-[#64748B]">
                      Choose the default track selected when the floating player opens.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="admin-default-music"
                    className="block text-xs font-bold text-[#181A1F]"
                  >
                    Default Starting Track
                  </label>
                  <select
                    id="admin-default-music"
                    value={siteSettings.defaultMusicTrackId}
                    onChange={(e) =>
                      setSiteSettings((prev) => ({
                        ...prev,
                        defaultMusicTrackId: e.target.value,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#181A1F] focus:outline-none focus:border-[#059669] cursor-pointer"
                  >
                    {CURATED_MUSIC_PRESETS.map((track) => (
                      <option key={track.id} value={track.id}>
                        {track.title} — {track.author}
                      </option>
                    ))}
                  </select>
                </div>

                {(() => {
                  const chosen =
                    CURATED_MUSIC_PRESETS.find((t) => t.id === siteSettings.defaultMusicTrackId) ??
                    CURATED_MUSIC_PRESETS[0];
                  return (
                    <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 flex items-center gap-3.5">
                      <img
                        src={chosen.thumbnail}
                        alt={chosen.title}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 rounded-xl object-cover border border-[#E2E8F0] shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-bold text-[#181A1F] truncate">
                          {chosen.title}
                        </div>
                        <div className="text-[11px] font-medium text-[#64748B] truncate">
                          {chosen.author} · {chosen.duration || 'Stream'}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="mt-auto pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9]">
                  <span className="text-[11px] font-medium text-[#64748B]">
                    {siteSettings.updatedAt
                      ? `Last saved ${new Date(siteSettings.updatedAt).toLocaleString()}`
                      : 'Not customized yet'}
                  </span>

                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1B1D21] hover:bg-[#0F172A] disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingSettings ? 'Saving...' : 'Save Settings'}</span>
                  </button>
                </div>
              </div>
            </div>

            {settingsMsg && (
              <div
                role="status"
                className={`rounded-2xl px-4 py-3 text-xs font-bold flex items-center gap-2 border ${
                  settingsMsg.kind === 'ok'
                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                {settingsMsg.kind === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                <span>{settingsMsg.text}</span>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
