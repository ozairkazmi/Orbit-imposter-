import React, { useEffect, useState } from 'react';
import { Check, Copy, Lock, Play, RefreshCw, Settings, Users, X } from 'lucide-react';
import { ORBITER_COLORS } from '../map/orbitStationMap';
import type {
  ClientRoomSnapshot,
  CosmeticAccessory,
  GameSettings,
  PublicRoomSummary,
} from '../shared/gameTypes';

const ACCESSORIES: { id: CosmeticAccessory; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'visor_stripe', label: 'Visor Stripe' },
  { id: 'antenna', label: 'Antenna' },
  { id: 'halo', label: 'Halo' },
  { id: 'cap', label: 'Flight Cap' },
  { id: 'goggles', label: 'Goggles' },
  { id: 'crown', label: 'Crown' },
];

interface EntryPortalProps {
  initialName: string;
  initialColorId: string;
  initialAccessory: CosmeticAccessory;
  errorMsg: string | null;
  connecting: boolean;
  onCreateRoom: (payload: {
    playerName: string;
    roomName: string;
    visibility: 'public' | 'private';
    colorId: string;
    accessory: CosmeticAccessory;
  }) => void;
  onJoinRoom: (payload: {
    roomCode: string;
    playerName: string;
    colorId: string;
    accessory: CosmeticAccessory;
  }) => void;
}

