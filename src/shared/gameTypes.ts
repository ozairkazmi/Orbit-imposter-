/**
 * ORBIT IMPOSTERVERSE — Shared Multiplayer Protocol & Game State Types
 * Used identically by the authoritative server and React/Canvas clients.
 */

export type SecretRole = 'CREWMATE' | 'IMPOSTER' | 'DETECTIVE' | 'DOCTOR';

export type CosmeticAccessory =
  | 'none'
  | 'visor_stripe'
  | 'antenna'
  | 'halo'
  | 'cap'
  | 'goggles'
  | 'crown';

export type GamePhase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'PLAYING'
  | 'MEETING_DISCUSSION'
  | 'MEETING_VOTING'
  | 'MEETING_RESULTS'
  | 'GAME_OVER';

export type SabotageKind = 'none' | 'reactor' | 'oxygen' | 'electrical' | 'comms' | 'navigation';

export interface GameSettings {
  imposterCount: number; // 1..2 (auto-clamped by player count)
  discussionTimeSec: number; // 15..120
  votingTimeSec: number; // 15..120
  playerSpeed: number; // 240..975 (up to 3x)
  tasksPerCrewmate: number; // 3..8
  killCooldownSec: number; // 12..45
  emergencyMeetingsPerPlayer: number; // 1..3
  anonymousVoting: boolean;
  confirmEjects: boolean;
  enableSpecialRoles: boolean; // Detective & Doctor when >= 5 players
  visualEffects: boolean;
  soundEffects: boolean;
}

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  imposterCount: 1,
  discussionTimeSec: 35,
  votingTimeSec: 30,
  playerSpeed: 480, // ~1.5x snappy default speed
  tasksPerCrewmate: 5,
  killCooldownSec: 22,
  emergencyMeetingsPerPlayer: 1,
  anonymousVoting: false,
  confirmEjects: true,
  enableSpecialRoles: true,
  visualEffects: true,
  soundEffects: true,
};

export interface PublicPlayerState {
  id: string;
  name: string;
  colorId: string;
  accessory: CosmeticAccessory;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  alive: boolean;
  connected: boolean;
  isHost: boolean;
  inVentId: string | null;
  emergencyMeetingsLeft: number;
  hasVoted: boolean;
  protectedGlow?: boolean;
}

export interface DownedBody {
  id: string;
  victimId: string;
  victimName: string;
  colorId: string;
  x: number;
  y: number;
  reported: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColorId: string;
  text: string;
  timestamp: number;
  spectatorOnly: boolean;
  system?: boolean;
}

export interface VoteResultSummary {
  ejectedPlayerId: string | null;
  ejectedPlayerName: string | null;
  ejectedRole: SecretRole | null; // null if anonymous/no reveal
  wasTie: boolean;
  isRevote: boolean;
  voteCounts: Record<string, number>; // targetId or 'SKIP' -> count
  votersByTarget: Record<string, string[]>; // empty if anonymousVoting
}

export interface MatchStats {
  roundsPlayed: number;
  tasksCompleted: number;
  totalTasksRequired: number;
  eliminationsCount: number;
  meetingsCalled: number;
  durationSec: number;
}

export interface FinalRoleReveal {
  playerId: string;
  name: string;
  colorId: string;
  role: SecretRole;
  alive: boolean;
}

export interface VentNode {
  id: string;
  label: string;
  roomId: string;
  x: number;
  y: number;
  connectedTo: string[];
}

export const VENT_NETWORK: VentNode[] = [
  // Engine & Reactor Wing
  { id: 'vent_upper_engine', label: 'Upper Engine Vent', roomId: 'upper_engine', x: 432, y: 262, connectedTo: ['vent_reactor'] },
  { id: 'vent_reactor', label: 'Reactor Vent', roomId: 'reactor', x: 292, y: 807, connectedTo: ['vent_upper_engine', 'vent_lower_engine'] },
  { id: 'vent_lower_engine', label: 'Lower Engine Vent', roomId: 'lower_engine', x: 432, y: 1852, connectedTo: ['vent_reactor'] },

  // MedBay / Electrical / Security Loop
  { id: 'vent_medbay', label: 'MedBay Vent', roomId: 'medbay', x: 1072, y: 832, connectedTo: ['vent_electrical', 'vent_security'] },
  { id: 'vent_electrical', label: 'Electrical Vent', roomId: 'electrical', x: 1492, y: 1582, connectedTo: ['vent_medbay', 'vent_security'] },
  { id: 'vent_security', label: 'Security Vent', roomId: 'security', x: 922, y: 1222, connectedTo: ['vent_medbay', 'vent_electrical'] },

  // Cafeteria <-> Admin Loop
  { id: 'vent_cafeteria', label: 'Cafeteria Vent', roomId: 'cafeteria', x: 2372, y: 562, connectedTo: ['vent_admin'] },
  { id: 'vent_admin', label: 'Admin Vent', roomId: 'admin', x: 2642, y: 1532, connectedTo: ['vent_cafeteria'] },

  // Starboard Wing: Weapons <-> Navigation <-> Shields
  { id: 'vent_weapons', label: 'Weapons Vent', roomId: 'weapons', x: 3092, y: 192, connectedTo: ['vent_nav'] },
  { id: 'vent_nav', label: 'Navigation Vent', roomId: 'navigation', x: 3462, y: 812, connectedTo: ['vent_weapons', 'vent_shields'] },
  { id: 'vent_shields', label: 'Shields Vent', roomId: 'shields', x: 2942, y: 1852, connectedTo: ['vent_nav'] },
];

