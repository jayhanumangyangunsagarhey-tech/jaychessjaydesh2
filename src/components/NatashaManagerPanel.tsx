import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Music,
  Newspaper,
  Puzzle,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { CURATED_MUSIC_PRESETS } from '../data/musicTracks';
import {
  fetchAuthChallenge,
  hasServerSessionToken,
  loginWithAccount,
} from '../services/authClient';
import {
  NatashaActionLogItem,
  SiteSettings,
  fetchNatashaManagerLog,
  restorePuzzle,
  runNatashaManagerPrompt,
  undoNatashaManagerAction,
} from '../services/siteSettingsService';
import { NatashaSimsAvatar } from './NatashaSimsAvatar';

interface NatashaManagerPanelProps {
  siteSettings: SiteSettings;
  onSiteSettingsUpdated: (next: SiteSettings) => void;
}

const QUICK_PROMPTS = [
  'Remove puzzle #42 from the website',
  'Set Fantaisie Impromptu as opening music',
  'Change news to: Weekend Blitz Arena opens this Saturday',
  'Reply in general live chat: Welcome players! Good luck in today’s tactics!',
  'Hide the current featured news story',
];

export const NatashaManagerPanel: React.FC<NatashaManagerPanelProps> = ({
  siteSettings,
  onSiteSettingsUpdated,
}) => {
  const [prompt, setPrompt] = useState('');
  const [running, setRunning] = useState(false);
  const [loadingLog, setLoadingLog] = useState(true);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [restoringPuzzleId, setRestoringPuzzleId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    reply: string;
    executedSummaries: string[];
  } | null>(null);
  const [actionLog, setActionLog] = useState<NatashaActionLogItem[]>([]);
  const [hasServerAuth, setHasServerAuth] = useState<boolean>(() => hasServerSessionToken());
  const [unlockIdentifier, setUnlockIdentifier] = useState('ashimshrestha');
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlocking, setUnlocking] = useState(false);

  const loadLog = useCallback(async () => {
    setLoadingLog(true);
    const activeToken = hasServerSessionToken();
    setHasServerAuth(activeToken);
    try {
      const data = await fetchNatashaManagerLog();
      onSiteSettingsUpdated(data.siteSettings);
      setActionLog(data.actionLog);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/sign in|expired|admin|401|403/i.test(msg)) {
        setHasServerAuth(false);
      }
    } finally {
      setLoadingLog(false);
    }
  }, [onSiteSettingsUpdated]);

  useEffect(() => {
    void loadLog();
  }, [loadLog]);

  const handleUnlockServerSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unlockPassword.trim() || unlocking) return;
    setUnlocking(true);
    setError(null);
    try {
      const challenge = await fetchAuthChallenge(unlockIdentifier.trim());
      await loginWithAccount({
        identifier: unlockIdentifier.trim(),
        password: unlockPassword,
        challengeToken: challenge.challengeToken,
        humanChecked: true,
        website: '',
      });
      const verified = hasServerSessionToken();
      setHasServerAuth(verified);
      setUnlockPassword('');
      if (verified) {
        await loadLog();
      } else {
        setError('Backend server did not issue an admin session token. Please try again.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify administrator session.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = prompt.trim();
    if (!clean || running) return;
    setRunning(true);
    setError(null);
    try {
      const res = await runNatashaManagerPrompt(clean);
      setLastResult({
        reply: res.reply,
        executedSummaries: res.executedSummaries,
      });
      onSiteSettingsUpdated(res.siteSettings);
      setActionLog(res.actionLog);
      setPrompt('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Natasha could not run that command.';
      if (/sign in|expired|administrator server session|invalid or expired/i.test(msg)) {
        setHasServerAuth(false);
      }
      setError(msg);
    } finally {
      setRunning(false);
    }
  };

  const handleUndo = async (entryId: string) => {
    setUndoingId(entryId);
    setError(null);
    try {
      const res = await undoNatashaManagerAction(entryId);
      onSiteSettingsUpdated(res.siteSettings);
      setActionLog(res.actionLog);
      setLastResult({
        reply: 'Reverted that change and restored the previous live website settings.',
        executedSummaries: ['Previous site settings restored'],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to undo this action.');
    } finally {
      setUndoingId(null);
    }
  };

  const handleRestorePuzzle = async (puzzleId: number) => {
    setRestoringPuzzleId(puzzleId);
    setError(null);
    try {
      const saved = await restorePuzzle(puzzleId);
      onSiteSettingsUpdated(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore puzzle.');
    } finally {
      setRestoringPuzzleId(null);
    }
  };

  const currentMusic =
    CURATED_MUSIC_PRESETS.find((t) => t.id === siteSettings.defaultMusicTrackId) ??
    CURATED_MUSIC_PRESETS[0];

  return (
    <div className="space-y-3.5 sm:space-y-5 min-w-0">
      {/* Main Prompt Composer Card */}
      <div className="rounded-2xl sm:rounded-[26px] bg-white border border-[#ECEEF2] p-3.5 sm:p-6 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)] space-y-4 sm:space-y-5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 border-b border-[#F1F5F9] pb-3.5 sm:pb-4">
          <div className="flex items-start sm:items-center gap-2.5 sm:gap-3 min-w-0">
            <NatashaSimsAvatar mood={running ? 'thinking' : 'happy'} size="header" active />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="text-[15px] sm:text-lg font-display font-extrabold text-[#181A1F]">
                  Natasha Website Manager
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-[10px] sm:text-[10.5px] font-bold whitespace-nowrap">
                  <ShieldCheck className="w-3 h-3" />
                  Admin Only
                </span>
              </div>
              <p className="text-[11.5px] sm:text-xs font-medium text-[#64748B] mt-0.5">
                Give Natasha plain-language instructions to remove puzzles, set opening music, update news, or reply in live chat.
              </p>
            </div>
          </div>
        </div>

        {!hasServerAuth && (
          <form
            onSubmit={(e) => void handleUnlockServerSession(e)}
            className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 space-y-3"
          >
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-[#92400E] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Verify Admin Server Session</span>
              </div>
              <p className="text-[11.5px] font-medium text-[#78350F]">
                Your browser is currently using a local preview login. Confirm your administrator password once to connect Natasha Manager to the live server.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={unlockIdentifier}
                onChange={(e) => setUnlockIdentifier(e.target.value)}
                placeholder="Admin username or email"
                autoComplete="username"
                className="flex-1 rounded-xl bg-white border border-[#FCD34D] focus:border-[#059669] px-3 py-2 text-xs font-semibold text-[#181A1F] focus:outline-none"
              />
              <input
                type="password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                placeholder="Admin password"
                autoComplete="current-password"
                className="flex-1 rounded-xl bg-white border border-[#FCD34D] focus:border-[#059669] px-3 py-2 text-xs font-semibold text-[#181A1F] focus:outline-none"
              />
              <button
                type="submit"
                disabled={unlocking || !unlockPassword.trim()}
                className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-55 text-white text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {unlocking ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <span>Connect Server</span>
                )}
              </button>
            </div>
          </form>
        )}

        {/* Quick Example Commands */}
        <div className="space-y-1.5 sm:space-y-2">
          <div className="text-[11px] font-bold text-[#64748B] tracking-wide">
            Quick fixing prompts
          </div>
          <div className="flex flex-nowrap sm:flex-wrap gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar sm:overflow-visible pb-1 sm:pb-0 -mx-1 px-1">
            {QUICK_PROMPTS.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setPrompt(example)}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-[#ECFDF5] border border-[#E2E8F0] hover:border-[#A7F3D0] text-[11px] sm:text-[11.5px] font-semibold text-[#334155] hover:text-[#047857] transition-colors cursor-pointer text-left shrink-0 sm:shrink max-w-[260px] sm:max-w-none truncate sm:whitespace-normal"
              >
                {example}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <label htmlFor="natasha-manager-prompt" className="sr-only">
            Natasha manager fixing prompt
          </label>
          <textarea
            id="natasha-manager-prompt"
            rows={3}
            maxLength={1500}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Tell Natasha what to fix or update (e.g., 'Remove puzzle #12 from the website and set Nocturne No. 1 as opening music')..."
            className="w-full rounded-xl sm:rounded-2xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-[#059669] px-3 sm:px-4 py-2.5 sm:py-3 text-[13px] sm:text-sm font-medium text-[#181A1F] placeholder:text-[#94A3B8] focus:outline-none resize-y"
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <span className="text-[10.5px] sm:text-[11px] font-medium text-[#64748B]">
              Only validated website actions can run; every change is logged with Undo.
            </span>
            <button
              type="submit"
              disabled={running || !prompt.trim()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 rounded-full bg-[#1B1D21] hover:bg-[#059669] disabled:opacity-55 text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {running ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Natasha is applying...</span>
                </>
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>Send to Natasha</span>
                </>
              )}
            </button>
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs font-semibold text-[#991B1B]"
          >
            {error}
          </div>
        )}

        {lastResult && (
          <div
            role="status"
            className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-2"
          >
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0">
                <p className="text-xs sm:text-[13px] font-semibold text-[#064E3B] leading-relaxed">
                  {lastResult.reply}
                </p>
                {lastResult.executedSummaries.length > 0 && (
                  <ul className="space-y-1 pt-1">
                    {lastResult.executedSummaries.map((line, i) => (
                      <li
                        key={`${line}-${i}`}
                        className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#047857]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Website State Snapshot */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl sm:rounded-[22px] bg-white border border-[#ECEEF2] p-3.5 sm:p-5 space-y-2 sm:space-y-3 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-[#181A1F]">
            <Music className="w-4 h-4 text-[#059669]" />
            <span>Opening Music</span>
          </div>
          <div className="text-sm font-display font-extrabold text-[#181A1F] leading-snug">
            {currentMusic.title}
          </div>
          <div className="text-[11px] font-medium text-[#64748B]">{currentMusic.author}</div>
        </div>

        <div className="rounded-2xl sm:rounded-[22px] bg-white border border-[#ECEEF2] p-3.5 sm:p-5 space-y-2 sm:space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#181A1F]">
            <span className="inline-flex items-center gap-2">
              <Puzzle className="w-4 h-4 text-[#D97706]" />
              <span>Removed Puzzles</span>
            </span>
            <span className="font-mono text-[11px] text-[#64748B] tabular-nums">
              {siteSettings.hiddenPuzzleIds.length}
            </span>
          </div>
          {siteSettings.hiddenPuzzleIds.length === 0 ? (
            <p className="text-xs font-medium text-[#64748B]">
              All vault puzzles are currently live.
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {siteSettings.hiddenPuzzleIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  disabled={restoringPuzzleId === id}
                  onClick={() => void handleRestorePuzzle(id)}
                  title={`Restore Puzzle #${id}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-[11px] font-mono font-bold text-[#92400E] cursor-pointer disabled:opacity-50"
                >
                  <span>#{id}</span>
                  <RotateCcw className="w-3 h-3" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl sm:rounded-[22px] bg-white border border-[#ECEEF2] p-3.5 sm:p-5 space-y-2 sm:space-y-3 min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-[#181A1F]">
            <Newspaper className="w-4 h-4 text-[#2563EB]" />
            <span>Featured News</span>
          </div>
          {siteSettings.broadcastNews && siteSettings.broadcastNews.active ? (
            <div className="space-y-1">
              <div className="text-xs font-display font-extrabold text-[#181A1F] leading-snug">
                {siteSettings.broadcastNews.title}
              </div>
              <div className="text-[11px] font-medium text-[#64748B] line-clamp-2">
                {siteSettings.broadcastNews.summary}
              </div>
            </div>
          ) : (
            <p className="text-xs font-medium text-[#64748B]">
              Showing default daily digest stories.
            </p>
          )}
        </div>
      </div>

      {/* Action Log with Undo */}
      <div className="rounded-2xl sm:rounded-[26px] bg-white border border-[#ECEEF2] p-3.5 sm:p-6 space-y-3.5 sm:space-y-4 min-w-0">
        <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare className="w-4 h-4 text-[#475569] shrink-0" />
            <h3 className="text-xs sm:text-sm font-display font-extrabold text-[#181A1F] truncate">
              Natasha Manager Action Log
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadLog()}
            disabled={loadingLog}
            className="text-[11px] font-bold text-[#475569] hover:text-[#181A1F] cursor-pointer disabled:opacity-50"
          >
            {loadingLog ? 'Loading...' : 'Refresh'}
          </button>
        </div>

        {actionLog.length === 0 ? (
          <p className="text-xs font-medium text-[#64748B] py-4 text-center">
            No manager actions recorded yet. Try sending Natasha a prompt above.
          </p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {actionLog.map((entry) => (
              <div
                key={entry.id}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-[#181A1F]">
                      “{entry.prompt}”
                    </span>
                    {entry.undone && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#64748B]">
                        Undone
                      </span>
                    )}
                  </div>
                  <p className="text-[11.5px] font-medium text-[#475569] leading-relaxed">
                    {entry.reply}
                  </p>
                  {entry.executedSummaries.length > 0 && (
                    <div className="text-[11px] font-semibold text-[#047857]">
                      {entry.executedSummaries.join(' · ')}
                    </div>
                  )}
                  <div className="text-[10.5px] font-medium text-[#94A3B8]">
                    {new Date(entry.timestamp).toLocaleString()}
                  </div>
                </div>

                {Boolean(entry.undoSnapshot) && !entry.undone && (
                  <button
                    type="button"
                    disabled={undoingId === entry.id}
                    onClick={() => void handleUndo(entry.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] hover:bg-[#FEF2F2] border border-[#E2E8F0] hover:border-[#FECACA] text-[11px] font-bold text-[#334155] hover:text-[#B91C1C] cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>{undoingId === entry.id ? 'Undoing...' : 'Undo'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
