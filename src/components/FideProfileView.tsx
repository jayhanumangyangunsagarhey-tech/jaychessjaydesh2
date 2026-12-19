import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Award,
  Calendar,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Globe,
  RefreshCw,
  Search,
  Sparkles,
  Square as StopIcon,
  TrendingUp,
  User,
  Volume2,
} from 'lucide-react';
import {
  FideCoachMarkAnalysis,
  FidePlayerRecord,
  FideProfileResponse,
  FideRatingPoint,
  buildCoachMarkFideAnalysis,
  fetchFideProfileAndGames,
  searchFideProfiles,
} from '../services/fideApi';
import { isSpeechSupported, speakAsMark, stopMarkVoice } from '../utils/coachMarkVoice';
import {
  DURATION_FAST,
  DURATION_PANEL,
  EASE_OUT_CRISP,
  SPRING_CRISP,
  useDebouncedValue,
} from '../lib/motionTokens';

interface FideProfileViewProps {
  connectedUsername?: string;
  onReviewPgn: (pgn: string, autoFlipUsername?: string) => void;
}

const COACH_MARK_AVATAR = '/src/assets/images/coach_mark_avatar_1797335697439.jpg';

const FEATURED_FIDE_PRESETS = [
  {
    label: 'Magnus Carlsen (NOR)',
    name: 'Magnus Carlsen',
    country: 'Norway',
    dob: '1990-11-30',
    chessComHandle: 'MagnusCarlsen',
  },
  {
    label: 'Gukesh D (IND)',
    name: 'Gukesh D',
    country: 'India',
    dob: '2006-05-29',
    chessComHandle: 'GukeshDommaraju',
  },
  {
    label: 'Hikaru Nakamura (USA)',
    name: 'Hikaru Nakamura',
    country: 'United States',
    dob: '1987-12-09',
    chessComHandle: 'Hikaru',
  },
  {
    label: 'Fabiano Caruana (USA)',
    name: 'Fabiano Caruana',
    country: 'United States',
    dob: '1992-07-30',
    chessComHandle: 'FabianoCaruana',
  },
];

const COUNTRY_SUGGESTIONS = [
  'India',
  'Norway',
  'Nepal',
  'United States',
  'China',
  'Uzbekistan',
  'France',
  'Germany',
  'Spain',
  'Netherlands',
  'Poland',
  'Armenia',
  'Azerbaijan',
  'England',
  'Ukraine',
  'Romania',
  'Hungary',
  'Canada',
  'Australia',
  'Philippines',
  'Bangladesh',
  'Brazil',
];

function renderBoldText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((p, idx) =>
    p.startsWith('**') && p.endsWith('**') ? (
      <strong key={idx} className="text-[#1CB0F6] font-extrabold">
        {p.slice(2, -2)}
      </strong>
    ) : (
      <React.Fragment key={idx}>{p}</React.Fragment>
    )
  );
}

