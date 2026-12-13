import crypto from 'node:crypto';
import {
  ORBIT_STATION_MAP,
  ORBITER_COLORS,
} from '../src/map/orbitStationMap.ts';
import { resolveCircleMovement } from '../src/map/collision.ts';
import type { DoorRuntimeState } from '../src/map/types.ts';
import {
  DEFAULT_GAME_SETTINGS,
  VENT_NETWORK,
} from '../src/shared/gameTypes.ts';
import type {
  ChatMessage,
  ClientRoomSnapshot,
  ClientToServerMessage,
  CosmeticAccessory,
  DownedBody,
  FinalRoleReveal,
  GamePhase,
  GameSettings,
  MatchStats,
  PlayerMotionUpdate,
  PrivatePlayerSecrets,
  PublicPlayerState,
  PublicRoomSummary,
  SabotageKind,
  SecretRole,
  ServerToClientMessage,
  VoteResultSummary,
} from '../src/shared/gameTypes.ts';

interface ServerPlayer {
  id: string;
  sessionToken: string;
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
  role: SecretRole;
  assignedTaskIds: string[];
  completedTaskIds: Set<string>;
  killCooldownRemaining: number;
  sabotageCooldownRemaining: number;
  detectiveUsedThisRound: boolean;
  detectiveResult: { targetId: string; targetName: string; isImposter: boolean } | null;
  doctorUsedThisRound: boolean;
  doctorLastProtectedId: string | null;
  doctorCurrentProtectedId: string | null;
  lastChatAt: number;
  lastMoveSeq: number;
  motionDirty: boolean;
}

interface ServerRoom {
  code: string;
  name: string;
  visibility: 'public' | 'private';
  phase: GamePhase;
  roundNumber: number;
  phaseEndsAt: number;
  meetingCooldownRemaining: number;
  settings: GameSettings;
  players: Map<string, ServerPlayer>;
  bodies: DownedBody[];
  doors: Record<string, DoorRuntimeState>;
  sabotage: {
    kind: SabotageKind;
    startedAt: number;
    expiresAt: number | null;
  };
  meeting: {
    reason: 'button' | 'report';
    callerId: string;
    callerName: string;
    victimName?: string;
    isRevote: boolean;
    revoteCandidates: string[];
    votes: Map<string, string>; // voterId -> targetId | 'SKIP'
    results: VoteResultSummary | null;
  } | null;
  chat: ChatMessage[];
  winner: 'CREWMATE' | 'IMPOSTER' | null;
  winReason: string | null;
  matchStartedAt: number;
  eliminationsCount: number;
  meetingsCalled: number;
  emptySince: number | null;
  motionDirty: boolean;
}

export type SendFn = (playerId: string, msg: ServerToClientMessage) => void;

const BANNED_WORDS = ['damn', 'hell', 'shit', 'fuck', 'bitch', 'asshole', 'bastard'];

function sanitizeText(raw: string, maxLen: number): string {
  const cleaned = raw.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
  return cleaned;
}