export const EntryPortal: React.FC<EntryPortalProps> = ({
  initialName,
  initialColorId,
  initialAccessory,
  errorMsg,
  connecting,
  onCreateRoom,
  onJoinRoom,
}) => {
  const [playerName, setPlayerName] = useState(initialName);
  const [roomName, setRoomName] = useState('Cruiser Alpha');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [joinCode, setJoinCode] = useState('');
  const [colorId, setColorId] = useState(initialColorId);
  const [accessory, setAccessory] = useState<CosmeticAccessory>(initialAccessory);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const fetchRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: PublicRoomSummary[] };
        setPublicRooms(data.rooms || []);
      }
    } catch {
      // Ignore transient poll errors
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    fetchRooms();
    const timer = setInterval(fetchRooms, 4000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#050811]/78 p-4 sm:p-8">
      <div className="grid w-full max-w-5xl grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Brand, Identity & Create Room */}
        <div className="rounded-xl border border-slate-700/80 bg-[#0b1220]/95 p-6 shadow-2xl lg:col-span-7">
          <div className="flex items-center gap-3">
            <svg width="36" height="36" viewBox="0 0 44 44" fill="none" aria-hidden="true">
              <circle cx="22" cy="22" r="19" stroke="#38bdf8" strokeWidth="2" strokeOpacity="0.7" />
              <ellipse
                cx="22"
                cy="22"
                rx="20"
                ry="8"
                transform="rotate(-24 22 22)"
                stroke="#f59e0b"
                strokeWidth="2"
              />
              <circle cx="22" cy="22" r="7" fill="#38bdf8" />
            </svg>
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                ORBIT IMPOSTERVERSE
              </h1>
              <p className="text-xs text-slate-400">
                Real-Time Social Deduction · 4 to 10 Players
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-rose-500/60 bg-rose-500/15 px-3.5 py-2.5 text-sm text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Player Callsign & Suit */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-400">Crew Callsign</label>
              <input
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter name"
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400">Accessory</label>
              <select
                value={accessory}
                onChange={(e) => setAccessory(e.target.value as CosmeticAccessory)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              >
                {ACCESSORIES.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <span className="block text-xs font-medium text-slate-400">Suit Color</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {ORBITER_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColorId(c.id)}
                  aria-label={c.name}
                  className={`h-8 w-8 rounded-lg border transition-transform ${
                    colorId === c.id
                      ? 'scale-110 border-white ring-2 ring-sky-400'
                      : 'border-slate-700 hover:scale-105'
                  }`}
                  style={{ backgroundColor: c.body }}
                />
              ))}
            </div>
          </div>

          {/* Host New Room */}
          <div className="mt-6 border-t border-slate-800 pt-5">
            <h2 className="text-sm font-semibold text-white">Host New Match</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                maxLength={28}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="Room name"
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none sm:col-span-2"
              />
              <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => setVisibility('public')}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    visibility === 'public' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Public
                </button>
                <button
                  type="button"
                  onClick={() => setVisibility('private')}
                  className={`flex-1 rounded-md py-1.5 text-xs font-semibold transition-colors ${
                    visibility === 'private' ? 'bg-sky-400 text-slate-950' : 'text-slate-300'
                  }`}
                >
                  Private
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={connecting}
              onClick={() =>
                onCreateRoom({
                  playerName: playerName.trim() || 'Crew',
                  roomName: roomName.trim() || 'Cruiser Alpha',
                  visibility,
                  colorId,
                  accessory,
                })
              }
              className="font-display mt-4 w-full rounded-lg bg-sky-400 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-sky-300 disabled:opacity-60"
            >
              {connecting ? 'Connecting...' : 'Create Room'}
            </button>
          </div>
        </div>

        {/* Right: Join by Code + Public Lobby List */}
        <div className="flex flex-col rounded-xl border border-slate-700/80 bg-[#0b1220]/95 p-6 shadow-2xl lg:col-span-5">
          <h2 className="text-sm font-semibold text-white">Join With Room Code</h2>
          <div className="mt-2.5 flex gap-2">
            <input
              type="text"
              maxLength={6}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="ORB42X"
              className="font-mono-tabular w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2.5 text-sm uppercase tracking-widest text-white focus:border-sky-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={connecting || joinCode.trim().length < 4}
              onClick={() =>
                onJoinRoom({
                  roomCode: joinCode.trim().toUpperCase(),
                  playerName: playerName.trim() || 'Crew',
                  colorId,
                  accessory,
                })
              }
              className="shrink-0 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              Join
            </button>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-4">
            <h2 className="text-sm font-semibold text-white">Public Rooms</h2>
            <button
              type="button"
              onClick={fetchRooms}
              aria-label="Refresh public rooms"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 text-slate-300 hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto">
            {publicRooms.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 p-5 text-center text-xs text-slate-400">
                No public lobbies open right now. Create a room and share the code with friends.
              </div>
            ) : (
              publicRooms.map((rm) => (
                <div
                  key={rm.roomCode}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/80 px-3.5 py-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-white">{rm.roomName}</div>
                    <div className="mt-0.5 font-mono-tabular text-xs text-slate-400">
                      {rm.roomCode} · Host {rm.hostName} · {rm.playerCount}/{rm.maxPlayers}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={rm.playerCount >= rm.maxPlayers}
                    onClick={() =>
                      onJoinRoom({
                        roomCode: rm.roomCode,
                        playerName: playerName.trim() || 'Crew',
                        colorId,
                        accessory,
                      })
                    }
                    className="rounded-lg bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500"
                  >
                    Board
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

interface LobbyOverlayProps {
  snapshot: ClientRoomSnapshot;
  onUpdateProfile: (colorId: string, accessory: CosmeticAccessory) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onStartGame: () => void;
  onLeaveRoom: () => void;
}

export const LobbyDock: React.FC<LobbyOverlayProps> = ({
  snapshot,
  onUpdateProfile,
  onUpdateSettings,
  onStartGame,
  onLeaveRoom,
}) => {
  const [panelOpen, setPanelOpen] = useState(true);
  const [copied, setCopied] = useState(false);

  const self = snapshot.players.find((p) => p.id === snapshot.selfId);
  const isHost = Boolean(self?.isHost);
  const canStart = snapshot.players.length >= 4 && snapshot.players.length <= 10;
  const takenColors = new Set(
    snapshot.players.filter((p) => p.id !== snapshot.selfId).map((p) => p.colorId)
  );

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(snapshot.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  if (!panelOpen) {
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex justify-center px-4">
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-slate-700 bg-[#0b1220]/95 px-4 py-2.5 shadow-xl">
          <span className="font-mono-tabular text-xs font-semibold text-sky-300">
            CODE {snapshot.roomCode} · {snapshot.players.length}/10
          </span>
          <button
            type="button"
            onClick={() => setPanelOpen(true)}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
          >
            Lobby Setup
          </button>
          {isHost && (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartGame}
              className="rounded-lg bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 disabled:bg-slate-800 disabled:text-slate-500"
            >
              Start Match
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-y-0 left-0 z-20 flex w-full max-w-sm items-end p-3 sm:items-center sm:p-5">
      <div className="pointer-events-auto max-h-[88vh] w-full overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0b1220]/95 p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3.5">
          <div>
            <div className="flex items-center gap-2">
              {snapshot.visibility === 'private' && <Lock className="h-3.5 w-3.5 text-amber-400" />}
              <h2 className="font-display text-lg font-bold text-white">{snapshot.roomName}</h2>
            </div>
            <div className="mt-1 flex items-center gap-2 font-mono-tabular text-xs text-slate-400">
              <span>Code: {snapshot.roomCode}</span>
              <button
                type="button"
                onClick={copyCode}
                className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setPanelOpen(false)}
            title="Collapse to walk Cafeteria"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Crew Roster */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              Crew Roster ({snapshot.players.length}/10)
            </span>
            <span>Min 4 to Start</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {snapshot.players.map((p) => {
              const col = ORBITER_COLORS.find((c) => c.id === p.colorId) || ORBITER_COLORS[0];
              return (
                <div
                  key={p.id}
                  className="flex items-center gap-2 rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-xs"
                >
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-black/40"
                    style={{ backgroundColor: col.body }}
                  />
                  <span className="truncate font-medium text-slate-200">{p.name}</span>
                  {p.isHost && <span className="ml-auto text-[10px] text-amber-400">HOST</span>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Suit & Cosmetic Customization */}
        {self && (
          <div className="mt-4 border-t border-slate-800 pt-3.5">
            <div className="text-xs font-medium text-slate-400">Suit & Accessory</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ORBITER_COLORS.map((c) => {
                const taken = takenColors.has(c.id);
                const selected = self.colorId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    disabled={taken}
                    onClick={() => onUpdateProfile(c.id, self.accessory)}
                    className={`h-7 w-7 rounded-md border ${
                      selected
                        ? 'border-white ring-2 ring-sky-400'
                        : taken
                        ? 'cursor-not-allowed border-slate-800 opacity-25'
                        : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: c.body }}
                  />
                );
              })}
            </div>
            <select
              value={self.accessory}
              onChange={(e) => onUpdateProfile(self.colorId, e.target.value as CosmeticAccessory)}
              className="mt-2.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            >
              {ACCESSORIES.map((a) => (
                <option key={a.id} value={a.id}>
                  Accessory: {a.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Game Settings (Editable by Host, Read-Only for Crew) */}
        <div className="mt-4 border-t border-slate-800 pt-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Settings className="h-3.5 w-3.5 text-sky-400" />
            Match Settings {!isHost && <span className="text-slate-500">(Host Controlled)</span>}
          </div>
          <div className="mt-2.5 space-y-2 text-xs">
            <SettingRow
              label="Imposters"
              value={`${snapshot.settings.imposterCount}`}
              canEdit={isHost}
              onDec={() => onUpdateSettings({ imposterCount: snapshot.settings.imposterCount - 1 })}
              onInc={() => onUpdateSettings({ imposterCount: snapshot.settings.imposterCount + 1 })}
            />
            <SettingRow
              label="Discussion / Vote"
              value={`${snapshot.settings.discussionTimeSec}s / ${snapshot.settings.votingTimeSec}s`}
              canEdit={isHost}
              onDec={() =>
                onUpdateSettings({
                  discussionTimeSec: snapshot.settings.discussionTimeSec - 5,
                  votingTimeSec: snapshot.settings.votingTimeSec - 5,
                })
              }
              onInc={() =>
                onUpdateSettings({
                  discussionTimeSec: snapshot.settings.discussionTimeSec + 5,
                  votingTimeSec: snapshot.settings.votingTimeSec + 5,
                })
              }
            />
            <SettingRow
              label="Tasks / Crew"
              value={`${snapshot.settings.tasksPerCrewmate}`}
              canEdit={isHost}
              onDec={() => onUpdateSettings({ tasksPerCrewmate: snapshot.settings.tasksPerCrewmate - 1 })}
              onInc={() => onUpdateSettings({ tasksPerCrewmate: snapshot.settings.tasksPerCrewmate + 1 })}
            />
            <SettingRow
              label="Kill Cooldown"
              value={`${snapshot.settings.killCooldownSec}s`}
              canEdit={isHost}
              onDec={() => onUpdateSettings({ killCooldownSec: snapshot.settings.killCooldownSec - 2 })}
              onInc={() => onUpdateSettings({ killCooldownSec: snapshot.settings.killCooldownSec + 2 })}
            />
            <SettingRow
              label="Move Speed"
              value={`${(snapshot.settings.playerSpeed / 325).toFixed(2)}x`}
              canEdit={isHost}
              onDec={() => onUpdateSettings({ playerSpeed: snapshot.settings.playerSpeed - 50 })}
              onInc={() => onUpdateSettings({ playerSpeed: snapshot.settings.playerSpeed + 50 })}
            />
            <SettingRow
              label="Emergency Limit"
              value={`${snapshot.settings.emergencyMeetingsPerPlayer}`}
              canEdit={isHost}
              onDec={() =>
                onUpdateSettings({
                  emergencyMeetingsPerPlayer: snapshot.settings.emergencyMeetingsPerPlayer - 1,
                })
              }
              onInc={() =>
                onUpdateSettings({
                  emergencyMeetingsPerPlayer: snapshot.settings.emergencyMeetingsPerPlayer + 1,
                })
              }
            />
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <ToggleSetting
                label="Anon Votes"
                active={snapshot.settings.anonymousVoting}
                disabled={!isHost}
                onClick={() =>
                  onUpdateSettings({ anonymousVoting: !snapshot.settings.anonymousVoting })
                }
              />
              <ToggleSetting
                label="Role Reveal"
                active={snapshot.settings.confirmEjects}
                disabled={!isHost}
                onClick={() => onUpdateSettings({ confirmEjects: !snapshot.settings.confirmEjects })}
              />
              <ToggleSetting
                label="Special Roles"
                active={snapshot.settings.enableSpecialRoles}
                disabled={!isHost}
                onClick={() =>
                  onUpdateSettings({ enableSpecialRoles: !snapshot.settings.enableSpecialRoles })
                }
              />
              <ToggleSetting
                label="FX & Glow"
                active={snapshot.settings.visualEffects}
                disabled={!isHost}
                onClick={() => onUpdateSettings({ visualEffects: !snapshot.settings.visualEffects })}
              />
            </div>
          </div>
        </div>

        {/* Start / Leave */}
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onLeaveRoom}
            className="rounded-lg border border-slate-700 px-3 py-2.5 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            Leave
          </button>
          {isHost ? (
            <button
              type="button"
              disabled={!canStart}
              onClick={onStartGame}
              className="font-display flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              <Play className="h-4 w-4" />
              {canStart ? 'Launch Match' : `Need ${4 - snapshot.players.length} More`}
            </button>
          ) : (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/70 text-xs text-slate-400">
              Waiting for host to launch...
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const SettingRow: React.FC<{
  label: string;
  value: string;
  canEdit: boolean;
  onDec: () => void;
  onInc: () => void;
}> = ({ label, value, canEdit, onDec, onInc }) => (
  <div className="flex items-center justify-between rounded-md bg-slate-900/60 px-2.5 py-1.5">
    <span className="text-slate-300">{label}</span>
    <div className="flex items-center gap-1.5">
      {canEdit && (
        <button
          type="button"
          onClick={onDec}
          className="h-6 w-6 rounded border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
        >
          -
        </button>
      )}
      <span className="font-mono-tabular min-w-[44px] text-center font-semibold text-white">
        {value}
      </span>
      {canEdit && (
        <button
          type="button"
          onClick={onInc}
          className="h-6 w-6 rounded border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
        >
          +
        </button>
      )}
    </div>
  </div>
);

const ToggleSetting: React.FC<{
  label: string;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}> = ({ label, active, disabled, onClick }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`rounded-md border px-2.5 py-1.5 text-left font-medium transition-colors ${
      active
        ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
        : 'border-slate-800 bg-slate-900 text-slate-400'
    } ${disabled ? 'cursor-default opacity-80' : 'hover:border-slate-600'}`}
  >
    {label}: {active ? 'ON' : 'OFF'}
  </button>
);
