import React, { useEffect, useRef, useState } from 'react';
import { Check, Send, ShieldAlert } from 'lucide-react';
import { ORBITER_COLORS } from '../map/orbitStationMap';
import type { ClientRoomSnapshot } from '../shared/gameTypes';

interface MeetingModalProps {
  snapshot: ClientRoomSnapshot;
  onVote: (targetId: string | 'SKIP') => void;
  onSendChat: (text: string) => void;
}

export const MeetingModal: React.FC<MeetingModalProps> = ({
  snapshot,
  onVote,
  onSendChat,
}) => {
  const [chatInput, setChatInput] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [showSplash, setShowSplash] = useState(true);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const meeting = snapshot.meeting;
  const self = snapshot.players.find((p) => p.id === snapshot.selfId);
  const isAlive = Boolean(self?.alive);
  const hasVoted = Boolean(self?.hasVoted);

  useEffect(() => {
    setShowSplash(true);
    const t = setTimeout(() => setShowSplash(false), 2100);
    return () => clearTimeout(t);
  }, [meeting?.callerId, snapshot.phase]);

  useEffect(() => {
    const update = () => {
      setSecondsLeft(Math.max(0, Math.ceil((snapshot.phaseEndsAt - Date.now()) / 1000)));
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [snapshot.phaseEndsAt]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [snapshot.chat.length]);

  if (!meeting) return null;

  const isDiscussion = snapshot.phase === 'MEETING_DISCUSSION';
  const isVoting = snapshot.phase === 'MEETING_VOTING';
  const isResults = snapshot.phase === 'MEETING_RESULTS';
  const results = meeting.results;
  const isReport = meeting.reason === 'report';

  const submitChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed) return;
    onSendChat(trimmed);
    setChatInput('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04070e]/92 p-3 sm:p-6">
      {/* Initial Meeting Splash Banner */}
      {showSplash && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#030712]/95 p-6 text-center animate-fadeIn">
          <div className="relative mb-4 flex items-center justify-center">
            <img
              src="/assets/pack/meeting/meeting_slash.png"
              alt="Slash"
              className="absolute h-32 w-80 object-contain opacity-75"
            />
            <img
              src={isReport ? '/assets/pack/meeting/body_icon.png' : '/assets/pack/meeting/emergency_btn.png'}
              alt="Alert"
              className="relative z-10 h-24 w-24 object-contain drop-shadow-[0_4px_16px_rgba(239,68,68,0.5)] animate-bounce"
            />
          </div>
          <img
            src="/assets/pack/meeting/discuss_text.png"
            alt="Discuss!"
            className="h-10 object-contain drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]"
          />
          <div className="mt-4 font-display text-2xl font-extrabold tracking-wider text-white">
            {isReport ? `DEAD BODY REPORTED BY ${meeting.callerName.toUpperCase()}` : `EMERGENCY MEETING CALLED BY ${meeting.callerName.toUpperCase()}`}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-400">
            {isReport ? `Victim: ${meeting.victimName}` : 'All station activities suspended'}
          </div>
        </div>
      )}

      <div className="grid max-h-[92vh] w-full max-w-5xl grid-cols-1 gap-4 overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b1220] p-4 shadow-2xl sm:p-6 lg:grid-cols-12">
        {/* Left: Player Voting Grid & Results */}
        <div className="flex flex-col overflow-y-auto lg:col-span-7">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div className="flex items-center gap-3">
              <img
                src={isReport ? '/assets/pack/meeting/body_icon.png' : '/assets/pack/meeting/emergency_btn.png'}
                alt="Icon"
                className="h-8 w-8 object-contain"
              />
              <div>
                <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                  {isReport
                    ? `Downed Suit Reported: ${meeting.victimName}`
                    : 'Emergency Station Briefing'}
                </h2>
                <p className="text-xs text-slate-400">
                  Called by {meeting.callerName}
                  {meeting.isRevote ? ' · Tie-Breaker Revote' : ''}
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">
                {isDiscussion ? 'Discussion' : isVoting ? 'Voting' : 'Results'}
              </div>
              <div className="font-mono-tabular text-base font-bold text-amber-300">
                {secondsLeft}s
              </div>
            </div>
          </div>

          {/* Vote Results Banner */}
          {isResults && results && (
            <div className="mt-4 rounded-xl border border-sky-500/40 bg-sky-500/10 p-4 text-center">
              <div className="font-display text-lg font-bold text-white">
                {results.ejectedPlayerName
                  ? `${results.ejectedPlayerName} was ejected.`
                  : results.wasTie
                  ? 'Vote tied — nobody was ejected.'
                  : 'Majority skipped — nobody was ejected.'}
              </div>
              {results.ejectedPlayerName && (
                <div className="mt-1 text-xs text-slate-300">
                  {results.ejectedRole
                    ? `${results.ejectedPlayerName} was ${
                        results.ejectedRole === 'IMPOSTER' ? 'an Imposter' : 'not an Imposter'
                      } (${results.ejectedRole}).`
                    : 'Role confirmation is disabled.'}
                </div>
              )}
            </div>
          )}

          {/* Player Cards */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {snapshot.players.map((p) => {
              const col = ORBITER_COLORS.find((c) => c.id === p.colorId) || ORBITER_COLORS[0];
              const revoteBlocked =
                meeting.isRevote &&
                meeting.revoteCandidates.length > 0 &&
                !meeting.revoteCandidates.includes(p.id);
              const canVoteThis = isVoting && isAlive && !hasVoted && p.alive && !revoteBlocked;
              const voteCount = results ? results.voteCounts[p.id] || 0 : 0;
              const voters = results?.votersByTarget[p.id] || [];

              return (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2.5 ${
                    !p.alive
                      ? 'border-slate-800/70 bg-slate-900/40 opacity-50'
                      : 'border-slate-700/80 bg-slate-900/85'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-black/40"
                      style={{ backgroundColor: col.body }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-white">{p.name}</span>
                        {p.id === snapshot.selfId && (
                          <span className="text-[10px] font-medium text-sky-400">(You)</span>
                        )}
                      </div>
                      {!p.alive ? (
                        <span className="text-[11px] text-rose-400">Eliminated</span>
                      ) : p.hasVoted && !isResults ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                          <Check className="h-3 w-3" /> Voted
                        </span>
                      ) : isResults && voteCount > 0 ? (
                        <div className="mt-0.5 flex flex-wrap items-center gap-1">
                          <span className="font-mono-tabular text-xs font-bold text-amber-300">
                            {voteCount} {voteCount === 1 ? 'vote' : 'votes'}
                          </span>
                          {voters.map((vid) => {
                            const vp = snapshot.players.find((x) => x.id === vid);
                            const vCol = ORBITER_COLORS.find((c) => c.id === vp?.colorId);
                            return (
                              <span
                                key={vid}
                                title={vp?.name}
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: vCol?.body || '#94a3b8' }}
                              />
                            );
                          })}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {canVoteThis && (
                    <button
                      type="button"
                      onClick={() => onVote(p.id)}
                      className="shrink-0 rounded-md bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
                    >
                      Vote
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Skip Vote Bar */}
          <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3">
            {isResults && results ? (
              <div className="text-xs text-slate-300">
                Skipped Votes:{' '}
                <span className="font-mono-tabular font-semibold text-white">
                  {results.voteCounts['SKIP'] || 0}
                </span>
              </div>
            ) : !isAlive ? (
              <div className="text-xs text-slate-400">
                Spectator Mode — eliminated crew cannot vote.
              </div>
            ) : isDiscussion ? (
              <div className="text-xs text-slate-400">
                Discuss findings before voting opens.
              </div>
            ) : hasVoted ? (
              <div className="text-xs font-medium text-emerald-400">
                Your vote is locked in. Waiting for remaining crew...
              </div>
            ) : (
              <div className="text-xs text-slate-400">Select a player or skip this round.</div>
            )}

            {isVoting && isAlive && !hasVoted && (
              <button
                type="button"
                onClick={() => onVote('SKIP')}
                className="rounded-lg border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Skip Vote
              </button>
            )}
          </div>
        </div>

        {/* Right: Moderated Discussion Chat */}
        <div className="flex h-[320px] flex-col rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 lg:col-span-5 lg:h-[520px]">
          <div className="border-b border-slate-800 pb-2 text-xs font-semibold text-slate-300">
            {isAlive ? 'Station Comms Chat' : 'Spectator & Station Chat'}
          </div>
          <div className="mt-2.5 flex-1 space-y-2 overflow-y-auto pr-1">
            {snapshot.chat.map((m) => {
              const col = ORBITER_COLORS.find((c) => c.id === m.senderColorId);
              return (
                <div
                  key={m.id}
                  className={`rounded-lg px-2.5 py-2 text-xs ${
                    m.system
                      ? 'bg-sky-500/10 text-sky-200'
                      : m.spectatorOnly
                      ? 'border border-slate-800 bg-slate-900/50 text-slate-400'
                      : 'bg-slate-900 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    {!m.system && (
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: col?.body || '#94a3b8' }}
                      />
                    )}
                    <span>{m.senderName}</span>
                    {m.spectatorOnly && (
                      <span className="text-[10px] text-slate-500">· Spectator</span>
                    )}
                  </div>
                  <div className="mt-0.5 break-words text-slate-300">{m.text}</div>
                </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={submitChat} className="mt-2.5 flex gap-2">
            <input
              type="text"
              maxLength={200}
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={isAlive ? 'Share clues or alibi...' : 'Chat with spectators...'}
              className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-500 text-slate-950 hover:bg-sky-400"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