function moderateChat(raw: string): string {
  let msg = sanitizeText(raw, 200);
  for (const w of BANNED_WORDS) {
    const re = new RegExp(`\\b${w}\\b`, 'gi');
    msg = msg.replace(re, '*'.repeat(w.length));
  }
  return msg;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createDefaultDoors(): Record<string, DoorRuntimeState> {
  const doors: Record<string, DoorRuntimeState> = {};
  for (const d of ORBIT_STATION_MAP.doors) {
    doors[d.id] = {
      isOpen: d.defaultOpen,
      openProgress: d.defaultOpen ? 1 : 0,
    };
  }
  return doors;
}

const REPAIR_PROP_BY_SABOTAGE: Record<Exclude<SabotageKind, 'none'>, string> = {
  reactor: 'p_react_repair',
  oxygen: 'p_hydro_o2_l',
  electrical: 'p_elec_breaker',
  comms: 'p_comms_desk',
  navigation: 'p_nav_helm',
};

export class OrbitGameEngine {
  private rooms = new Map<string, ServerRoom>();
  private socketToPlayer = new Map<string, { roomCode: string; playerId: string }>();
  private sendToPlayer: SendFn;

  constructor(sendToPlayer: SendFn) {
    this.sendToPlayer = sendToPlayer;
  }

  public getPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.visibility !== 'public') continue;
      if (room.phase !== 'LOBBY') continue;
      const connectedPlayers = Array.from(room.players.values()).filter((p) => p.connected);
      if (connectedPlayers.length === 0) continue;
      const host = Array.from(room.players.values()).find((p) => p.isHost) || connectedPlayers[0];
      list.push({
        roomCode: room.code,
        roomName: room.name,
        hostName: host?.name || 'Host',
        playerCount: room.players.size,
        maxPlayers: 10,
        phase: room.phase,
      });
    }
    return list;
  }

  public getRoomSnapshotForPlayer(roomCode: string, playerId: string): ClientRoomSnapshot | null {
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    return this.buildSnapshot(room, playerId);
  }

  public handleDisconnect(socketId: string) {
    const ref = this.socketToPlayer.get(socketId);
    if (!ref) return;
    this.socketToPlayer.delete(socketId);

    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.get(ref.playerId);
    if (!player) return;

    player.connected = false;
    player.vx = 0;
    player.vy = 0;

    // Transfer host immediately if needed
    if (player.isHost) {
      player.isHost = false;
      const nextHost = Array.from(room.players.values()).find((p) => p.connected && p.id !== player.id);
      if (nextHost) {
        nextHost.isHost = true;
        this.pushSystemChat(room, `${nextHost.name} is now the lobby host.`);
      }
    }

    // If lobby and disconnected, remove cleanly after short grace or immediately if never started
    if (room.phase === 'LOBBY') {
      room.players.delete(player.id);
    }

    const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
    if (!anyConnected) {
      room.emptySince = Date.now();
    }

    if (room.phase === 'PLAYING' || room.phase === 'MEETING_VOTING') {
      this.checkVictory(room);
      if (room.phase === 'MEETING_VOTING') {
        this.tryCloseVotingEarly(room);
      }
    }

    this.broadcastRoom(room);
  }

  public handleMessage(
    socketId: string,
    msg: ClientToServerMessage,
    bindSocket: (roomCode: string, playerId: string) => void
  ) {
    if (msg.type === 'room:create') {
      this.createRoom(socketId, msg, bindSocket);
      return;
    }
    if (msg.type === 'room:join') {
      this.joinRoom(socketId, msg, bindSocket);
      return;
    }
    if (msg.type === 'room:reconnect') {
      this.reconnectPlayer(socketId, msg.roomCode, msg.sessionToken, bindSocket);
      return;
    }

    const ref = this.socketToPlayer.get(socketId);
    if (!ref) {
      this.sendError(socketId, 'Not connected to a room.');
      return;
    }
    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.get(ref.playerId);
    if (!player) return;

    switch (msg.type) {
      case 'lobby:update_profile':
        this.updateProfile(room, player, msg.colorId, msg.accessory, msg.name);
        break;
      case 'lobby:update_settings':
        this.updateSettings(room, player, msg.settings);
        break;
      case 'lobby:start_game':
        this.startGame(room, player);
        break;
      case 'game:move':
        this.movePlayer(room, player, msg);
        break;
      case 'game:toggle_door':
        this.toggleDoor(room, player, msg.doorId);
        break;
      case 'game:complete_task':
        this.completeTask(room, player, msg.taskId);
        break;
      case 'game:eliminate':
        this.eliminatePlayer(room, player, msg.targetId);
        break;
      case 'game:sabotage':
        this.triggerSabotage(room, player, msg.kind);
        break;
      case 'game:repair_sabotage':
        this.repairSabotage(room, player);
        break;
      case 'game:vent_enter':
        this.ventEnter(room, player, msg.ventId);
        break;
      case 'game:vent_move':
        this.ventMove(room, player, msg.targetVentId);
        break;
      case 'game:vent_exit':
        this.ventExit(room, player);
        break;
      case 'game:report_body':
        this.reportBody(room, player, msg.bodyId);
        break;
      case 'game:call_emergency':
        this.callEmergency(room, player);
        break;
      case 'role:detective_investigate':
        this.detectiveInvestigate(room, player, msg.targetId);
        break;
      case 'role:doctor_protect':
        this.doctorProtect(room, player, msg.targetId);
        break;
      case 'meeting:chat':
        this.handleChat(room, player, msg.text);
        break;
      case 'meeting:vote':
        this.castVote(room, player, msg.targetId);
        break;
      case 'game:play_again':
        if (player.isHost && room.phase === 'GAME_OVER') {
          this.startGame(room, player);
        }
        break;
      case 'game:return_lobby':
        if (player.isHost && room.phase === 'GAME_OVER') {
          this.returnToLobby(room);
        }
        break;
    }
  }

  public tick(nowMs: number, dtSec: number) {
    for (const [code, room] of this.rooms.entries()) {
      // Clean up abandoned rooms after 60s
      if (room.emptySince !== null && nowMs - room.emptySince > 60_000) {
        this.rooms.delete(code);
        continue;
      }

      if (room.phase === 'ROLE_REVEAL' && nowMs >= room.phaseEndsAt) {
        room.phase = 'PLAYING';
        room.phaseEndsAt = 0;
        this.broadcastRoom(room);
        continue;
      }

      if (room.phase === 'PLAYING') {
        let cooldownTicked = false;
        if (room.meetingCooldownRemaining > 0) {
          const prev = Math.ceil(room.meetingCooldownRemaining);
          room.meetingCooldownRemaining = Math.max(0, room.meetingCooldownRemaining - dtSec);
          if (Math.ceil(room.meetingCooldownRemaining) !== prev) cooldownTicked = true;
        }
        for (const p of room.players.values()) {
          if (p.role === 'IMPOSTER' && p.alive) {
            if (p.killCooldownRemaining > 0) {
              const prev = Math.ceil(p.killCooldownRemaining);
              p.killCooldownRemaining = Math.max(0, p.killCooldownRemaining - dtSec);
              if (Math.ceil(p.killCooldownRemaining) !== prev) cooldownTicked = true;
            }
            if (p.sabotageCooldownRemaining > 0) {
              const prev = Math.ceil(p.sabotageCooldownRemaining);
              p.sabotageCooldownRemaining = Math.max(0, p.sabotageCooldownRemaining - dtSec);
              if (Math.ceil(p.sabotageCooldownRemaining) !== prev) cooldownTicked = true;
            }
          }
        }
        if (cooldownTicked) {
          this.broadcastRoom(room);
        }

        // Check critical sabotage timer expiry (reactor or oxygen)
        if (
          room.sabotage.kind !== 'none' &&
          room.sabotage.expiresAt !== null &&
          nowMs >= room.sabotage.expiresAt
        ) {
          this.finishMatch(
            room,
            'IMPOSTER',
            room.sabotage.kind === 'reactor'
              ? 'Reactor meltdown was not stabilized in time.'
              : 'Station oxygen reserves were depleted.'
          );
          continue;
        }
      }

      if (room.phase === 'MEETING_DISCUSSION' && nowMs >= room.phaseEndsAt) {
        room.phase = 'MEETING_VOTING';
        room.phaseEndsAt = nowMs + room.settings.votingTimeSec * 1000;
        this.broadcastRoom(room);
        continue;
      }

      if (room.phase === 'MEETING_VOTING' && nowMs >= room.phaseEndsAt) {
        this.finalizeVoting(room);
        continue;
      }

      if (room.phase === 'MEETING_RESULTS' && nowMs >= room.phaseEndsAt) {
        this.advanceAfterMeetingResults(room);
      }
    }
  }

  public tickMotion(nowMs: number) {
    for (const room of this.rooms.values()) {
      if (!room.motionDirty) continue;
      room.motionDirty = false;
      if (room.phase !== 'LOBBY' && room.phase !== 'PLAYING') {
        for (const p of room.players.values()) p.motionDirty = false;
        continue;
      }

      const updates: PlayerMotionUpdate[] = [];
      for (const p of room.players.values()) {
        if (!p.motionDirty) continue;
        p.motionDirty = false;
        updates.push({
          id: p.id,
          x: Math.round(p.x * 10) / 10,
          y: Math.round(p.y * 10) / 10,
          vx: Math.round(p.vx),
          vy: Math.round(p.vy),
          facing: Number(p.facing.toFixed(3)),
          seq: p.lastMoveSeq,
        });
      }

      if (updates.length === 0) continue;
      const msg: ServerToClientMessage = {
        type: 'room:motion',
        serverTime: nowMs,
        players: updates,
      };
      for (const p of room.players.values()) {
        if (!p.connected) continue;
        this.sendToPlayer(p.id, msg);
      }
    }
  }

  private createRoom(
    socketId: string,
    msg: Extract<ClientToServerMessage, { type: 'room:create' }>,
    bindSocket: (roomCode: string, playerId: string) => void
  ) {
    const code = this.generateUniqueCode();
    const roomName = sanitizeText(msg.roomName || 'Orbital Cruiser', 28) || 'Orbital Cruiser';
    const playerName = sanitizeText(msg.playerName || 'Crew', 18) || 'Crew';
    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(16).toString('hex');
    const spawn = ORBIT_STATION_MAP.spawns[0];

    const player: ServerPlayer = {
      id: playerId,
      sessionToken,
      name: playerName,
      colorId: this.pickAvailableColor(null, msg.colorId),
      accessory: msg.accessory || 'none',
      x: spawn.position.x,
      y: spawn.position.y,
      vx: 0,
      vy: 0,
      facing: 0,
      alive: true,
      connected: true,
      isHost: true,
      inVentId: null,
      emergencyMeetingsLeft: DEFAULT_GAME_SETTINGS.emergencyMeetingsPerPlayer,
      role: 'CREWMATE',
      assignedTaskIds: [],
      completedTaskIds: new Set(),
      killCooldownRemaining: 0,
      sabotageCooldownRemaining: 0,
      detectiveUsedThisRound: false,
      detectiveResult: null,
      doctorUsedThisRound: false,
      doctorLastProtectedId: null,
      doctorCurrentProtectedId: null,
      lastChatAt: 0,
      lastMoveSeq: 0,
      motionDirty: false,
    };

    const room: ServerRoom = {
      code,
      name: roomName,
      visibility: msg.visibility === 'private' ? 'private' : 'public',
      phase: 'LOBBY',
      roundNumber: 0,
      phaseEndsAt: 0,
      meetingCooldownRemaining: 0,
      settings: { ...DEFAULT_GAME_SETTINGS },
      players: new Map([[playerId, player]]),
      bodies: [],
      doors: createDefaultDoors(),
      sabotage: { kind: 'none', startedAt: 0, expiresAt: null },
      meeting: null,
      chat: [],
      winner: null,
      winReason: null,
      matchStartedAt: 0,
      eliminationsCount: 0,
      meetingsCalled: 0,
      emptySince: null,
      motionDirty: false,
    };

    this.rooms.set(code, room);
    this.socketToPlayer.set(socketId, { roomCode: code, playerId });
    bindSocket(code, playerId);

    this.sendToPlayer(playerId, {
      type: 'session:assigned',
      roomCode: code,
      playerId,
      sessionToken,
    });
    this.pushSystemChat(room, `${player.name} created room ${code}. Minimum 4 players required to launch.`);
    this.broadcastRoom(room);
  }

  private joinRoom(
    socketId: string,
    msg: Extract<ClientToServerMessage, { type: 'room:join' }>,
    bindSocket: (roomCode: string, playerId: string) => void
  ) {
    const code = sanitizeText(msg.roomCode, 10).toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.sendError(socketId, `Room ${code} was not found.`);
      return;
    }

    // Support reconnecting if sessionToken matches an existing player
    if (msg.sessionToken) {
      const existing = Array.from(room.players.values()).find(
        (p) => p.sessionToken === msg.sessionToken
      );
      if (existing) {
        this.attachExistingPlayer(socketId, room, existing, bindSocket);
        return;
      }
    }

    if (room.phase !== 'LOBBY') {
      this.sendError(socketId, 'This match is already in progress.');
      return;
    }
    if (room.players.size >= 10) {
      this.sendError(socketId, 'Room is full (10/10 players).');
      return;
    }

    const playerName = this.dedupeName(room, sanitizeText(msg.playerName || 'Crew', 18) || 'Crew');
    const playerId = crypto.randomUUID();
    const sessionToken = crypto.randomBytes(16).toString('hex');
    const spawn = ORBIT_STATION_MAP.spawns[room.players.size % 8];

    const player: ServerPlayer = {
      id: playerId,
      sessionToken,
      name: playerName,
      colorId: this.pickAvailableColor(room, msg.colorId),
      accessory: msg.accessory || 'none',
      x: spawn.position.x,
      y: spawn.position.y,
      vx: 0,
      vy: 0,
      facing: 0,
      alive: true,
      connected: true,
      isHost: room.players.size === 0,
      inVentId: null,
      emergencyMeetingsLeft: room.settings.emergencyMeetingsPerPlayer,
      role: 'CREWMATE',
      assignedTaskIds: [],
      completedTaskIds: new Set(),
      killCooldownRemaining: 0,
      sabotageCooldownRemaining: 0,
      detectiveUsedThisRound: false,
      detectiveResult: null,
      doctorUsedThisRound: false,
      doctorLastProtectedId: null,
      doctorCurrentProtectedId: null,
      lastChatAt: 0,
      lastMoveSeq: 0,
      motionDirty: false,
    };

    room.players.set(playerId, player);
    room.emptySince = null;
    this.socketToPlayer.set(socketId, { roomCode: code, playerId });
    bindSocket(code, playerId);

    this.sendToPlayer(playerId, {
      type: 'session:assigned',
      roomCode: code,
      playerId,
      sessionToken,
    });
    this.pushSystemChat(room, `${player.name} boarded the ship.`);
    this.broadcastRoom(room);
  }

  private reconnectPlayer(
    socketId: string,
    roomCode: string,
    sessionToken: string,
    bindSocket: (roomCode: string, playerId: string) => void
  ) {
    const code = sanitizeText(roomCode, 10).toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      this.sendError(socketId, 'Session expired: room no longer exists.');
      return;
    }
    const existing = Array.from(room.players.values()).find((p) => p.sessionToken === sessionToken);
    if (!existing) {
      this.sendError(socketId, 'Session expired: player record not found.');
      return;
    }
    this.attachExistingPlayer(socketId, room, existing, bindSocket);
  }

  private attachExistingPlayer(
    socketId: string,
    room: ServerRoom,
    player: ServerPlayer,
    bindSocket: (roomCode: string, playerId: string) => void
  ) {
    player.connected = true;
    room.emptySince = null;
    const hasHost = Array.from(room.players.values()).some((p) => p.connected && p.isHost);
    if (!hasHost) {
      player.isHost = true;
    }
    for (const [oldSockId, ref] of this.socketToPlayer.entries()) {
      if (ref.playerId === player.id && oldSockId !== socketId) {
        this.socketToPlayer.delete(oldSockId);
      }
    }
    this.socketToPlayer.set(socketId, { roomCode: room.code, playerId: player.id });
    bindSocket(room.code, player.id);

    this.sendToPlayer(player.id, {
      type: 'session:assigned',
      roomCode: room.code,
      playerId: player.id,
      sessionToken: player.sessionToken,
    });
    this.broadcastRoom(room);
  }

  private updateProfile(
    room: ServerRoom,
    player: ServerPlayer,
    colorId: string,
    accessory: CosmeticAccessory,
    name?: string
  ) {
    if (room.phase !== 'LOBBY') return;
    if (name) {
      const cleaned = sanitizeText(name, 18);
      if (cleaned && cleaned !== player.name) {
        player.name = this.dedupeName(room, cleaned);
      }
    }
    const colorTaken = Array.from(room.players.values()).some(
      (p) => p.id !== player.id && p.colorId === colorId
    );
    if (!colorTaken && ORBITER_COLORS.some((c) => c.id === colorId)) {
      player.colorId = colorId;
    }
    player.accessory = accessory;
    this.broadcastRoom(room);
  }

  private updateSettings(room: ServerRoom, player: ServerPlayer, patch: Partial<GameSettings>) {
    if (room.phase !== 'LOBBY' || !player.isHost) return;
    const s = room.settings;
    if (typeof patch.imposterCount === 'number') {
      s.imposterCount = Math.max(1, Math.min(2, Math.round(patch.imposterCount)));
    }
    if (typeof patch.discussionTimeSec === 'number') {
      s.discussionTimeSec = Math.max(15, Math.min(120, Math.round(patch.discussionTimeSec)));
    }
    if (typeof patch.votingTimeSec === 'number') {
      s.votingTimeSec = Math.max(15, Math.min(120, Math.round(patch.votingTimeSec)));
    }
    if (typeof patch.playerSpeed === 'number') {
      s.playerSpeed = Math.max(240, Math.min(975, Math.round(patch.playerSpeed)));
    }
    if (typeof patch.tasksPerCrewmate === 'number') {
      s.tasksPerCrewmate = Math.max(3, Math.min(8, Math.round(patch.tasksPerCrewmate)));
    }
    if (typeof patch.killCooldownSec === 'number') {
      s.killCooldownSec = Math.max(12, Math.min(45, Math.round(patch.killCooldownSec)));
    }
    if (typeof patch.emergencyMeetingsPerPlayer === 'number') {
      s.emergencyMeetingsPerPlayer = Math.max(1, Math.min(3, Math.round(patch.emergencyMeetingsPerPlayer)));
    }
    if (typeof patch.anonymousVoting === 'boolean') s.anonymousVoting = patch.anonymousVoting;
    if (typeof patch.confirmEjects === 'boolean') s.confirmEjects = patch.confirmEjects;
    if (typeof patch.enableSpecialRoles === 'boolean') s.enableSpecialRoles = patch.enableSpecialRoles;
    if (typeof patch.visualEffects === 'boolean') s.visualEffects = patch.visualEffects;
    if (typeof patch.soundEffects === 'boolean') s.soundEffects = patch.soundEffects;

    this.broadcastRoom(room);
  }

  private startGame(room: ServerRoom, caller: ServerPlayer) {
    if (!caller.isHost) return;
    const players = Array.from(room.players.values());
    if (players.length < 4) {
      this.sendToPlayer(caller.id, {
        type: 'room:error',
        message: 'At least 4 players are required to start a match.',
      });
      return;
    }

    // Balanced Imposter calculation: 4-6 -> max 1 (or clamped < half), 7-10 -> up to 2
    const maxAllowedImposters = players.length >= 7 ? 2 : 1;
    const imposterCount = Math.min(room.settings.imposterCount, maxAllowedImposters);

    const shuffled = shuffle(players);
    const imposters = new Set(shuffled.slice(0, imposterCount).map((p) => p.id));
    const crewPool = shuffled.slice(imposterCount);

    let detectiveId: string | null = null;
    let doctorId: string | null = null;
    // Assign special roles only when player count supports balanced gameplay (>= 5 players & >= 4 crewmates)
    if (room.settings.enableSpecialRoles && crewPool.length >= 4) {
      detectiveId = crewPool[0].id;
      doctorId = crewPool[1].id;
    }

    const allTaskIds = ORBIT_STATION_MAP.tasks.map((t) => t.id);
    const cafeSpawns = ORBIT_STATION_MAP.spawns.slice(0, 8);
    const wingSpawns = ORBIT_STATION_MAP.spawns.slice(8);
    const allSpawns = [...cafeSpawns, ...wingSpawns];

    room.roundNumber = 1;
    room.bodies = [];
    room.doors = createDefaultDoors();
    room.sabotage = { kind: 'none', startedAt: 0, expiresAt: null };
    room.meeting = null;
    room.chat = [];
    room.winner = null;
    room.winReason = null;
    room.matchStartedAt = Date.now();
    room.eliminationsCount = 0;
    room.meetingsCalled = 0;
    room.meetingCooldownRemaining = 12;

    players.forEach((p, idx) => {
      p.alive = true;
      p.inVentId = null;
      p.vx = 0;
      p.vy = 0;
      p.emergencyMeetingsLeft = room.settings.emergencyMeetingsPerPlayer;
      p.completedTaskIds = new Set();
      p.detectiveUsedThisRound = false;
      p.detectiveResult = null;
      p.doctorUsedThisRound = false;
      p.doctorLastProtectedId = null;
      p.doctorCurrentProtectedId = null;

      if (imposters.has(p.id)) {
        p.role = 'IMPOSTER';
        p.killCooldownRemaining = Math.min(14, room.settings.killCooldownSec);
        p.sabotageCooldownRemaining = 10;
      } else if (p.id === detectiveId) {
        p.role = 'DETECTIVE';
      } else if (p.id === doctorId) {
        p.role = 'DOCTOR';
      } else {
        p.role = 'CREWMATE';
      }

      p.assignedTaskIds = shuffle(allTaskIds).slice(0, room.settings.tasksPerCrewmate);
      const sp = allSpawns[idx % allSpawns.length];
      p.x = sp.position.x;
      p.y = sp.position.y;
    });

    room.phase = 'ROLE_REVEAL';
    room.phaseEndsAt = Date.now() + 4500;
    this.broadcastRoom(room);
  }

  private returnToLobby(room: ServerRoom) {
    room.phase = 'LOBBY';
    room.roundNumber = 0;
    room.bodies = [];
    room.doors = createDefaultDoors();
    room.sabotage = { kind: 'none', startedAt: 0, expiresAt: null };
    room.meeting = null;
    room.winner = null;
    room.winReason = null;
    let idx = 0;
    for (const p of room.players.values()) {
      const sp = ORBIT_STATION_MAP.spawns[idx % 8];
      p.x = sp.position.x;
      p.y = sp.position.y;
      p.vx = 0;
      p.vy = 0;
      p.alive = true;
      p.inVentId = null;
      p.role = 'CREWMATE';
      p.assignedTaskIds = [];
      p.completedTaskIds = new Set();
      idx++;
    }
    this.broadcastRoom(room);
  }

  private movePlayer(
    room: ServerRoom,
    player: ServerPlayer,
    msg: Extract<ClientToServerMessage, { type: 'game:move' }>
  ) {
    if (room.phase !== 'LOBBY' && room.phase !== 'PLAYING') return;
    if (player.inVentId) return;
    if (!Number.isFinite(msg.x) || !Number.isFinite(msg.y)) return;

    const maxStep = (room.settings.playerSpeed * 0.45) + 55;
    const dx = msg.x - player.x;
    const dy = msg.y - player.y;
    const dist = Math.hypot(dx, dy);

    let targetX = msg.x;
    let targetY = msg.y;
    if (dist > maxStep) {
      targetX = player.x + (dx / dist) * maxStep;
      targetY = player.y + (dy / dist) * maxStep;
    }

    if (player.alive) {
      const resolved = resolveCircleMovement(
        { x: player.x, y: player.y },
        { x: targetX, y: targetY },
        17,
        ORBIT_STATION_MAP,
        room.doors
      );
      player.x = resolved.x;
      player.y = resolved.y;
    } else {
      // Eliminated spectators float freely within ship bounds
      player.x = Math.max(40, Math.min(ORBIT_STATION_MAP.width - 40, targetX));
      player.y = Math.max(40, Math.min(ORBIT_STATION_MAP.height - 40, targetY));
    }

    player.vx = Number.isFinite(msg.vx) ? Math.max(-500, Math.min(500, msg.vx)) : 0;
    player.vy = Number.isFinite(msg.vy) ? Math.max(-500, Math.min(500, msg.vy)) : 0;
    player.facing = Number.isFinite(msg.facing) ? msg.facing : player.facing;
    if (typeof msg.seq === 'number' && Number.isFinite(msg.seq)) {
      player.lastMoveSeq = msg.seq;
    }
    player.motionDirty = true;
    room.motionDirty = true;
  }

  private toggleDoor(room: ServerRoom, player: ServerPlayer, doorId: string) {
    if ((room.phase !== 'LOBBY' && room.phase !== 'PLAYING') || !player.alive || player.inVentId) {
      return;
    }
    const door = ORBIT_STATION_MAP.doors.find((d) => d.id === doorId);
    if (!door) return;
    const cx = door.bounds.x + door.bounds.w / 2;
    const cy = door.bounds.y + door.bounds.h / 2;
    const maxRange = Math.max(door.bounds.w, door.bounds.h) * 0.55 + 85;
    if (Math.hypot(player.x - cx, player.y - cy) > maxRange) return;

    const st = room.doors[doorId];
    if (!st) return;
    st.isOpen = !st.isOpen;
    st.openProgress = st.isOpen ? 1 : 0;
    this.broadcastRoom(room);
  }

  private completeTask(room: ServerRoom, player: ServerPlayer, taskId: string) {
    if (room.phase !== 'PLAYING' || !player.alive) return;
    if (player.role === 'IMPOSTER') return; // Imposters only pretend; never count toward crew progress
    if (!player.assignedTaskIds.includes(taskId)) return;
    if (player.completedTaskIds.has(taskId)) return;

    const task = ORBIT_STATION_MAP.tasks.find((t) => t.id === taskId);
    if (!task) return;
    if (Math.hypot(player.x - task.position.x, player.y - task.position.y) > task.radius + 55) {
      return;
    }

    player.completedTaskIds.add(taskId);
    this.checkVictory(room);
    this.broadcastRoom(room);
  }

  private eliminatePlayer(room: ServerRoom, killer: ServerPlayer, targetId: string) {
    if (room.phase !== 'PLAYING' || !killer.alive || killer.role !== 'IMPOSTER') return;
    if (killer.inVentId || killer.killCooldownRemaining > 0) return;

    const target = room.players.get(targetId);
    if (!target || !target.alive || target.role === 'IMPOSTER') return;
    if (Math.hypot(killer.x - target.x, killer.y - target.y) > 145) return;

    // Check if any living Doctor protected target this round
    const protectedByDoc = Array.from(room.players.values()).some(
      (p) => p.alive && p.role === 'DOCTOR' && p.doctorCurrentProtectedId === target.id
    );
    if (protectedByDoc) {
      killer.killCooldownRemaining = room.settings.killCooldownSec;
      this.sendToPlayer(killer.id, { type: 'effect:protected', targetId: target.id });
      this.sendToPlayer(target.id, { type: 'effect:protected', targetId: target.id });
      this.broadcastRoom(room);
      return;
    }

    target.alive = false;
    target.vx = 0;
    target.vy = 0;
    killer.killCooldownRemaining = room.settings.killCooldownSec;
    room.eliminationsCount += 1;

    room.bodies.push({
      id: crypto.randomUUID(),
      victimId: target.id,
      victimName: target.name,
      colorId: target.colorId,
      x: target.x,
      y: target.y,
      reported: false,
    });

    for (const p of room.players.values()) {
      this.sendToPlayer(p.id, {
        type: 'effect:elimination',
        victimId: target.id,
        x: target.x,
        y: target.y,
      });
    }

    this.checkVictory(room);
    this.broadcastRoom(room);
  }

  private triggerSabotage(
    room: ServerRoom,
    actor: ServerPlayer,
    kind: Exclude<SabotageKind, 'none'>
  ) {
    if (room.phase !== 'PLAYING' || !actor.alive || actor.role !== 'IMPOSTER') return;
    if (room.sabotage.kind !== 'none' || actor.sabotageCooldownRemaining > 0) return;

    const now = Date.now();
    const isCritical = kind === 'reactor' || kind === 'oxygen';
    room.sabotage = {
      kind,
      startedAt: now,
      expiresAt: isCritical ? now + 45_000 : null,
    };

    for (const p of room.players.values()) {
      if (p.role === 'IMPOSTER') {
        p.sabotageCooldownRemaining = 25;
      }
    }
    this.broadcastRoom(room);
  }

  private repairSabotage(room: ServerRoom, player: ServerPlayer) {
    if (room.phase !== 'PLAYING' || !player.alive || room.sabotage.kind === 'none') return;
    const propId = REPAIR_PROP_BY_SABOTAGE[room.sabotage.kind];
    const prop = ORBIT_STATION_MAP.props.find((p) => p.id === propId);
    if (!prop) return;

    const cx = prop.bounds.x + prop.bounds.w / 2;
    const cy = prop.bounds.y + prop.bounds.h / 2;
    if (Math.hypot(player.x - cx, player.y - cy) > 200) return;

    room.sabotage = { kind: 'none', startedAt: 0, expiresAt: null };
    this.broadcastRoom(room);
  }

  private ventEnter(room: ServerRoom, player: ServerPlayer, ventId: string) {
    if (room.phase !== 'PLAYING' || !player.alive || player.role !== 'IMPOSTER') return;
    if (player.inVentId) return;
    const vent = VENT_NETWORK.find((v) => v.id === ventId);
    if (!vent) return;
    if (Math.hypot(player.x - vent.x, player.y - vent.y) > 110) return;

    player.inVentId = vent.id;
    player.x = vent.x;
    player.y = vent.y;
    player.vx = 0;
    player.vy = 0;
    this.broadcastRoom(room);
  }

  private ventMove(room: ServerRoom, player: ServerPlayer, targetVentId: string) {
    if (room.phase !== 'PLAYING' || !player.alive || player.role !== 'IMPOSTER') return;
    if (!player.inVentId) return;
    const current = VENT_NETWORK.find((v) => v.id === player.inVentId);
    const target = VENT_NETWORK.find((v) => v.id === targetVentId);
    if (!current || !target || !current.connectedTo.includes(target.id)) return;

    player.inVentId = target.id;
    player.x = target.x;
    player.y = target.y;
    this.broadcastRoom(room);
  }

  private ventExit(room: ServerRoom, player: ServerPlayer) {
    if (room.phase !== 'PLAYING' || !player.alive || player.role !== 'IMPOSTER') return;
    if (!player.inVentId) return;
    player.inVentId = null;
    this.broadcastRoom(room);
  }

  private detectiveInvestigate(room: ServerRoom, player: ServerPlayer, targetId: string) {
    if (room.phase !== 'PLAYING' || !player.alive || player.role !== 'DETECTIVE') return;
    if (player.detectiveUsedThisRound) return;
    const target = room.players.get(targetId);
    if (!target || !target.alive || target.id === player.id) return;
    if (Math.hypot(player.x - target.x, player.y - target.y) > 180) return;

    player.detectiveUsedThisRound = true;
    player.detectiveResult = {
      targetId: target.id,
      targetName: target.name,
      isImposter: target.role === 'IMPOSTER',
    };
    this.broadcastRoom(room);
  }

  private doctorProtect(room: ServerRoom, player: ServerPlayer, targetId: string) {
    if (room.phase !== 'PLAYING' || !player.alive || player.role !== 'DOCTOR') return;
    if (player.doctorUsedThisRound) return;
    if (player.doctorLastProtectedId === targetId) return;
    const target = room.players.get(targetId);
    if (!target || !target.alive) return;

    player.doctorUsedThisRound = true;
    player.doctorCurrentProtectedId = target.id;
    this.broadcastRoom(room);
  }

  private reportBody(room: ServerRoom, reporter: ServerPlayer, bodyId: string) {
    if (room.phase !== 'PLAYING' || !reporter.alive || reporter.inVentId) return;
    const body = room.bodies.find((b) => b.id === bodyId && !b.reported);
    if (!body) return;
    if (Math.hypot(reporter.x - body.x, reporter.y - body.y) > 165) return;

    body.reported = true;
    this.beginMeeting(room, 'report', reporter, body.victimName);
  }

  private callEmergency(room: ServerRoom, caller: ServerPlayer) {
    if (room.phase !== 'PLAYING' || !caller.alive || caller.inVentId) return;
    if (caller.emergencyMeetingsLeft <= 0 || room.meetingCooldownRemaining > 0) return;
    if (room.sabotage.kind === 'reactor' || room.sabotage.kind === 'oxygen') return;

    const table = ORBIT_STATION_MAP.props.find((p) => p.id === 'p_cafe_briefing');
    if (!table) return;
    const cx = table.bounds.x + table.bounds.w / 2;
    const cy = table.bounds.y + table.bounds.h / 2;
    if (Math.hypot(caller.x - cx, caller.y - cy) > 235) return;

    caller.emergencyMeetingsLeft -= 1;
    this.beginMeeting(room, 'button', caller);
  }

  private beginMeeting(
    room: ServerRoom,
    reason: 'button' | 'report',
    caller: ServerPlayer,
    victimName?: string
  ) {
    // Clear active sabotage so station doesn't melt down mid-discussion
    room.sabotage = { kind: 'none', startedAt: 0, expiresAt: null };
    room.bodies = [];
    room.meetingsCalled += 1;

    for (const p of room.players.values()) {
      p.inVentId = null;
      p.vx = 0;
      p.vy = 0;
    }

    room.meeting = {
      reason,
      callerId: caller.id,
      callerName: caller.name,
      victimName,
      isRevote: false,
      revoteCandidates: [],
      votes: new Map(),
      results: null,
    };

    room.phase = 'MEETING_DISCUSSION';
    room.phaseEndsAt = Date.now() + room.settings.discussionTimeSec * 1000;
    this.pushSystemChat(
      room,
      reason === 'report'
        ? `${caller.name} reported ${victimName}'s downed suit.`
        : `${caller.name} called an Emergency Briefing!`
    );
    this.broadcastRoom(room);
  }

  private handleChat(room: ServerRoom, player: ServerPlayer, rawText: string) {
    const now = Date.now();
    if (now - player.lastChatAt < 350) return;
    const text = moderateChat(rawText);
    if (!text) return;
    player.lastChatAt = now;

    // During active matches & meetings, eliminated players can only chat with fellow spectators
    const spectatorOnly =
      !player.alive &&
      room.phase !== 'LOBBY' &&
      room.phase !== 'GAME_OVER';

    room.chat.push({
      id: crypto.randomUUID(),
      senderId: player.id,
      senderName: player.name,
      senderColorId: player.colorId,
      text,
      timestamp: now,
      spectatorOnly,
    });
    if (room.chat.length > 80) {
      room.chat.shift();
    }
    this.broadcastRoom(room);
  }

  private castVote(room: ServerRoom, player: ServerPlayer, targetId: string | 'SKIP') {
    if (room.phase !== 'MEETING_VOTING' || !room.meeting || !player.alive) return;
    if (room.meeting.votes.has(player.id)) return; // Prevent duplicate votes

    if (targetId !== 'SKIP') {
      const target = room.players.get(targetId);
      if (!target || !target.alive) return;
      if (room.meeting.isRevote && !room.meeting.revoteCandidates.includes(targetId)) {
        return;
      }
    }

    room.meeting.votes.set(player.id, targetId);
    this.tryCloseVotingEarly(room);
    this.broadcastRoom(room);
  }

  private tryCloseVotingEarly(room: ServerRoom) {
    if (room.phase !== 'MEETING_VOTING' || !room.meeting) return;
    const aliveConnected = Array.from(room.players.values()).filter((p) => p.alive && p.connected);
    if (aliveConnected.length === 0) return;
    const allVoted = aliveConnected.every((p) => room.meeting!.votes.has(p.id));
    if (allVoted) {
      this.finalizeVoting(room);
    }
  }

  private finalizeVoting(room: ServerRoom) {
    const meeting = room.meeting;
    if (!meeting) return;

    const counts: Record<string, number> = {};
    const votersByTarget: Record<string, string[]> = {};

    for (const [voterId, target] of meeting.votes.entries()) {
      counts[target] = (counts[target] || 0) + 1;
      if (!room.settings.anonymousVoting) {
        if (!votersByTarget[target]) votersByTarget[target] = [];
        votersByTarget[target].push(voterId);
      }
    }

    let topCount = 0;
    let topKeys: string[] = [];
    for (const [key, count] of Object.entries(counts)) {
      if (count > topCount) {
        topCount = count;
        topKeys = [key];
      } else if (count === topCount) {
        topKeys.push(key);
      }
    }

    const isTie = topKeys.length !== 1 || topCount === 0;
    const winnerKey = isTie ? null : topKeys[0];

    // If tied on first vote among candidates (and not solely SKIP), trigger 1 revote!
    if (isTie && !meeting.isRevote && topKeys.length > 1) {
      const candidates = topKeys.filter((k) => k !== 'SKIP');
      if (candidates.length >= 2) {
        meeting.isRevote = true;
        meeting.revoteCandidates = candidates;
        meeting.votes.clear();
        room.phase = 'MEETING_VOTING';
        room.phaseEndsAt = Date.now() + Math.min(20, room.settings.votingTimeSec) * 1000;
        this.pushSystemChat(room, 'Vote tied! Conducting one tie-breaker revote.');
        this.broadcastRoom(room);
        return;
      }
    }

    let ejectedPlayer: ServerPlayer | null = null;
    if (winnerKey && winnerKey !== 'SKIP') {
      ejectedPlayer = room.players.get(winnerKey) || null;
      if (ejectedPlayer && ejectedPlayer.alive) {
        ejectedPlayer.alive = false;
      }
    }

    meeting.results = {
      ejectedPlayerId: ejectedPlayer ? ejectedPlayer.id : null,
      ejectedPlayerName: ejectedPlayer ? ejectedPlayer.name : null,
      ejectedRole:
        ejectedPlayer && room.settings.confirmEjects ? ejectedPlayer.role : null,
      wasTie: isTie,
      isRevote: meeting.isRevote,
      voteCounts: counts,
      votersByTarget,
    };

    room.phase = 'MEETING_RESULTS';
    room.phaseEndsAt = Date.now() + 5500;
    this.broadcastRoom(room);
  }

  private advanceAfterMeetingResults(room: ServerRoom) {
    if (this.checkVictory(room)) {
      this.broadcastRoom(room);
      return;
    }

    // Prepare next round
    room.roundNumber += 1;
    room.meeting = null;
    room.meetingCooldownRemaining = 15;
    let spawnIdx = 0;
    for (const p of room.players.values()) {
      const sp = ORBIT_STATION_MAP.spawns[spawnIdx % 8];
      p.x = sp.position.x;
      p.y = sp.position.y;
      p.vx = 0;
      p.vy = 0;
      p.inVentId = null;
      p.detectiveUsedThisRound = false;
      p.doctorUsedThisRound = false;
      p.doctorLastProtectedId = p.doctorCurrentProtectedId;
      p.doctorCurrentProtectedId = null;
      if (p.role === 'IMPOSTER') {
        p.killCooldownRemaining = room.settings.killCooldownSec;
      }
      spawnIdx++;
    }

    room.phase = 'PLAYING';
    room.phaseEndsAt = 0;
    this.broadcastRoom(room);
  }

  private checkVictory(room: ServerRoom): boolean {
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return false;

    const allPlayers = Array.from(room.players.values());
    const aliveImposters = allPlayers.filter((p) => p.alive && p.role === 'IMPOSTER');
    const aliveCrew = allPlayers.filter((p) => p.alive && p.role !== 'IMPOSTER');

    if (aliveImposters.length === 0) {
      this.finishMatch(room, 'CREWMATE', 'All Imposters were ejected from the station.');
      return true;
    }

    if (aliveImposters.length >= aliveCrew.length) {
      this.finishMatch(room, 'IMPOSTER', 'Imposters reached numerical parity with the surviving crew.');
      return true;
    }

    const { completed, total } = this.computeTaskProgress(room);
    if (total > 0 && completed >= total) {
      this.finishMatch(room, 'CREWMATE', 'All orbital crew tasks were verified and completed.');
      return true;
    }

    return false;
  }

  private finishMatch(room: ServerRoom, winner: 'CREWMATE' | 'IMPOSTER', reason: string) {
    room.phase = 'GAME_OVER';
    room.phaseEndsAt = 0;
    room.winner = winner;
    room.winReason = reason;
    room.sabotage = { kind: 'none', startedAt: 0, expiresAt: null };
    this.broadcastRoom(room);
  }

  private computeTaskProgress(room: ServerRoom): { completed: number; total: number } {
    let completed = 0;
    let total = 0;
    for (const p of room.players.values()) {
      if (p.role !== 'IMPOSTER') {
        total += p.assignedTaskIds.length;
        completed += p.completedTaskIds.size;
      }
    }
    return { completed, total };
  }

  private buildSnapshot(room: ServerRoom, viewerId: string): ClientRoomSnapshot {
    const viewer = room.players.get(viewerId);
    const { completed, total } = this.computeTaskProgress(room);
    const imposters = Array.from(room.players.values())
      .filter((p) => p.role === 'IMPOSTER')
      .map((p) => p.id);

    const players: PublicPlayerState[] = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      colorId: p.colorId,
      accessory: p.accessory,
      x: p.x,
      y: p.y,
      vx: p.vx,
      vy: p.vy,
      facing: p.facing,
      alive: p.alive,
      connected: p.connected,
      isHost: p.isHost,
      inVentId: p.inVentId,
      emergencyMeetingsLeft: p.emergencyMeetingsLeft,
      hasVoted: room.meeting ? room.meeting.votes.has(p.id) : false,
      protectedGlow:
        viewer?.role === 'DOCTOR' && viewer.doctorCurrentProtectedId === p.id,
    }));

    let selfSecrets: PrivatePlayerSecrets | null = null;
    if (viewer && room.phase !== 'LOBBY') {
      selfSecrets = {
        role: viewer.role,
        fellowImposters: viewer.role === 'IMPOSTER' ? imposters : [],
        assignedTaskIds: viewer.assignedTaskIds,
        completedTaskIds: Array.from(viewer.completedTaskIds),
        killCooldownRemaining: Math.ceil(viewer.killCooldownRemaining),
        sabotageCooldownRemaining: Math.ceil(viewer.sabotageCooldownRemaining),
        detectiveUsedThisRound: viewer.detectiveUsedThisRound,
        detectiveResult: viewer.detectiveResult,
        doctorUsedThisRound: viewer.doctorUsedThisRound,
        doctorLastProtectedId: viewer.doctorLastProtectedId,
        doctorCurrentProtectedId: viewer.doctorCurrentProtectedId,
      };
    }

    const doorsOpen: Record<string, boolean> = {};
    for (const [id, st] of Object.entries(room.doors)) {
      doorsOpen[id] = st.isOpen;
    }

    // Spectators (dead players) and Game Over see spectator chat; living players only see living/system chat
    const canSeeSpectatorChat = !viewer?.alive || room.phase === 'GAME_OVER';
    const visibleChat = room.chat.filter((m) => !m.spectatorOnly || canSeeSpectatorChat);

    const finalRoles: FinalRoleReveal[] | null =
      room.phase === 'GAME_OVER'
        ? Array.from(room.players.values()).map((p) => ({
            playerId: p.id,
            name: p.name,
            colorId: p.colorId,
            role: p.role,
            alive: p.alive,
          }))
        : null;

    const matchStats: MatchStats | null =
      room.phase === 'GAME_OVER'
        ? {
            roundsPlayed: room.roundNumber,
            tasksCompleted: completed,
            totalTasksRequired: total,
            eliminationsCount: room.eliminationsCount,
            meetingsCalled: room.meetingsCalled,
            durationSec: Math.max(1, Math.round((Date.now() - room.matchStartedAt) / 1000)),
          }
        : null;

    return {
      roomCode: room.code,
      roomName: room.name,
      visibility: room.visibility,
      phase: room.phase,
      roundNumber: room.roundNumber,
      phaseEndsAt: room.phaseEndsAt,
      meetingCooldownRemaining: Math.ceil(room.meetingCooldownRemaining),
      settings: room.settings,
      players,
      bodies: room.bodies,
      doorsOpen,
      sabotage: room.sabotage,
      sharedTasksCompleted: completed,
      sharedTasksTotal: total,
      meeting: room.meeting
        ? {
            reason: room.meeting.reason,
            callerId: room.meeting.callerId,
            callerName: room.meeting.callerName,
            victimName: room.meeting.victimName,
            isRevote: room.meeting.isRevote,
            revoteCandidates: room.meeting.revoteCandidates,
            results: room.meeting.results,
          }
        : null,
      chat: visibleChat,
      winner: room.winner,
      winReason: room.winReason,
      finalRoles,
      matchStats,
      selfId: viewerId,
      selfSecrets,
    };
  }

  private broadcastRoom(room: ServerRoom) {
    for (const player of room.players.values()) {
      if (!player.connected) continue;
      this.sendToPlayer(player.id, {
        type: 'room:state',
        snapshot: this.buildSnapshot(room, player.id),
      });
    }
  }

  private pushSystemChat(room: ServerRoom, text: string) {
    room.chat.push({
      id: crypto.randomUUID(),
      senderId: 'system',
      senderName: 'ORBIT SYSTEM',
      senderColorId: 'cyan',
      text,
      timestamp: Date.now(),
      spectatorOnly: false,
      system: true,
    });
  }

  private sendError(socketId: string, message: string) {
    this.sendToPlayer(socketId, { type: 'room:error', message });
  }

  private generateUniqueCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    do {
      code = Array.from({ length: 6 }, () => chars[crypto.randomInt(0, chars.length)]).join('');
    } while (this.rooms.has(code));
    return code;
  }

  private pickAvailableColor(room: ServerRoom | null, preferred: string): string {
    const taken = new Set(room ? Array.from(room.players.values()).map((p) => p.colorId) : []);
    if (ORBITER_COLORS.some((c) => c.id === preferred) && !taken.has(preferred)) {
      return preferred;
    }
    const free = ORBITER_COLORS.find((c) => !taken.has(c.id));
    return free ? free.id : ORBITER_COLORS[0].id;
  }

  private dedupeName(room: ServerRoom, base: string): string {
    const existing = new Set(Array.from(room.players.values()).map((p) => p.name.toLowerCase()));
    if (!existing.has(base.toLowerCase())) return base;
    let n = 2;
    while (existing.has(`${base} ${n}`.toLowerCase())) n++;
    return `${base} ${n}`;
  }
}
