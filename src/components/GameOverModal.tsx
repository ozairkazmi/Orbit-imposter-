import React from 'react';
import { RotateCcw, Users } from 'lucide-react';
import { ORBITER_COLORS } from '../map/orbitStationMap';
import type { ClientRoomSnapshot } from '../shared/gameTypes';

interface GameOverModalProps {
  snapshot: ClientRoomSnapshot;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  snapshot,
  onPlayAgain,
  onReturnToLobby,
}) => {
  const isCrewWin = snapshot.winner === 'CREWMATE';
  const self = snapshot.players.find((p) => p.id === snapshot.selfId);
  const isHost = Boolean(self?.isHost);
  const stats = snapshot.matchStats;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#04070e]/92 p-4 sm:p-6">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700/80 bg-[#0b1220] p-6 shadow-2xl sm:p-8">
        <div className="text-center">
          <div className="font-mono-tabular text-xs font-semibold tracking-widest text-slate-400">
            MATCH COMPLETE
          </div>
          <h2
            className={`font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl ${
              isCrewWin ? 'text-sky-300' : 'text-rose-400'
            }`}
          >
            {isCrewWin ? 'CREWMATE VICTORY' : 'IMPOSTER VICTORY'}
          </h2>
          <p className="mt-2 text-sm text-slate-300">{snapshot.winReason}</p>
        </div>

        {/* Match Statistics */}
        {stats && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatBox label="Duration" value={`${stats.durationSec}s`} />
            <StatBox label="Tasks" value={`${stats.tasksCompleted}/${stats.totalTasksRequired}`} />
            <StatBox label="Rounds" value={`${stats.roundsPlayed}`} />
            <StatBox label="Meetings" value={`${stats.meetingsCalled}`} />
          </div>
        )}

        {/* Full Role Reveal */}
        <div className="mt-6 border-t border-slate-800 pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            All Player Roles
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {snapshot.finalRoles?.map((fr) => {
              const col = ORBITER_COLORS.find((c) => c.id === fr.colorId) || ORBITER_COLORS[0];
              const isImp = fr.role === 'IMPOSTER';
              return (
                <div
                  key={fr.playerId}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${
                    isImp
                      ? 'border-rose-500/40 bg-rose-500/10'
                      : 'border-slate-800 bg-slate-900/75'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: col.body }} />
                    <span className="font-semibold text-white">{fr.name}</span>
                    {!fr.alive && <span className="text-[11px] text-slate-500">(Eliminated)</span>}
                  </div>
                  <span
                    className={`font-mono-tabular text-xs font-bold ${
                      isImp
                        ? 'text-rose-400'
                        : fr.role === 'DETECTIVE'
                        ? 'text-teal-300'
                        : fr.role === 'DOCTOR'
                        ? 'text-emerald-300'
                        : 'text-sky-300'
                    }`}
                  >
                    {fr.role}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-800 pt-5">
          {isHost ? (
            <>
              <button
                type="button"
                onClick={onReturnToLobby}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-700"
              >
                <Users className="h-4 w-4" />
                Return to Lobby
              </button>
              <button
                type="button"
                onClick={onPlayAgain}
                className="inline-flex items-center gap-2 rounded-lg bg-sky-400 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-300"
              >
                <RotateCcw className="h-4 w-4" />
                Play Again
              </button>
            </>
          ) : (
            <div className="text-xs text-slate-400">
              Waiting for lobby host to start next match or return to lobby...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StatBox: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-lg border border-slate-800 bg-slate-900/75 px-3 py-2.5 text-center">
    <div className="text-[11px] text-slate-400">{label}</div>
    <div className="font-mono-tabular mt-0.5 text-base font-bold text-white">{value}</div>
  </div>
);