const FideRatingSparkChart: React.FC<{
  points: FideRatingPoint[];
  accentColor: string;
}> = ({ points, accentColor }) => {
  if (points.length < 2) {
    return (
      <div className="h-36 flex items-center justify-center text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
        Not enough historical rating lists recorded for this category.
      </div>
    );
  }

  const sliced = points.slice(-36);
  const vals = sliced.map((p) => p.rating);
  const minVal = Math.min(...vals) - 20;
  const maxVal = Math.max(...vals) + 20;
  const span = Math.max(40, maxVal - minVal);
  const width = 520;
  const height = 140;
  const padX = 12;
  const padY = 14;

  const coords = sliced.map((pt, i) => {
    const x = padX + (i / (sliced.length - 1)) * (width - padX * 2);
    const y = padY + (1 - (pt.rating - minVal) / span) * (height - padY * 2);
    return { x, y, ...pt };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height - padY} L ${coords[0].x.toFixed(1)} ${height - padY} Z`;

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
        <defs>
          <linearGradient id="fide-chart-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.32" />
            <stop offset="100%" stopColor={accentColor} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill="url(#fide-chart-grad)" />
        <path d={linePath} fill="none" stroke={accentColor} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle
          cx={coords[coords.length - 1].x}
          cy={coords[coords.length - 1].y}
          r="5"
          fill={accentColor}
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      </svg>
      <div className="flex items-center justify-between text-[11px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8]">
        <span>
          {sliced[0].date} ({sliced[0].rating})
        </span>
        <span>
          Latest {sliced[sliced.length - 1].date} ({sliced[sliced.length - 1].rating})
        </span>
      </div>
    </div>
  );
};

export const FideProfileView: React.FC<FideProfileViewProps> = ({
  connectedUsername,
  onReviewPgn,
}) => {
  const [nameInput, setNameInput] = useState('Magnus Carlsen');
  const [countryInput, setCountryInput] = useState('Norway');
  const [dobInput, setDobInput] = useState('1990-11-30');
  const [chessComHandleInput, setChessComHandleInput] = useState('MagnusCarlsen');

  const [candidates, setCandidates] = useState<FidePlayerRecord[]>([]);
  const [candidateFilter, setCandidateFilter] = useState('');
  const debouncedCandidateFilter = useDebouncedValue(candidateFilter, 180);
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [bundle, setBundle] = useState<FideProfileResponse | null>(null);
  const [chartTab, setChartTab] = useState<'standard' | 'rapid' | 'blitz'>('standard');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const loadFideProfileById = async (fideId: number, linkedHandle?: string) => {
    setLoading(true);
    setError(null);
    stopMarkVoice();
    setIsSpeaking(false);
    setLoadingStep(`Fetching FIDE ratings & public games for FIDE ID #${fideId}...`);
    try {
      const data = await fetchFideProfileAndGames(fideId, linkedHandle);
      setBundle(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load FIDE profile.');
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  const handleSearch = async (
    overrides?: {
      name: string;
      country: string;
      dob: string;
      chessComHandle?: string;
    }
  ) => {
    const queryName = (overrides?.name ?? nameInput).trim();
    const queryCountry = (overrides?.country ?? countryInput).trim();
    const queryDob = (overrides?.dob ?? dobInput).trim();
    const linkedHandle = (overrides?.chessComHandle ?? chessComHandleInput).trim();

    if (!queryName) {
      setError('Enter your FIDE profile name first.');
      return;
    }

    setLoading(true);
    setError(null);
    stopMarkVoice();
    setIsSpeaking(false);
    setLoadingStep('Searching official FIDE registry by name, federation & birth year...');

    try {
      const searchRes = await searchFideProfiles({
        name: queryName,
        country: queryCountry,
        dob: queryDob,
      });
      setCandidates(searchRes.candidates);
      setCandidateFilter('');
      setShowAllCandidates(false);
      if (!searchRes.matched) {
        setBundle(null);
        setError(
          `No FIDE profile found matching "${queryName}"${queryCountry ? ` (${queryCountry})` : ''}. Try adjusting spelling or leaving DOB blank.`
        );
        return;
      }

      setLoadingStep(
        `Matched ${searchRes.matched.name} (#${searchRes.matched.id}) · Loading FIDE ratings & games...`
      );
      const profileData = await fetchFideProfileAndGames(
        searchRes.matched.id,
        linkedHandle
      );
      setBundle(profileData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'FIDE search failed.');
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  useEffect(() => {
    void handleSearch({
      name: 'Magnus Carlsen',
      country: 'Norway',
      dob: '1990-11-30',
      chessComHandle: 'MagnusCarlsen',
    });
    return () => {
      stopMarkVoice();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const analysis: FideCoachMarkAnalysis | null = useMemo(() => {
    if (!bundle) return null;
    return buildCoachMarkFideAnalysis(bundle, chessComHandleInput);
  }, [bundle, chessComHandleInput]);

  const activeSeries = useMemo(() => {
    if (!bundle) return [];
    return bundle.ratingHistory[chartTab] || [];
  }, [bundle, chartTab]);

  const handleSpeakAnalysis = () => {
    if (!bundle || !analysis || !isSpeechSupported()) return;
    if (isSpeaking) {
      stopMarkVoice();
      setIsSpeaking(false);
      return;
    }
    const cleanScript = analysis.coachNarrative.replace(/\*\*/g, '');
    speakAsMark(
      `Here is your FIDE Profile Chess breakdown for ${bundle.profile.name}. ${cleanScript} ${analysis.actionableTips[2] || ''}`,
      {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      }
    );
  };

  return (
    <div className="max-w-6xl mx-auto w-full space-y-5 min-w-0">
      {/* Header + FIDE Lookup Search Card */}
      <div className="duo-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#E8EDF2] dark:border-[#2A3F4B] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#FFF4E0] dark:bg-[#FFC800]/15 border-2 border-[#FFC800]/55 flex items-center justify-center text-[#D97706] dark:text-[#FFC800] shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-display font-extrabold text-[#1E293B] dark:text-white leading-tight">
                FIDE Profile Chess Analyzer
              </h1>
              <p className="text-xs sm:text-sm font-bold text-[#64748B] dark:text-[#94A3B8]">
                Search by FIDE name, country &amp; date of birth — inspect live FIDE ratings &amp; let Coach Mark analyze available games
              </p>
            </div>
          </div>
        </div>

        {/* Search Form: Name, Country, Date of Birth, Optional Chess.com Handle */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSearch();
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <label className="block space-y-1">
            <span className="text-[11px] font-display font-extrabold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-[#1CB0F6]" />
              <span>FIDE Player Name *</span>
            </span>
            <input
              type="text"
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g. Magnus Carlsen"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-sm font-bold text-[#1E293B] dark:text-white focus:outline-none focus:border-[#1CB0F6]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-display font-extrabold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
              <Globe className="w-3.5 h-3.5 text-[#58CC02]" />
              <span>Country / Federation</span>
            </span>
            <input
              type="text"
              list="fide-country-suggestions"
              value={countryInput}
              onChange={(e) => setCountryInput(e.target.value)}
              placeholder="e.g. Norway, India, Nepal, USA"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-sm font-bold text-[#1E293B] dark:text-white focus:outline-none focus:border-[#1CB0F6]"
            />
            <datalist id="fide-country-suggestions">
              {COUNTRY_SUGGESTIONS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-display font-extrabold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-[#7C4DFF]" />
              <span>Date of Birth</span>
            </span>
            <input
              type="date"
              value={dobInput}
              onChange={(e) => setDobInput(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-sm font-bold text-[#1E293B] dark:text-white focus:outline-none focus:border-[#1CB0F6]"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[11px] font-display font-extrabold text-[#64748B] dark:text-[#94A3B8] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#FFC800]" />
              <span>Linked Chess.com ID (Optional)</span>
            </span>
            <div className="flex gap-2">
              <input
                type="text"
                value={chessComHandleInput}
                onChange={(e) => setChessComHandleInput(e.target.value)}
                placeholder={connectedUsername || 'Extra online games'}
                className="flex-1 min-w-0 min-h-[44px] px-3 py-2 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border-2 border-[#DCE2E8] dark:border-[#2A3F4B] text-sm font-bold text-[#1E293B] dark:text-white focus:outline-none focus:border-[#1CB0F6]"
              />
              <button
                type="submit"
                disabled={loading}
                className="duo-btn duo-btn-emerald min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-display font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Search className="w-4 h-4 shrink-0" />
                <span>{loading ? 'Finding...' : 'Find'}</span>
              </button>
            </div>
          </label>
        </form>

        {/* Quick Preset Chips */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-display font-extrabold text-[#64748B] dark:text-[#94A3B8]">
            Featured FIDE Players:
          </span>
          {FEATURED_FIDE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={loading}
              onClick={() => {
                setNameInput(preset.name);
                setCountryInput(preset.country);
                setDobInput(preset.dob);
                setChessComHandleInput(preset.chessComHandle);
                void handleSearch(preset);
              }}
              className="px-3 py-1 rounded-xl bg-[#F4F6F8] dark:bg-[#131F24] border border-[#DCE2E8] dark:border-[#2A3F4B] hover:border-[#1CB0F6] text-[#1E293B] dark:text-[#E2E8F0] font-display font-bold cursor-pointer transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {loading && loadingStep && (
          <div className="duo-card-inset px-4 py-3 flex items-center gap-2.5 text-xs font-bold text-[#1CB0F6]">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            <span>{loadingStep}</span>
          </div>
        )}

        {error && (
          <div className="rounded-xl bg-[#FFECEC] dark:bg-[#FF4B4B]/15 border-2 border-[#FFA6A6] dark:border-[#FF4B4B]/45 px-4 py-3 text-xs font-bold text-[#C41C1C] dark:text-[#FCA5A5]">
            {error}
          </div>
        )}
      </div>

      {/* Master-Detail Matching FIDE Profiles Selector */}
      {candidates.length > 1 && (() => {
        const COLLAPSE_LIMIT = 6;
        const normalizedFilter = debouncedCandidateFilter.trim().toLowerCase();
        const filteredCandidates = normalizedFilter
          ? candidates.filter(
              (c) =>
                c.name.toLowerCase().includes(normalizedFilter) ||
                (c.federation || '').toLowerCase().includes(normalizedFilter) ||
                (c.title || '').toLowerCase().includes(normalizedFilter) ||
                String(c.year || '').includes(normalizedFilter)
            )
          : candidates;
        const hasOverflow = filteredCandidates.length > COLLAPSE_LIMIT;
        const visibleCandidates =
          hasOverflow && !showAllCandidates
            ? filteredCandidates.slice(0, COLLAPSE_LIMIT)
            : filteredCandidates;
        const hiddenCount = filteredCandidates.length - COLLAPSE_LIMIT;

        return (
          <section
            aria-label={`Matching FIDE Profiles (${candidates.length})`}
            className="rounded-2xl bg-white dark:bg-[#202327] border border-[#E2E8F0] dark:border-[#33363B] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h2 className="text-[13px] font-semibold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] tabular-nums">
                Matching FIDE Profiles ({filteredCandidates.length}
                {normalizedFilter ? ` of ${candidates.length}` : ''})
              </h2>
              <div className="flex items-center gap-2.5">
                {candidates.length > COLLAPSE_LIMIT && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={candidateFilter}
                      onChange={(e) => setCandidateFilter(e.target.value)}
                      placeholder="Filter matches..."
                      aria-label="Filter matching FIDE profiles"
                      className="h-7 w-36 sm:w-44 pl-7 pr-2.5 rounded-lg bg-[#F8FAFC] dark:bg-[#191C20] border border-[#E2E8F0] dark:border-[#2E3238] text-[12px] font-medium text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#10B981]/60"
                    />
                  </div>
                )}
                <span className="text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap shrink-0">
                  Select to preview
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {visibleCandidates.map((cand) => {
                const active = bundle?.profile.id === cand.id;
                return (
                  <button
                    key={cand.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void loadFideProfileById(cand.id, chessComHandleInput)}
                    className={`group flex items-center justify-between gap-3 w-full min-w-0 px-3 py-2.5 rounded-xl border text-left cursor-pointer transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.99] focus:outline-none focus-visible:outline-1 focus-visible:outline-offset-1 focus-visible:outline-emerald-500/45 ${
                      active
                        ? 'bg-[rgba(16,185,129,0.08)] dark:bg-[rgba(16,185,129,0.14)] border-[#10B981]/40 dark:border-[#10B981]/45'
                        : 'bg-[#F8FAFC] dark:bg-[#191C20] border-[#E2E8F0] dark:border-[#2E3238] hover:bg-white dark:hover:bg-[#25292E] hover:border-[#CBD5E1] dark:hover:border-[#475569]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {cand.title && (
                          <span
                            className={`px-1.5 py-[1px] rounded-[5px] text-[10px] font-mono font-semibold leading-[14px] shrink-0 ${
                              active
                                ? 'bg-[#10B981]/12 text-[#047857] dark:text-[#6EE7B7]'
                                : 'bg-[#EEF2F6] dark:bg-[#2A2F36] text-[#475569] dark:text-[#CBD5E1]'
                            }`}
                          >
                            {cand.title}
                          </span>
                        )}
                        <span className="truncate text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] leading-tight whitespace-nowrap">
                          {cand.name}
                        </span>
                      </div>
                      <div className="text-[11.5px] font-medium text-[#64748B] dark:text-[#94A3B8] leading-tight truncate tabular-nums">
                        {cand.federation || 'INT'} · {cand.year || '—'}
                      </div>
                    </div>

                    <div className="shrink-0 text-right pl-2">
                      <div
                        className={`text-[13px] font-mono font-semibold leading-tight tabular-nums ${
                          active
                            ? 'text-[#059669] dark:text-[#34D399]'
                            : 'text-[#0F172A] dark:text-[#E2E8F0]'
                        }`}
                      >
                        {cand.standard ?? 'NR'}
                      </div>
                      <div className="text-[10px] font-medium text-[#94A3B8] dark:text-[#64748B] leading-tight">
                        Std
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {hasOverflow && (
              <div className="flex justify-center pt-0.5">
                <button
                  type="button"
                  aria-expanded={showAllCandidates}
                  onClick={() => setShowAllCandidates((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[12px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#2A2E33] transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:outline-1 focus-visible:outline-emerald-500/45"
                >
                  <span>
                    {showAllCandidates ? 'Show fewer' : `+${hiddenCount} more`}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      showAllCandidates ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>
            )}
          </section>
        );
      })()}

      {/* Main FIDE Profile & Coach Mark Analysis View */}
      <AnimatePresence mode="wait">
      {bundle && analysis && (
        <motion.div
          key={bundle.profile.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: DURATION_PANEL, ease: EASE_OUT_CRISP }}
          className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-5 items-start"
        >
          {/* Left Column: FIDE Player Identity, Ratings Preview Cards & History Chart */}
          <div className="space-y-5 min-w-0">
            <div className="duo-card p-5 space-y-5">
              <div className="flex items-center gap-4">
                {bundle.profile.photo?.medium || bundle.profile.photo?.small ? (
                  <img
                    src={bundle.profile.photo.medium || bundle.profile.photo.small}
                    alt={bundle.profile.name}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#FFC800] shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-[#131F24] border-2 border-[#2A3F4B] flex items-center justify-center text-[#FFC800] shrink-0">
                    <Award className="w-8 h-8" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {bundle.profile.title && (
                      <span className="px-2 py-0.5 rounded-lg bg-[#FFC800]/20 border border-[#FFC800]/50 text-xs font-mono font-black text-[#D97706] dark:text-[#FFC800]">
                        {bundle.profile.title}
                      </span>
                    )}
                    <h2 className="text-xl sm:text-2xl font-display font-black text-[#1E293B] dark:text-white truncate">
                      {bundle.profile.name}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-[#64748B] dark:text-[#94A3B8]">
                    <span>FIDE ID #{bundle.profile.id}</span>
                    {bundle.profile.federation && (
                      <span>Fed: {bundle.profile.federation}</span>
                    )}
                    {bundle.profile.year && (
                      <span>Birth Year: {bundle.profile.year}</span>
                    )}
                    {bundle.profile.inactive && (
                      <span className="text-[#FF9600]">Inactive List</span>
                    )}
                  </div>

                  <a
                    href={`https://ratings.fide.com/profile/${bundle.profile.id}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-display font-extrabold text-[#1CB0F6] hover:underline pt-0.5"
                  >
                    <span>Official FIDE Card</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Official FIDE Standard / Rapid / Blitz Rating Preview */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    label: 'Standard',
                    rating: bundle.profile.standard,
                    peak: analysis.peakStandard,
                    color: 'text-[#58CC02]',
                    border: 'border-[#58CC02]/45',
                  },
                  {
                    label: 'Rapid',
                    rating: bundle.profile.rapid,
                    peak: analysis.peakRapid,
                    color: 'text-[#1CB0F6]',
                    border: 'border-[#1CB0F6]/45',
                  },
                  {
                    label: 'Blitz',
                    rating: bundle.profile.blitz,
                    peak: analysis.peakBlitz,
                    color: 'text-[#FFC800]',
                    border: 'border-[#FFC800]/45',
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className={`duo-card-inset p-3.5 text-center border-2 ${card.border}`}
                  >
                    <div className="text-[11px] font-display font-extrabold uppercase tracking-wide text-[#64748B] dark:text-[#94A3B8]">
                      {card.label}
                    </div>
                    <div className={`text-2xl sm:text-3xl font-mono font-black tabular-nums mt-1 ${card.color}`}>
                      {card.rating ?? 'NR'}
                    </div>
                    <div className="text-[10.5px] font-mono font-bold text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                      {card.peak ? `Peak ${card.peak}` : 'Unrated'}
                    </div>
                  </div>
                ))}
              </div>

              {/* FIDE Rating History Preview Chart */}
              <div className="duo-card-inset p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-display font-extrabold text-[#1E293B] dark:text-white">
                    <TrendingUp className="w-4 h-4 text-[#58CC02]" />
                    <span>FIDE Rating Preview History</span>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#182630] border border-[#E2E8F0] dark:border-[#2A3F4B]">
                    {(['standard', 'rapid', 'blitz'] as const).map((t) => {
                      const active = chartTab === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setChartTab(t)}
                          className={`relative px-2.5 py-1 rounded-lg text-[11px] font-display font-bold capitalize cursor-pointer transition-colors ${
                            active
                              ? 'text-white'
                              : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="fide-chart-tab-indicator"
                              transition={SPRING_CRISP}
                              aria-hidden="true"
                              className="absolute inset-0 rounded-lg bg-[#1CB0F6]"
                            />
                          )}
                          <span className="relative z-10">{t}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <motion.div
                  key={`${bundle.profile.id}-${chartTab}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: DURATION_FAST, ease: EASE_OUT_CRISP }}
                >
                  <FideRatingSparkChart
                    points={activeSeries}
                    accentColor={
                      chartTab === 'standard'
                        ? '#58CC02'
                        : chartTab === 'rapid'
                          ? '#1CB0F6'
                          : '#FFC800'
                    }
                  />
                </motion.div>

                <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  {analysis.ratingTrendText}
                </div>
              </div>
            </div>

            {/* Available Public Games List */}
            <div className="duo-card p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-[#E8EDF2] dark:border-[#2A3F4B] pb-3">
                <div>
                  <h3 className="text-base font-display font-extrabold text-[#1E293B] dark:text-white">
                    Available Public Games ({bundle.games.length})
                  </h3>
                  <p className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Click any retrieved OTB or rated game to open full Game Review
                  </p>
                </div>
              </div>

              {bundle.games.length === 0 ? (
                <div className="duo-card-inset p-4 text-xs font-bold text-[#64748B] dark:text-[#94A3B8] space-y-1.5">
                  <p>
                    No recent OTB broadcast PGNs were indexed publicly for FIDE #{bundle.profile.id}.
                  </p>
                  <p>
                    Tip: Enter a linked Chess.com username in the form above so Coach Mark can also analyze your recent online rated games alongside your official FIDE rating card!
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                  {bundle.games.map((g) => (
                    <div
                      key={g.id}
                      className="duo-card-inset p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-xs font-display font-extrabold text-[#1E293B] dark:text-white truncate">
                          <span className="truncate">
                            {g.white}
                            {g.whiteElo ? ` (${g.whiteElo})` : ''} vs {g.black}
                            {g.blackElo ? ` (${g.blackElo})` : ''}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8] truncate">
                          {g.event} · {g.date} ·{' '}
                          <span className="font-mono text-[#1CB0F6]">{g.result}</span> · {g.opening}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onReviewPgn(g.pgn, chessComHandleInput || bundle.profile.name)}
                        className="duo-btn duo-btn-cyan px-3 py-2 rounded-xl text-[11px] font-display font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <span>Review</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Coach Mark FIDE Ratings & Games Analysis */}
          <div className="duo-card p-5 sm:p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b-2 border-[#E8EDF2] dark:border-[#2A3F4B] pb-4">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={COACH_MARK_AVATAR}
                  alt="Coach Mark"
                  className="w-14 h-14 rounded-2xl object-cover border-2 border-[#58CC02] shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-display font-extrabold text-[#58CC02]">
                    Coach Mark · FIDE Report
                  </div>
                  <h3 className="text-lg font-display font-black text-[#1E293B] dark:text-white leading-snug">
                    {analysis.coachHeadline}
                  </h3>
                  <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                    Profile Archetype: {analysis.styleLabel}
                  </div>
                </div>
              </div>

              {isSpeechSupported() && (
                <button
                  type="button"
                  onClick={handleSpeakAnalysis}
                  className={`duo-btn min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-display font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    isSpeaking ? 'duo-btn-coral' : 'duo-btn-cyan'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <StopIcon className="w-3.5 h-3.5 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Listen</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="duo-card-inset p-4 text-xs sm:text-sm font-bold text-[#334155] dark:text-[#E2E8F0] leading-relaxed">
              {renderBoldText(analysis.coachNarrative)}
            </div>

            {/* Quick KPI Strip from Real Games */}
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="duo-card-inset p-3">
                <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Games Studied
                </div>
                <div className="text-xl font-mono font-black text-[#1E293B] dark:text-white mt-0.5 tabular-nums">
                  {analysis.gamesAnalyzed}
                </div>
              </div>
              <div className="duo-card-inset p-3">
                <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  W / D / L
                </div>
                <div className="text-base sm:text-lg font-mono font-black text-[#58CC02] mt-1 tabular-nums">
                  {analysis.wins}-{analysis.draws}-{analysis.losses}
                </div>
              </div>
              <div className="duo-card-inset p-3">
                <div className="text-[11px] font-bold text-[#64748B] dark:text-[#94A3B8]">
                  Avg Length
                </div>
                <div className="text-xl font-mono font-black text-[#1CB0F6] mt-0.5 tabular-nums">
                  {analysis.avgGameLengthMoves > 0 ? `${analysis.avgGameLengthMoves}m` : '—'}
                </div>
              </div>
            </div>

            {/* Top Openings Breakdown */}
            {analysis.topOpenings.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-display font-extrabold text-[#1E293B] dark:text-white">
                  Observed Openings in Available Games
                </div>
                <div className="space-y-1.5">
                  {analysis.topOpenings.map((op) => (
                    <div
                      key={`${op.eco}-${op.name}`}
                      className="duo-card-inset px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 font-bold text-[#1E293B] dark:text-white truncate">
                        <span className="font-mono text-[#1CB0F6] mr-1.5">{op.eco}</span>
                        <span>{op.name}</span>
                      </div>
                      <span className="font-mono font-extrabold text-[#58CC02] shrink-0 tabular-nums">
                        {op.count}g · {op.winPct}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Coach Mark Actionable Study Plan */}
            <div className="space-y-2">
              <div className="text-xs font-display font-extrabold text-[#1E293B] dark:text-white">
                Coach Mark Training Takeaways
              </div>
              <ul className="space-y-2">
                {analysis.actionableTips.map((tip, idx) => (
                  <li
                    key={idx}
                    className="duo-card-inset px-3.5 py-2.5 text-xs font-bold text-[#475569] dark:text-[#CBD5E1] leading-relaxed"
                  >
                    {renderBoldText(tip)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
};