export interface PrivatePlayerSecrets {
  role: SecretRole;
  fellowImposters: string[]; // player IDs, only populated for Imposters
  assignedTaskIds: string[]; // real tasks for crew, fake task hints for imposters
  completedTaskIds: string[];
  killCooldownRemaining: number;
  sabotageCooldownRemaining: number;
  detectiveUsedThisRound: boolean;
  detectiveResult: { targetId: string; targetName: string; isImposter: boolean } | null;
  doctorUsedThisRound: boolean;
  doctorLastProtectedId: string | null;
  doctorCurrentProtectedId: string | null;
}

export interface ClientRoomSnapshot {
  roomCode: string;
  roomName: string;
  visibility: 'public' | 'private';
  phase: GamePhase;
  roundNumber: number;
  phaseEndsAt: number; // Unix ms timestamp
  meetingCooldownRemaining: number;
  settings: GameSettings;
  players: PublicPlayerState[];
  bodies: DownedBody[];
  doorsOpen: Record<string, boolean>;
  sabotage: {
    kind: SabotageKind;
    startedAt: number;
    expiresAt: number | null; // critical timer for reactor / oxygen
  };
  sharedTasksCompleted: number;
  sharedTasksTotal: number;
  meeting: {
    reason: 'button' | 'report';
    callerId: string;
    callerName: string;
    victimName?: string;
    isRevote: boolean;
    revoteCandidates: string[]; // empty unless tie revote
    results: VoteResultSummary | null;
  } | null;
  chat: ChatMessage[];
  winner: 'CREWMATE' | 'IMPOSTER' | null;
  winReason: string | null;
  finalRoles: FinalRoleReveal[] | null;
  matchStats: MatchStats | null;
  selfId: string;
  selfSecrets: PrivatePlayerSecrets | null;
}

export interface PublicRoomSummary {
  roomCode: string;
  roomName: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  phase: GamePhase;
}

export interface PlayerMotionUpdate {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  seq?: number;
}

export type ClientToServerMessage =
  | {
      type: 'room:create';
      playerName: string;
      roomName: string;
      visibility: 'public' | 'private';
      colorId: string;
      accessory: CosmeticAccessory;
    }
  | {
      type: 'room:join';
      roomCode: string;
      playerName: string;
      colorId: string;
      accessory: CosmeticAccessory;
      sessionToken?: string;
    }
  | {
      type: 'room:reconnect';
      roomCode: string;
      sessionToken: string;
    }
  | { type: 'lobby:update_profile'; colorId: string; accessory: CosmeticAccessory; name?: string }
  | { type: 'lobby:update_settings'; settings: Partial<GameSettings> }
  | { type: 'lobby:start_game' }
  | { type: 'game:move'; x: number; y: number; vx: number; vy: number; facing: number; seq?: number }
  | { type: 'game:toggle_door'; doorId: string }
  | { type: 'game:complete_task'; taskId: string }
  | { type: 'game:eliminate'; targetId: string }
  | { type: 'game:sabotage'; kind: Exclude<SabotageKind, 'none'> }
  | { type: 'game:repair_sabotage' }
  | { type: 'game:vent_enter'; ventId: string }
  | { type: 'game:vent_move'; targetVentId: string }
  | { type: 'game:vent_exit' }
  | { type: 'game:report_body'; bodyId: string }
  | { type: 'game:call_emergency' }
  | { type: 'role:detective_investigate'; targetId: string }
  | { type: 'role:doctor_protect'; targetId: string }
  | { type: 'meeting:chat'; text: string }
  | { type: 'meeting:vote'; targetId: string | 'SKIP' }
  | { type: 'game:play_again' }
  | { type: 'game:return_lobby' };

export type ServerToClientMessage =
  | { type: 'session:assigned'; roomCode: string; playerId: string; sessionToken: string }
  | { type: 'room:state'; snapshot: ClientRoomSnapshot }
  | { type: 'room:motion'; serverTime: number; players: PlayerMotionUpdate[] }
  | { type: 'room:error'; message: string }
  | { type: 'effect:elimination'; victimId: string; x: number; y: number }
  | { type: 'effect:protected'; targetId: string };
