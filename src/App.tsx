import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Eye,
  HeartPulse,
  ListChecks,
  LogOut,
  Map as MapIcon,
  Megaphone,
  Search,
  Shield,
  Skull,
  Smartphone,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { ORBIT_STATION_MAP, ORBITER_COLORS } from './map/orbitStationMap';
import {
  getNearestInteractable,
  getZoneLabelAtPosition,
  NearbyInteractable,
  resolveCircleMovement,
} from './map/collision';
import {
  OrbitMapRenderer,
  Particle,
  RenderPlayerState,
} from './map/renderer';
import { DoorRuntimeState, MapVector2, PropDef, TaskDef } from './map/types';
import { orbitAudio } from './map/audio';
import { Minimap } from './components/Minimap';
import { TaskModal } from './components/TaskModal';
import { TouchControls, TouchExtraAction } from './components/TouchControls';
import { InteractiveConsoleModal } from './components/InteractiveConsoleModal';
import { EntryPortal, LobbyDock } from './components/LobbyHome';
import { RoleRevealOverlay } from './components/RoleRevealOverlay';
import { MeetingModal } from './components/MeetingModal';
import { SabotageMenuModal } from './components/SabotageMenuModal';
import { GameOverModal } from './components/GameOverModal';
import { VENT_NETWORK } from './shared/gameTypes';
import type {
  ClientRoomSnapshot,
  ClientToServerMessage,
  CosmeticAccessory,
  DownedBody,
  PlayerMotionUpdate,
  PublicPlayerState,
  SabotageKind,
  ServerToClientMessage,
  VentNode,
} from './shared/gameTypes';

const SESSION_KEY = 'orbit_imposterverse_session_v1';
const PROFILE_KEY = 'orbit_imposterverse_profile_v1';
const PLAYER_RADIUS = 17;

const SABOTAGE_ROOM_ID: Record<Exclude<SabotageKind, 'none'>, string> = {
  reactor: 'reactor',
  oxygen: 'o2',
  electrical: 'electrical',
  comms: 'comms',
  navigation: 'navigation',
};

const SABOTAGE_HINT: Record<Exclude<SabotageKind, 'none'>, string> = {
  reactor: 'REACTOR MELTDOWN — Stabilize Core in Reactor',
  oxygen: 'OXYGEN DEPLETION — Purge O2 Scrubber in O2',
  electrical: 'ELECTRICAL BLACKOUT — Reset Breakers in Electrical',
  comms: 'COMMS JAMMED — Repair Comms Relay in Communications',
  navigation: 'NAVIGATION LOST — Recalibrate Helm in Navigation',
};

function createInitialDoors(): Record<string, DoorRuntimeState> {
  const states: Record<string, DoorRuntimeState> = {};
  for (const d of ORBIT_STATION_MAP.doors) {
    states[d.id] = {
      isOpen: d.defaultOpen,
      openProgress: d.defaultOpen ? 1 : 0,
    };
  }
  return states;
}

function getColorById(id: string) {
  return ORBITER_COLORS.find((c) => c.id === id) || ORBITER_COLORS[0];
}

interface MotionSample {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function loadSavedProfile(): {
  playerName: string;
  colorId: string;
  accessory: CosmeticAccessory;
} {
  try {
    const raw = sessionStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        playerName: typeof parsed.playerName === 'string' ? parsed.playerName : 'Astronaut',
        colorId: typeof parsed.colorId === 'string' ? parsed.colorId : ORBITER_COLORS[1].id,
        accessory: parsed.accessory || 'none',
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    playerName: `Orbiter-${Math.floor(10 + Math.random() * 89)}`,
    colorId: ORBITER_COLORS[Math.floor(Math.random() * ORBITER_COLORS.length)].id,
    accessory: 'none',
  };
}

export default function App() {
  const savedProfile = useMemo(loadSavedProfile, []);
  const [snapshot, setSnapshot] = useState<ClientRoomSnapshot | null>(null);
  const [connecting, setConnecting] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: 'info' | 'emerald' | 'rose' } | null>(null);

  const [muted, setMuted] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [forceTouchUI, setForceTouchUI] = useState(false);
  const [tacticalMapOpen, setTacticalMapOpen] = useState(false);
  const [taskListExpanded, setTaskListExpanded] = useState(true);

  const [zoneName, setZoneName] = useState('Cafeteria');
  const [hudPos, setHudPos] = useState<MapVector2>({ x: 1950, y: 920 });
  const [nearby, setNearby] = useState<NearbyInteractable | null>(null);
  const [nearbyBody, setNearbyBody] = useState<DownedBody | null>(null);
  const [nearbyVent, setNearbyVent] = useState<VentNode | null>(null);
  const [nearbyKillTarget, setNearbyKillTarget] = useState<PublicPlayerState | null>(null);
  const [nearbyInvestigateTarget, setNearbyInvestigateTarget] = useState<PublicPlayerState | null>(null);
  const [nearbyProtectTarget, setNearbyProtectTarget] = useState<PublicPlayerState | null>(null);

  const [activeTask, setActiveTask] = useState<TaskDef | null>(null);
  const [fakeCompletedTasks, setFakeCompletedTasks] = useState<Set<string>>(() => new Set());
  const [activeConsoleProp, setActiveConsoleProp] = useState<PropDef | null>(null);
  const [sabotageModalOpen, setSabotageModalOpen] = useState(false);
  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [sabotageCountdownSec, setSabotageCountdownSec] = useState<number | null>(null);
  const [remoteCameraList, setRemoteCameraList] = useState<RenderPlayerState[]>([]);

  // Simulation refs
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const intentionalLeaveRef = useRef(false);
  const snapshotRef = useRef<ClientRoomSnapshot | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const prevVentRef = useRef<string | null>(null);
  const prevRoundRef = useRef<number>(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<OrbitMapRenderer | null>(null);
  const localPlayerRef = useRef({
    x: 1950,
    y: 920,
    vx: 0,
    vy: 0,
    facing: 0,
    walkCycle: 0,
  });
  const remoteInterpRef = useRef<
    Map<string, { x: number; y: number; vx: number; vy: number; facing: number; walkCycle: number }>
  >(new Map());
  const remoteBuffersRef = useRef<Map<string, MotionSample[]>>(new Map());
  const moveSeqRef = useRef(0);
  const pendingMovesRef = useRef<Array<{ seq: number; x: number; y: number }>>([]);
  const lowPowerRef = useRef(false);
  const dprRef = useRef(1);
  const cameraRef = useRef({ x: 2000, y: 1140, shake: 0 });
  const keysHeldRef = useRef<Set<string>>(new Set());
  const touchVectorRef = useRef<MapVector2>({ x: 0, y: 0 });
  const doorsRef = useRef<Record<string, DoorRuntimeState>>(createInitialDoors());
  const particlesRef = useRef<Particle[]>([]);

  const activeTaskRef = useRef<TaskDef | null>(null);
  const activeConsoleRef = useRef<PropDef | null>(null);
  const sabotageModalRef = useRef(false);
  const doctorModalRef = useRef(false);
  const tacticalMapRef = useRef(false);
  const fakeCompletedRef = useRef(fakeCompletedTasks);
  const mutedRef = useRef(muted);

  useEffect(() => {
    activeTaskRef.current = activeTask;
  }, [activeTask]);
  useEffect(() => {
    activeConsoleRef.current = activeConsoleProp;
  }, [activeConsoleProp]);
  useEffect(() => {
    sabotageModalRef.current = sabotageModalOpen;
  }, [sabotageModalOpen]);
  useEffect(() => {
    doctorModalRef.current = doctorModalOpen;
  }, [doctorModalOpen]);
  useEffect(() => {
    tacticalMapRef.current = tacticalMapOpen;
  }, [tacticalMapOpen]);
  useEffect(() => {
    fakeCompletedRef.current = fakeCompletedTasks;
  }, [fakeCompletedTasks]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    setIsTouchDevice('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  const showToast = useCallback((text: string, tone: 'info' | 'emerald' | 'rose' = 'info') => {
    setToastMsg({ text, tone });
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3500);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const spawnParticles = useCallback((x: number, y: number, color: string, count = 8) => {
    const snap = snapshotRef.current;
    if (snap && !snap.settings.visualEffects) return;
    const arr = particlesRef.current;
    for (let i = 0; i < count; i++) {
      if (arr.length > 90) arr.shift();
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 75;
      arr.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 2 + Math.random() * 2.5,
        color,
      });
    }
  }, []);

  const sendWs = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  // High-frequency motion delta handler (mutates refs only — zero React re-renders!)
  const applyMotionUpdates = useCallback((updates: PlayerMotionUpdate[]) => {
    const snap = snapshotRef.current;
    if (!snap) return;
    const now = performance.now();

    for (const u of updates) {
      const p = snap.players.find((pl) => pl.id === u.id);
      if (!p) continue;
      p.x = u.x;
      p.y = u.y;
      p.vx = u.vx;
      p.vy = u.vy;
      p.facing = u.facing;

      if (u.id === snap.selfId) {
        if (typeof u.seq === 'number') {
          const pending = pendingMovesRef.current;
          const idx = pending.findIndex((m) => m.seq === u.seq);
          if (idx >= 0) {
            const predicted = pending[idx];
            const dx = u.x - predicted.x;
            const dy = u.y - predicted.y;
            const err = Math.hypot(dx, dy);
            pending.splice(0, idx + 1);
            if (err > 120) {
              localPlayerRef.current.x = u.x;
              localPlayerRef.current.y = u.y;
            } else if (err > 26) {
              const corrected = resolveCircleMovement(
                { x: localPlayerRef.current.x, y: localPlayerRef.current.y },
                { x: localPlayerRef.current.x + dx * 0.45, y: localPlayerRef.current.y + dy * 0.45 },
                PLAYER_RADIUS,
                ORBIT_STATION_MAP,
                doorsRef.current
              );
              localPlayerRef.current.x = corrected.x;
              localPlayerRef.current.y = corrected.y;
            }
          }
        }
      } else {
        let buf = remoteBuffersRef.current.get(u.id);
        if (!buf) {
          buf = [];
          remoteBuffersRef.current.set(u.id, buf);
        }
        buf.push({ t: now, x: u.x, y: u.y, vx: u.vx, vy: u.vy, facing: u.facing });
        if (buf.length > 5) buf.shift();
      }
    }
  }, []);

  // Sync door target open state when snapshot changes
  const applySnapshot = useCallback(
    (next: ClientRoomSnapshot) => {
      snapshotRef.current = next;
      setSnapshot(next);
      setErrorMsg(null);

      // Sync audio setting
      orbitAudio.setMuted(mutedRef.current || !next.settings.soundEffects);

      // Sync door targets
      for (const [id, isOpen] of Object.entries(next.doorsOpen)) {
        const cur = doorsRef.current[id];
        if (cur) {
          cur.isOpen = isOpen;
        } else {
          doorsRef.current[id] = { isOpen, openProgress: isOpen ? 1 : 0 };
        }
      }

      const self = next.players.find((p) => p.id === next.selfId);
      const phaseChanged = prevPhaseRef.current !== next.phase;
      const roundChanged = prevRoundRef.current !== next.roundNumber;
      const ventChanged = prevVentRef.current !== (self?.inVentId || null);

      if (phaseChanged && next.phase === 'ROLE_REVEAL') {
        setFakeCompletedTasks(new Set());
      }

      // Close gameplay modals on phase transitions away from PLAYING
      if (next.phase !== 'PLAYING' && next.phase !== 'LOBBY') {
        setActiveTask(null);
        setActiveConsoleProp(null);
        setSabotageModalOpen(false);
        setDoctorModalOpen(false);
        setTacticalMapOpen(false);
      }

      if (self) {
        const dist = Math.hypot(localPlayerRef.current.x - self.x, localPlayerRef.current.y - self.y);
        if (phaseChanged || roundChanged || ventChanged || dist > 180) {
          localPlayerRef.current.x = self.x;
          localPlayerRef.current.y = self.y;
          localPlayerRef.current.vx = 0;
          localPlayerRef.current.vy = 0;
          pendingMovesRef.current = [];
          if (phaseChanged || roundChanged) {
            cameraRef.current.x = self.x;
            cameraRef.current.y = self.y;
          }
        } else if (pendingMovesRef.current.length === 0 && dist > 60) {
          localPlayerRef.current.x += (self.x - localPlayerRef.current.x) * 0.35;
          localPlayerRef.current.y += (self.y - localPlayerRef.current.y) * 0.35;
        }
        prevVentRef.current = self.inVentId;
      }

      // Seed remote interpolation buffers from snapshot and clean up disconnected players
      const now = performance.now();
      const activeIds = new Set(next.players.map((p) => p.id));
      for (const p of next.players) {
        if (p.id === next.selfId) continue;
        let buf = remoteBuffersRef.current.get(p.id);
        if (!buf) {
          buf = [];
          remoteBuffersRef.current.set(p.id, buf);
        }
        const last = buf[buf.length - 1];
        if (!last || phaseChanged || roundChanged || Math.hypot(p.x - last.x, p.y - last.y) > 2) {
          buf.push({ t: now, x: p.x, y: p.y, vx: p.vx, vy: p.vy, facing: p.facing });
          if (buf.length > 5) buf.shift();
        }
      }
      for (const id of remoteInterpRef.current.keys()) {
        if (!activeIds.has(id)) {
          remoteInterpRef.current.delete(id);
        }
      }
      for (const id of remoteBuffersRef.current.keys()) {
        if (!activeIds.has(id)) {
          remoteBuffersRef.current.delete(id);
        }
      }

      prevPhaseRef.current = next.phase;
      prevRoundRef.current = next.roundNumber;
    },
    []
  );

  // Establish & maintain WebSocket connection
  useEffect(() => {
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      setConnecting(true);
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmounted) {
          ws.close();
          return;
        }
        setConnecting(false);
        intentionalLeaveRef.current = false;
        try {
          const saved = sessionStorage.getItem(SESSION_KEY);
          if (saved) {
            const { roomCode, sessionToken } = JSON.parse(saved);
            if (roomCode && sessionToken) {
              ws.send(
                JSON.stringify({
                  type: 'room:reconnect',
                  roomCode,
                  sessionToken,
                } satisfies ClientToServerMessage)
              );
            }
          }
        } catch {
          // ignore
        }
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as ServerToClientMessage;
          if (msg.type === 'session:assigned') {
            sessionStorage.setItem(
              SESSION_KEY,
              JSON.stringify({ roomCode: msg.roomCode, sessionToken: msg.sessionToken })
            );
          } else if (msg.type === 'room:state') {
            applySnapshot(msg.snapshot);
          } else if (msg.type === 'room:motion') {
            applyMotionUpdates(msg.players);
          } else if (msg.type === 'room:error') {
            if (msg.message.startsWith('Session expired')) {
              sessionStorage.removeItem(SESSION_KEY);
              snapshotRef.current = null;
              setSnapshot(null);
            } else if (!snapshotRef.current) {
              setErrorMsg(msg.message);
            } else {
              showToast(msg.message, 'rose');
            }
          } else if (msg.type === 'effect:elimination') {
            spawnParticles(msg.x, msg.y, '#f43f5e', 18);
            const snap = snapshotRef.current;
            if (snap && msg.victimId === snap.selfId) {
              cameraRef.current.shake = 10;
              orbitAudio.playDoorToggle(false);
              showToast('You were eliminated! You can now float as a Spectator.', 'rose');
            }
          } else if (msg.type === 'effect:protected') {
            const snap = snapshotRef.current;
            const target = snap?.players.find((p) => p.id === msg.targetId);
            if (target) {
              spawnParticles(target.x, target.y, '#34d399', 18);
            }
            if (snap && msg.targetId === snap.selfId) {
              showToast('Doctor Protection shielded you from an attack!', 'emerald');
            } else {
              showToast('Target was protected by the Doctor Shield!', 'emerald');
            }
          }
        } catch {
          // ignore malformed payload
        }
      };

      ws.onclose = () => {
        if (unmounted) return;
        setConnecting(true);
        if (!intentionalLeaveRef.current) {
          reconnectTimerRef.current = window.setTimeout(connect, 1200);
        }
      };
    };

    connect();
    return () => {
      unmounted = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [applyMotionUpdates, applySnapshot, showToast, spawnParticles]);

  // Critical Sabotage Countdown Tick
  useEffect(() => {
    if (!snapshot || snapshot.sabotage.kind === 'none' || !snapshot.sabotage.expiresAt) {
      setSabotageCountdownSec(null);
      return;
    }
    const update = () => {
      const expiresAt = snapshot.sabotage.expiresAt;
      if (!expiresAt) return;
      setSabotageCountdownSec(Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 250);
    return () => clearInterval(id);
  }, [snapshot?.sabotage.kind, snapshot?.sabotage.expiresAt]);

  const handleLeaveRoom = useCallback(() => {
    intentionalLeaveRef.current = true;
    sessionStorage.removeItem(SESSION_KEY);
    snapshotRef.current = null;
    pendingMovesRef.current = [];
    remoteBuffersRef.current.clear();
    remoteInterpRef.current.clear();
    setSnapshot(null);
    setActiveTask(null);
    setActiveConsoleProp(null);
    setSabotageModalOpen(false);
    setDoctorModalOpen(false);
    setTacticalMapOpen(false);
    wsRef.current?.close();
    // Re-open clean WebSocket for EntryPortal
    setTimeout(() => {
      intentionalLeaveRef.current = false;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = ws;
      ws.onopen = () => setConnecting(false);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as ServerToClientMessage;
          if (msg.type === 'session:assigned') {
            sessionStorage.setItem(
              SESSION_KEY,
              JSON.stringify({ roomCode: msg.roomCode, sessionToken: msg.sessionToken })
            );
          } else if (msg.type === 'room:state') {
            applySnapshot(msg.snapshot);
          } else if (msg.type === 'room:motion') {
            applyMotionUpdates(msg.players);
          } else if (msg.type === 'room:error') {
            setErrorMsg(msg.message);
          }
        } catch {
          // ignore
        }
      };
    }, 60);
  }, [applyMotionUpdates, applySnapshot]);

  // Primary E / Space interaction
  const handleInteract = useCallback(() => {
    const snap = snapshotRef.current;
    if (!snap) return;
    if (snap.phase !== 'PLAYING' && snap.phase !== 'LOBBY') return;
    if (activeTaskRef.current || activeConsoleRef.current || sabotageModalRef.current || doctorModalRef.current) {
      return;
    }

    const self = snap.players.find((p) => p.id === snap.selfId);
    if (!self || !self.alive || self.inVentId) return;

    const assignedSet =
      snap.phase === 'PLAYING' && snap.selfSecrets
        ? new Set(snap.selfSecrets.assignedTaskIds)
        : null;
    const completedSet =
      snap.selfSecrets?.role === 'IMPOSTER'
        ? fakeCompletedRef.current
        : new Set(snap.selfSecrets?.completedTaskIds || []);

    const pos = { x: localPlayerRef.current.x, y: localPlayerRef.current.y };
    const found = getNearestInteractable(pos, ORBIT_STATION_MAP, completedSet, assignedSet);
    if (!found) return;

    if (found.kind === 'door') {
      const nextOpen = !doorsRef.current[found.door.id]?.isOpen;
      orbitAudio.playDoorToggle(nextOpen);
      cameraRef.current.shake = 4;
      sendWs({ type: 'game:toggle_door', doorId: found.door.id });
    } else if (found.kind === 'task' && snap.phase === 'PLAYING') {
      orbitAudio.playTaskOpen();
      keysHeldRef.current.clear();
      setActiveTask(found.task);
    } else if (found.kind === 'prop') {
      orbitAudio.playTaskOpen();
      keysHeldRef.current.clear();
      setActiveConsoleProp(found.prop);
    }
  }, [sendWs]);

  const handleReportBody = useCallback(() => {
    const snap = snapshotRef.current;
    if (!snap || snap.phase !== 'PLAYING') return;
    const self = snap.players.find((p) => p.id === snap.selfId);
    if (!self || !self.alive || self.inVentId) return;

    const pos = localPlayerRef.current;
    let closest: DownedBody | null = null;
    let bestD = 155;
    for (const b of snap.bodies) {
      if (b.reported) continue;
      const d = Math.hypot(pos.x - b.x, pos.y - b.y);
      if (d < bestD) {
        bestD = d;
        closest = b;
      }
    }
    if (closest) {
      orbitAudio.playDoorToggle(false);
      sendWs({ type: 'game:report_body', bodyId: closest.id });
    }
  }, [sendWs]);

  const handleEliminate = useCallback(() => {
    const snap = snapshotRef.current;
    if (!snap || snap.phase !== 'PLAYING' || snap.selfSecrets?.role !== 'IMPOSTER') return;
    if (snap.selfSecrets.killCooldownRemaining > 0) return;
    const self = snap.players.find((p) => p.id === snap.selfId);
    if (!self || !self.alive || self.inVentId) return;

    const pos = localPlayerRef.current;
    let closest: PublicPlayerState | null = null;
    let bestD = 140;
    for (const p of snap.players) {
      if (!p.alive || p.id === self.id || snap.selfSecrets.fellowImposters.includes(p.id)) continue;
      const d = Math.hypot(pos.x - p.x, pos.y - p.y);
      if (d < bestD) {
        bestD = d;
        closest = p;
      }
    }
    if (closest) {
      sendWs({ type: 'game:eliminate', targetId: closest.id });
    }
  }, [sendWs]);

  const handleVentToggle = useCallback(() => {
    const snap = snapshotRef.current;
    if (!snap || snap.phase !== 'PLAYING' || snap.selfSecrets?.role !== 'IMPOSTER') return;
    const self = snap.players.find((p) => p.id === snap.selfId);
    if (!self || !self.alive) return;

    if (self.inVentId) {
      orbitAudio.playDoorToggle(true);
      sendWs({ type: 'game:vent_exit' });
      return;
    }

    const pos = localPlayerRef.current;
    let closest: VentNode | null = null;
    let bestD = 100;
    for (const v of VENT_NETWORK) {
      const d = Math.hypot(pos.x - v.x, pos.y - v.y);
      if (d < bestD) {
        bestD = d;
        closest = v;
      }
    }
    if (closest) {
      orbitAudio.playDoorToggle(false);
      sendWs({ type: 'game:vent_enter', ventId: closest.id });
    }
  }, [sendWs]);

  // Keyboard Listeners (ignored while focused inside an input/textarea/select)
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        if (activeTaskRef.current) setActiveTask(null);
        else if (activeConsoleRef.current) setActiveConsoleProp(null);
        else if (sabotageModalRef.current) setSabotageModalOpen(false);
        else if (doctorModalRef.current) setDoctorModalOpen(false);
        else if (tacticalMapRef.current) setTacticalMapOpen(false);
        return;
      }

      const snap = snapshotRef.current;
      if (!snap || (snap.phase !== 'PLAYING' && snap.phase !== 'LOBBY')) return;
      if (
        activeTaskRef.current ||
        activeConsoleRef.current ||
        sabotageModalRef.current ||
        doctorModalRef.current
      ) {
        return;
      }

      if (key === 'm' && snap.phase === 'PLAYING') {
        e.preventDefault();
        keysHeldRef.current.clear();
        setTacticalMapOpen((v) => !v);
        return;
      }

      if (tacticalMapRef.current) return;

      if ((key === 'e' || key === ' ') && !e.repeat) {
        e.preventDefault();
        handleInteract();
        return;
      }
      if (key === 'r' && !e.repeat && snap.phase === 'PLAYING') {
        e.preventDefault();
        handleReportBody();
        return;
      }
      if (key === 'q' && !e.repeat && snap.phase === 'PLAYING') {
        e.preventDefault();
        handleEliminate();
        return;
      }
      if (key === 'v' && !e.repeat && snap.phase === 'PLAYING') {
        e.preventDefault();
        handleVentToggle();
        return;
      }

      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        e.preventDefault();
        keysHeldRef.current.add(key);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.key.toLowerCase());
    };

    const onBlur = () => {
      keysHeldRef.current.clear();
      touchVectorRef.current = { x: 0, y: 0 };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [handleEliminate, handleInteract, handleReportBody, handleVentToggle]);

  // 60fps Canvas Loop + ~20Hz authoritative movement transmission
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    if (!rendererRef.current) {
      rendererRef.current = new OrbitMapRenderer();
    }

    const mobileLike =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 1024;
    let maxDpr = mobileLike ? 1.35 : 1.75;
    let avgFrameMs = 16.6;
    let frameSamples = 0;

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;
    let netSyncAccum = 0;
    let sentIdleAfterStop = true;
    let lastZone = '';
    let lastNearbyKey = '';
    let lastHudX = 0;
    let lastHudY = 0;
    let lastBodyId = '';
    let lastVentId = '';
    let lastKillId = '';
    let lastInvId = '';
    let lastDocId = '';
    const remoteRenderList: RenderPlayerState[] = [];

    const handleResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      dprRef.current = dpr;
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    };
    handleResize();
    window.addEventListener('resize', handleResize);

    const step = (now: number) => {
      const rawMs = now - lastTime;
      lastTime = now;
      const dt = Math.min(Math.max(rawMs / 1000, 0.001), 0.05);
      const timeSec = now / 1000;

      // Adaptive performance scaling for Android tablets / low-end devices
      if (rawMs > 0 && rawMs < 120) {
        avgFrameMs = avgFrameMs * 0.92 + rawMs * 0.08;
        frameSamples++;
        if (!lowPowerRef.current && frameSamples > 45 && avgFrameMs > 25) {
          lowPowerRef.current = true;
          maxDpr = mobileLike ? 1.05 : 1.35;
          handleResize();
        }
      }

      // 1. Animate doors smoothly (frame-rate independent)
      const doorAlpha = 1 - Math.exp(-12 * dt);
      for (const d of ORBIT_STATION_MAP.doors) {
        const st = doorsRef.current[d.id];
        const target = st.isOpen ? 1 : 0;
        const diff = target - st.openProgress;
        if (Math.abs(diff) > 0.005) {
          st.openProgress += diff * doorAlpha;
        } else {
          st.openProgress = target;
        }
      }

      const snap = snapshotRef.current;
      const self = snap?.players.find((p) => p.id === snap.selfId) || null;
      const isPlayingOrLobby = snap && (snap.phase === 'PLAYING' || snap.phase === 'LOBBY');
      const modalBlockingMove =
        Boolean(activeTaskRef.current) ||
        Boolean(activeConsoleRef.current) ||
        sabotageModalRef.current ||
        doctorModalRef.current ||
        tacticalMapRef.current;

      // 2. Buffered interpolation + short dead-reckoning for remote players
      remoteRenderList.length = 0;
      if (snap && self) {
        const isImposterViewer = snap.selfSecrets?.role === 'IMPOSTER';
        const renderTime = now - 65; // 65ms jitter buffer for silky interpolation
        const followAlpha = 1 - Math.exp(-24 * dt);
        const rotAlpha = 1 - Math.exp(-18 * dt);

        for (const p of snap.players) {
          if (p.id === self.id) continue;
          // Living players do not see spectator ghosts; nobody sees players hidden inside vents
          if (self.alive && !p.alive) continue;
          if (p.inVentId) continue;

          const buf = remoteBuffersRef.current.get(p.id);
          let tx = p.x;
          let ty = p.y;
          let tvx = p.vx;
          let tvy = p.vy;
          let tfacing = p.facing;

          if (buf && buf.length === 1) {
            const s = buf[0];
            const extrap = Math.min(0.1, Math.max(0, (renderTime - s.t) / 1000));
            tx = s.x + s.vx * extrap;
            ty = s.y + s.vy * extrap;
            tvx = s.vx;
            tvy = s.vy;
            tfacing = s.facing;
          } else if (buf && buf.length >= 2) {
            if (renderTime <= buf[0].t) {
              tx = buf[0].x;
              ty = buf[0].y;
              tvx = buf[0].vx;
              tvy = buf[0].vy;
              tfacing = buf[0].facing;
            } else if (renderTime >= buf[buf.length - 1].t) {
              const last = buf[buf.length - 1];
              const extrap = Math.min(0.11, (renderTime - last.t) / 1000);
              tx = last.x + last.vx * extrap;
              ty = last.y + last.vy * extrap;
              tvx = last.vx;
              tvy = last.vy;
              tfacing = last.facing;
            } else {
              for (let i = 0; i < buf.length - 1; i++) {
                const a = buf[i];
                const b = buf[i + 1];
                if (renderTime >= a.t && renderTime <= b.t) {
                  const span = Math.max(1, b.t - a.t);
                  const u = (renderTime - a.t) / span;
                  tx = a.x + (b.x - a.x) * u;
                  ty = a.y + (b.y - a.y) * u;
                  tvx = a.vx + (b.vx - a.vx) * u;
                  tvy = a.vy + (b.vy - a.vy) * u;
                  tfacing = lerpAngle(a.facing, b.facing, u);
                  break;
                }
              }
            }
          }

          let interp = remoteInterpRef.current.get(p.id);
          if (!interp) {
            interp = { x: tx, y: ty, vx: tvx, vy: tvy, facing: tfacing, walkCycle: 0 };
            remoteInterpRef.current.set(p.id, interp);
          } else {
            const prevX = interp.x;
            const prevY = interp.y;
            const dist = Math.hypot(tx - prevX, ty - prevY);
            if (dist > 220) {
              interp.x = tx;
              interp.y = ty;
            } else {
              interp.x += (tx - prevX) * followAlpha;
              interp.y += (ty - prevY) * followAlpha;
            }
            interp.vx = tvx;
            interp.vy = tvy;
            interp.facing = lerpAngle(interp.facing, tfacing, rotAlpha);
            const movedDist = Math.hypot(interp.x - prevX, interp.y - prevY);
            if (movedDist > 0.15) {
              interp.walkCycle += movedDist * 0.078;
            }
          }

          remoteRenderList.push({
            x: interp.x,
            y: interp.y,
            vx: interp.vx,
            vy: interp.vy,
            facing: interp.facing,
            walkCycle: interp.walkCycle,
            color: getColorById(p.colorId),
            label: p.name,
            alive: p.alive,
            accessory: p.accessory,
            protectedGlow: p.protectedGlow,
            isImposterTag:
              isImposterViewer && Boolean(snap.selfSecrets?.fellowImposters.includes(p.id)),
          });
        }
      }

      // 3. Local player movement & camera
      if (!snap || !isPlayingOrLobby) {
        const panT = timeSec * 0.14;
        cameraRef.current.x = 2000 + Math.cos(panT) * 1100;
        cameraRef.current.y = 1140 + Math.sin(panT * 0.8) * 620;
      } else if (self && !self.inVentId) {
        const p = localPlayerRef.current;
        let ix = 0;
        let iy = 0;

        if (!modalBlockingMove) {
          const keys = keysHeldRef.current;
          ix = touchVectorRef.current.x;
          iy = touchVectorRef.current.y;

          if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
          if (keys.has('d') || keys.has('arrowright')) ix += 1;
          if (keys.has('w') || keys.has('arrowup')) iy -= 1;
          if (keys.has('s') || keys.has('arrowdown')) iy += 1;

          const mag = Math.hypot(ix, iy);
          if (mag > 1) {
            ix /= mag;
            iy /= mag;
          }
        }

        const speed = self.alive ? snap.settings.playerSpeed : 370;
        const hasInput = Math.hypot(ix, iy) > 0.02;
        const targetVx = hasInput ? ix * speed : 0;
        const targetVy = hasInput ? iy * speed : 0;
        const accelRate = hasInput ? 20 : 24;
        const blend = 1 - Math.exp(-accelRate * dt);
        p.vx += (targetVx - p.vx) * blend;
        p.vy += (targetVy - p.vy) * blend;

        if (!hasInput && Math.hypot(p.vx, p.vy) < 6) {
          p.vx = 0;
          p.vy = 0;
        }

        const speedNow = Math.hypot(p.vx, p.vy);
        const moving = speedNow > 1;
        if (moving) {
          const prevX = p.x;
          const prevY = p.y;
          const targetX = prevX + p.vx * dt;
          const targetY = prevY + p.vy * dt;

          if (self.alive) {
            const nextPos = resolveCircleMovement(
              { x: prevX, y: prevY },
              { x: targetX, y: targetY },
              PLAYER_RADIUS,
              ORBIT_STATION_MAP,
              doorsRef.current
            );
            p.x = nextPos.x;
            p.y = nextPos.y;
            // Project velocity along wall/door surfaces so movement glides cleanly without sticking
            if (Math.hypot(nextPos.x - targetX, nextPos.y - targetY) > 0.25) {
              p.vx = (nextPos.x - prevX) / dt;
              p.vy = (nextPos.y - prevY) / dt;
            }
          } else {
            p.x = Math.max(40, Math.min(ORBIT_STATION_MAP.width - 40, targetX));
            p.y = Math.max(40, Math.min(ORBIT_STATION_MAP.height - 40, targetY));
          }

          const movedDist = Math.hypot(p.x - prevX, p.y - prevY);
          if (movedDist > 0.15) {
            if (self.alive) orbitAudio.playFootstep(timeSec);
            p.walkCycle += movedDist * 0.078;
            const desiredFacing = Math.atan2(hasInput ? iy : p.vy, hasInput ? ix : p.vx);
            p.facing = lerpAngle(p.facing, desiredFacing, 1 - Math.exp(-22 * dt));
            sentIdleAfterStop = false;
          } else if (hasInput) {
            p.facing = lerpAngle(p.facing, Math.atan2(iy, ix), 1 - Math.exp(-18 * dt));
          }
        }

        // Transmit position at ~20Hz when moving, or one stop packet
        netSyncAccum += dt;
        if (netSyncAccum >= 0.05 && (moving || !sentIdleAfterStop)) {
          netSyncAccum = 0;
          if (!moving) sentIdleAfterStop = true;
          const seq = ++moveSeqRef.current;
          const sentX = Math.round(p.x * 10) / 10;
          const sentY = Math.round(p.y * 10) / 10;
          pendingMovesRef.current.push({ seq, x: sentX, y: sentY });
          if (pendingMovesRef.current.length > 40) {
            pendingMovesRef.current.shift();
          }
          sendWs({
            type: 'game:move',
            x: sentX,
            y: sentY,
            vx: Math.round(p.vx),
            vy: Math.round(p.vy),
            facing: Number(p.facing.toFixed(3)),
            seq,
          });
        }

        const lookX = p.x + p.vx * 0.11;
        const lookY = p.y + p.vy * 0.11;
        const camLerp = 1 - Math.exp(-10 * dt);
        cameraRef.current.x += (lookX - cameraRef.current.x) * camLerp;
        cameraRef.current.y += (lookY - cameraRef.current.y) * camLerp;
      } else if (self?.inVentId) {
        const ventCamLerp = 1 - Math.exp(-10 * dt);
        cameraRef.current.x += (self.x - cameraRef.current.x) * ventCamLerp;
        cameraRef.current.y += (self.y - cameraRef.current.y) * ventCamLerp;
      }

      if (cameraRef.current.shake > 0.1) {
        cameraRef.current.shake *= Math.pow(0.05, dt);
      } else {
        cameraRef.current.shake = 0;
      }

      // Particles
      const pts = particlesRef.current;
      for (let i = pts.length - 1; i >= 0; i--) {
        pts[i].x += pts[i].vx * dt;
        pts[i].y += pts[i].vy * dt;
        pts[i].life -= dt;
        if (pts[i].life <= 0) pts.splice(i, 1);
      }

      // 4. Proximity detection & deduplicated HUD sync
      const p = localPlayerRef.current;
      const assignedSet =
        snap?.phase === 'PLAYING' && snap.selfSecrets
          ? new Set(snap.selfSecrets.assignedTaskIds)
          : null;
      const completedSet =
        snap?.selfSecrets?.role === 'IMPOSTER'
          ? fakeCompletedRef.current
          : new Set(snap?.selfSecrets?.completedTaskIds || []);

      const currentNearby =
        isPlayingOrLobby && self?.alive && !self.inVentId
          ? getNearestInteractable({ x: p.x, y: p.y }, ORBIT_STATION_MAP, completedSet, assignedSet)
          : null;

      const nearbyKey = currentNearby
        ? currentNearby.kind === 'task'
          ? `t:${currentNearby.task.id}`
          : currentNearby.kind === 'door'
          ? `d:${currentNearby.door.id}`
          : `p:${currentNearby.prop.id}`
        : '';

      if (nearbyKey !== lastNearbyKey) {
        lastNearbyKey = nearbyKey;
        setNearby(currentNearby);
      }

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.14 && isPlayingOrLobby && self) {
        hudSyncAccum = 0;
        const rx = Math.round(p.x);
        const ry = Math.round(p.y);
        if (Math.hypot(rx - lastHudX, ry - lastHudY) >= 14) {
          lastHudX = rx;
          lastHudY = ry;
          setHudPos({ x: rx, y: ry });
        }

        const z = getZoneLabelAtPosition({ x: p.x, y: p.y }, ORBIT_STATION_MAP);
        if (z !== lastZone) {
          lastZone = z;
          setZoneName(z);
        }

        if (activeConsoleRef.current?.interactiveType === 'security_cams') {
          setRemoteCameraList([...remoteRenderList]);
        }

        if (snap.phase === 'PLAYING' && self.alive) {
          // Body proximity
          let bestBody: DownedBody | null = null;
          let bestBodyDist = 155;
          for (const b of snap.bodies) {
            if (b.reported) continue;
            const d = Math.hypot(p.x - b.x, p.y - b.y);
            if (d < bestBodyDist) {
              bestBodyDist = d;
              bestBody = b;
            }
          }
          const bodyId = bestBody?.id || '';
          if (bodyId !== lastBodyId) {
            lastBodyId = bodyId;
            setNearbyBody(bestBody);
          }

          // Imposter vent & target proximity
          if (snap.selfSecrets?.role === 'IMPOSTER') {
            let bestVent: VentNode | null = null;
            let bestVentDist = 100;
            for (const v of VENT_NETWORK) {
              const d = Math.hypot(p.x - v.x, p.y - v.y);
              if (d < bestVentDist) {
                bestVentDist = d;
                bestVent = v;
              }
            }
            const ventId = bestVent?.id || '';
            if (ventId !== lastVentId) {
              lastVentId = ventId;
              setNearbyVent(bestVent);
            }

            let bestKill: PublicPlayerState | null = null;
            let bestKillDist = 140;
            for (const other of snap.players) {
              if (
                !other.alive ||
                other.id === self.id ||
                snap.selfSecrets.fellowImposters.includes(other.id)
              ) {
                continue;
              }
              const d = Math.hypot(p.x - other.x, p.y - other.y);
              if (d < bestKillDist) {
                bestKillDist = d;
                bestKill = other;
              }
            }
            const killId = bestKill?.id || '';
            if (killId !== lastKillId) {
              lastKillId = killId;
              setNearbyKillTarget(bestKill);
            }
          } else {
            if (lastVentId !== '') {
              lastVentId = '';
              setNearbyVent(null);
            }
            if (lastKillId !== '') {
              lastKillId = '';
              setNearbyKillTarget(null);
            }
          }

          // Detective proximity
          if (snap.selfSecrets?.role === 'DETECTIVE' && !snap.selfSecrets.detectiveUsedThisRound) {
            let bestInv: PublicPlayerState | null = null;
            let bestInvDist = 175;
            for (const other of snap.players) {
              if (!other.alive || other.id === self.id) continue;
              const d = Math.hypot(p.x - other.x, p.y - other.y);
              if (d < bestInvDist) {
                bestInvDist = d;
                bestInv = other;
              }
            }
            const invId = bestInv?.id || '';
            if (invId !== lastInvId) {
              lastInvId = invId;
              setNearbyInvestigateTarget(bestInv);
            }
          } else if (lastInvId !== '') {
            lastInvId = '';
            setNearbyInvestigateTarget(null);
          }

          // Doctor proximity
          if (snap.selfSecrets?.role === 'DOCTOR' && !snap.selfSecrets.doctorUsedThisRound) {
            let bestDoc: PublicPlayerState | null = null;
            let bestDocDist = 185;
            for (const other of snap.players) {
              if (!other.alive || other.id === snap.selfSecrets.doctorLastProtectedId) continue;
              const d = Math.hypot(p.x - other.x, p.y - other.y);
              if (d < bestDocDist) {
                bestDocDist = d;
                bestDoc = other;
              }
            }
            const docId = bestDoc?.id || '';
            if (docId !== lastDocId) {
              lastDocId = docId;
              setNearbyProtectTarget(bestDoc);
            }
          } else if (lastDocId !== '') {
            lastDocId = '';
            setNearbyProtectTarget(null);
          }
        } else {
          if (lastBodyId !== '') {
            lastBodyId = '';
            setNearbyBody(null);
          }
          if (lastVentId !== '') {
            lastVentId = '';
            setNearbyVent(null);
          }
          if (lastKillId !== '') {
            lastKillId = '';
            setNearbyKillTarget(null);
          }
          if (lastInvId !== '') {
            lastInvId = '';
            setNearbyInvestigateTarget(null);
          }
          if (lastDocId !== '') {
            lastDocId = '';
            setNearbyProtectTarget(null);
          }
        }
      }

      // 5. Render Canvas
      const dpr = dprRef.current;
      const vw = canvas.width / dpr;
      const vh = canvas.height / dpr;
      const zoom = vw < 640 ? 0.72 : !snap ? 0.62 : 0.88;
      const shakeX = cameraRef.current.shake ? (Math.random() - 0.5) * cameraRef.current.shake * 2 : 0;
      const shakeY = cameraRef.current.shake ? (Math.random() - 0.5) * cameraRef.current.shake * 2 : 0;

      const isImposterViewer = snap?.selfSecrets?.role === 'IMPOSTER';
      const sabKind = snap?.sabotage.kind || 'none';
      const renderSab = sabKind === 'navigation' ? 'none' : sabKind;

      const localRenderPlayer: RenderPlayerState | null =
        isPlayingOrLobby && self && !self.inVentId
          ? {
              x: p.x,
              y: p.y,
              vx: p.vx,
              vy: p.vy,
              facing: p.facing,
              walkCycle: p.walkCycle,
              color: getColorById(self.colorId),
              label: self.name,
              alive: self.alive,
              accessory: self.accessory,
              protectedGlow: self.protectedGlow,
              isImposterTag: isImposterViewer,
            }
          : null;

      ctx.save();
      ctx.scale(dpr, dpr);
      rendererRef.current!.render(
        ctx,
        vw,
        vh,
        cameraRef.current.x + shakeX,
        cameraRef.current.y + shakeY,
        zoom,
        timeSec,
        ORBIT_STATION_MAP,
        doorsRef.current,
        completedSet,
        currentNearby,
        localRenderPlayer,
        remoteRenderList,
        pts,
        { showSpawns: false, showCollisions: false, showRoomLabels: true },
        renderSab,
        {
          assignedTaskIds: assignedSet,
          bodies: snap?.bodies || [],
          isImposter: Boolean(isImposterViewer),
          blackoutVision:
            sabKind === 'electrical' && Boolean(self?.alive) && !isImposterViewer,
          commsJammed: sabKind === 'comms',
          lowPower: lowPowerRef.current,
        }
      );
      ctx.restore();

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
    };
  }, [sendWs]);

  const selfPlayer = snapshot?.players.find((p) => p.id === snapshot.selfId) || null;
  const secrets = snapshot?.selfSecrets || null;
  const isImposter = secrets?.role === 'IMPOSTER';
  const completedTaskSet = useMemo(() => {
    if (isImposter) return fakeCompletedTasks;
    return new Set(secrets?.completedTaskIds || []);
  }, [isImposter, fakeCompletedTasks, secrets?.completedTaskIds]);

  const assignedTaskSet = useMemo(() => {
    if (snapshot?.phase !== 'PLAYING' || !secrets) return null;
    return new Set(secrets.assignedTaskIds);
  }, [snapshot?.phase, secrets]);

  const sabKind = snapshot?.sabotage.kind || 'none';
  const commsJammedForCrew = sabKind === 'comms' && !isImposter;
  const navMalfunctionForCrew = sabKind === 'navigation' && !isImposter;
  const currentVent = selfPlayer?.inVentId
    ? VENT_NETWORK.find((v) => v.id === selfPlayer.inVentId) || null
    : null;

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    orbitAudio.setMuted(next || (snapshot ? !snapshot.settings.soundEffects : false));
  };

  // Build mobile extra action buttons cleanly
  const mobileExtraActions: TouchExtraAction[] = [];
  if (snapshot?.phase === 'PLAYING' && selfPlayer?.alive) {
    if (nearbyBody) {
      mobileExtraActions.push({
        id: 'report',
        label: 'Report',
        tone: 'amber',
        iconSrc: '/assets/pack/ui/btn_report.png',
        onClick: handleReportBody,
      });
    }
    if (isImposter) {
      mobileExtraActions.push({
        id: 'sabotage',
        label: 'Sabotage',
        tone: 'rose',
        iconSrc: '/assets/pack/ui/btn_sabotage.png',
        disabled: sabKind !== 'none' || (secrets?.sabotageCooldownRemaining || 0) > 0,
        onClick: () => setSabotageModalOpen(true),
      });
      if (nearbyVent || selfPlayer.inVentId) {
        mobileExtraActions.push({
          id: 'vent',
          label: selfPlayer.inVentId ? 'Exit' : 'Vent',
          tone: 'sky',
          iconSrc: '/assets/pack/ui/btn_vent.png',
          onClick: handleVentToggle,
        });
      }
      mobileExtraActions.push({
        id: 'eliminate',
        label:
          (secrets?.killCooldownRemaining || 0) > 0
            ? `${secrets?.killCooldownRemaining}s`
            : 'Kill',
        tone: 'rose',
        iconSrc: '/assets/pack/ui/btn_kill.png',
        disabled: !nearbyKillTarget || (secrets?.killCooldownRemaining || 0) > 0,
        onClick: handleEliminate,
      });
    }
    if (secrets?.role === 'DETECTIVE' && !secrets.detectiveUsedThisRound) {
      mobileExtraActions.push({
        id: 'investigate',
        label: 'Scan',
        tone: 'teal',
        disabled: !nearbyInvestigateTarget,
        onClick: () => {
          if (nearbyInvestigateTarget) {
            sendWs({ type: 'role:detective_investigate', targetId: nearbyInvestigateTarget.id });
          }
        },
      });
    }
    if (secrets?.role === 'DOCTOR' && !secrets.doctorUsedThisRound) {
      mobileExtraActions.push({
        id: 'protect',
        label: 'Shield',
        tone: 'emerald',
        onClick: () => {
          if (nearbyProtectTarget) {
            sendWs({ type: 'role:doctor_protect', targetId: nearbyProtectTarget.id });
          } else {
            setDoctorModalOpen(true);
          }
        },
      });
    }
  }

  const showTouchControls =
    snapshot !== null &&
    (snapshot.phase === 'PLAYING' || snapshot.phase === 'LOBBY') &&
    !activeTask &&
    !activeConsoleProp &&
    !sabotageModalOpen &&
    !doctorModalOpen &&
    !tacticalMapOpen &&
    (isTouchDevice || forceTouchUI);

  const taskPct =
    snapshot && snapshot.sharedTasksTotal > 0
      ? Math.round((snapshot.sharedTasksCompleted / snapshot.sharedTasksTotal) * 100)
      : 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#050811]">
      {/* Live 60fps Canvas World */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Toast Feedback Banner */}
      {toastMsg && (
        <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
          <div
            className={`rounded-lg border px-4 py-2 text-xs font-semibold shadow-xl ${
              toastMsg.tone === 'rose'
                ? 'border-rose-500/70 bg-rose-950/95 text-rose-100'
                : toastMsg.tone === 'emerald'
                ? 'border-emerald-500/70 bg-emerald-950/95 text-emerald-100'
                : 'border-sky-500/70 bg-slate-900/95 text-sky-100'
            }`}
          >
            {toastMsg.text}
          </div>
        </div>
      )}

      {/* ENTRY PORTAL (Create / Join Public or Private Room) */}
      {!snapshot && (
        <EntryPortal
          initialName={savedProfile.playerName}
          initialColorId={savedProfile.colorId}
          initialAccessory={savedProfile.accessory}
          errorMsg={errorMsg}
          connecting={connecting}
          onCreateRoom={(payload) => {
            sessionStorage.setItem(
              PROFILE_KEY,
              JSON.stringify({
                playerName: payload.playerName,
                colorId: payload.colorId,
                accessory: payload.accessory,
              })
            );
            setErrorMsg(null);
            sendWs({ type: 'room:create', ...payload });
          }}
          onJoinRoom={(payload) => {
            sessionStorage.setItem(
              PROFILE_KEY,
              JSON.stringify({
                playerName: payload.playerName,
                colorId: payload.colorId,
                accessory: payload.accessory,
              })
            );
            setErrorMsg(null);
            sendWs({ type: 'room:join', ...payload });
          }}
        />
      )}

      {/* LOBBY DOCK */}
      {snapshot?.phase === 'LOBBY' && (
        <LobbyDock
          snapshot={snapshot}
          onUpdateProfile={(colorId, accessory) =>
            sendWs({ type: 'lobby:update_profile', colorId, accessory })
          }
          onUpdateSettings={(settings) => sendWs({ type: 'lobby:update_settings', settings })}
          onStartGame={() => sendWs({ type: 'lobby:start_game' })}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {/* ROLE REVEAL */}
      {snapshot?.phase === 'ROLE_REVEAL' && <RoleRevealOverlay snapshot={snapshot} />}

      {/* ACTIVE HUD (LOBBY WALKING & PLAYING) */}
      {snapshot && (snapshot.phase === 'LOBBY' || snapshot.phase === 'PLAYING') && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3.5 sm:p-5">
          {/* Top Row */}
          <div className="flex items-start justify-between gap-3">
            {/* Top-Left: Task Progress + Role + Task List */}
            <div className="pointer-events-auto flex max-w-[270px] flex-col gap-2">
              <div className="rounded-lg border border-slate-700/75 bg-[#080d18]/90 px-3.5 py-2.5 shadow-lg">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Compass className="h-4 w-4 text-sky-400" />
                    <span className="truncate">{zoneName}</span>
                  </div>
                  {snapshot.phase === 'PLAYING' && selfPlayer && secrets && (
                    <span
                      className={`font-mono-tabular text-[11px] font-bold ${
                        !selfPlayer.alive
                          ? 'text-slate-400'
                          : isImposter
                          ? 'text-rose-400'
                          : secrets.role === 'DETECTIVE'
                          ? 'text-teal-300'
                          : secrets.role === 'DOCTOR'
                          ? 'text-emerald-300'
                          : 'text-sky-300'
                      }`}
                    >
                      {!selfPlayer.alive ? 'SPECTATOR' : secrets.role}
                    </span>
                  )}
                </div>

                {snapshot.phase === 'PLAYING' && (
                  <div className="mt-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Crew Task Progress</span>
                      <span className="font-mono-tabular text-emerald-300">{taskPct}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-emerald-400 transition-[width] duration-300"
                        style={{ width: `${taskPct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Assigned Tasks & Special Role Status */}
              {snapshot.phase === 'PLAYING' && secrets && (
                <div className="rounded-lg border border-slate-700/75 bg-[#080d18]/90 px-3 py-2 shadow-lg">
                  <button
                    type="button"
                    onClick={() => setTaskListExpanded((v) => !v)}
                    className="flex w-full items-center justify-between text-xs font-semibold text-slate-200"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ListChecks className="h-3.5 w-3.5 text-sky-400" />
                      {isImposter ? 'Fake Tasks (Act Only)' : 'Assigned Tasks'}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-slate-400">
                      {completedTaskSet.size}/{secrets.assignedTaskIds.length}
                    </span>
                  </button>

                  {taskListExpanded && (
                    <div className="mt-2 space-y-1 border-t border-slate-800 pt-2 text-[11px]">
                      {commsJammedForCrew ? (
                        <div className="text-rose-300">
                          COMMS DISRUPTED — Repair relay in Communications.
                        </div>
                      ) : (
                        secrets.assignedTaskIds.map((tid) => {
                          const taskDef = ORBIT_STATION_MAP.tasks.find((t) => t.id === tid);
                          if (!taskDef) return null;
                          const done = completedTaskSet.has(tid);
                          return (
                            <div
                              key={tid}
                              className={`flex items-center justify-between gap-2 ${
                                done ? 'text-emerald-400 line-through opacity-75' : 'text-slate-300'
                              }`}
                            >
                              <span className="truncate">
                                {taskDef.title} ({taskDef.roomId})
                              </span>
                              {done && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                            </div>
                          );
                        })
                      )}

                      {secrets.role === 'DETECTIVE' && secrets.detectiveResult && (
                        <div className="mt-2 rounded border border-teal-500/40 bg-teal-500/10 px-2 py-1.5 text-[11px] text-teal-200">
                          Intel: <span className="font-semibold">{secrets.detectiveResult.targetName}</span> is{' '}
                          <span
                            className={
                              secrets.detectiveResult.isImposter
                                ? 'font-bold text-rose-300'
                                : 'font-bold text-sky-300'
                            }
                          >
                            {secrets.detectiveResult.isImposter ? 'AN IMPOSTER' : 'CREW-ALIGNED'}
                          </span>
                        </div>
                      )}

                      {secrets.role === 'DOCTOR' && secrets.doctorCurrentProtectedId && (
                        <div className="mt-2 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-1.5 text-[11px] text-emerald-200">
                          Shield Active:{' '}
                          <span className="font-semibold">
                            {snapshot.players.find((p) => p.id === secrets.doctorCurrentProtectedId)?.name}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Top-Center: Active Sabotage Alert */}
            {snapshot.phase === 'PLAYING' && sabKind !== 'none' && (
              <div className="hidden max-w-md items-center gap-2.5 rounded-lg border border-rose-500/80 bg-rose-950/92 px-4 py-2.5 text-xs font-semibold text-rose-100 shadow-xl sm:flex">
                <AlertTriangle className="h-4 w-4 shrink-0 animate-pulse text-rose-400" />
                <span>{SABOTAGE_HINT[sabKind]}</span>
                {sabotageCountdownSec !== null && (
                  <span className="font-mono-tabular rounded bg-rose-500 px-2 py-0.5 text-xs font-bold text-white">
                    {sabotageCountdownSec}s
                  </span>
                )}
              </div>
            )}

            {/* Top-Right: Controls & Minimap */}
            <div className="flex flex-col items-end gap-2">
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setForceTouchUI((v) => !v)}
                  title="Toggle Mobile Touch Controls"
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                    forceTouchUI
                      ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                      : 'border-slate-700/80 bg-[#080d18]/90 text-slate-300 hover:text-white'
                  }`}
                >
                  <Smartphone className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#080d18]/90 text-slate-300 hover:text-white"
                >
                  {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                {snapshot.phase === 'PLAYING' && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!navMalfunctionForCrew) setTacticalMapOpen((v) => !v);
                    }}
                    title={navMalfunctionForCrew ? 'Navigation Offline' : 'Tactical Map (M)'}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#080d18]/90 text-slate-300 hover:text-white"
                  >
                    <MapIcon className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleLeaveRoom}
                  title="Leave Match"
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700/80 bg-[#080d18]/90 text-slate-300 hover:border-rose-500/60 hover:text-rose-300"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>

              <div className="pointer-events-auto">
                <Minimap
                  map={ORBIT_STATION_MAP}
                  playerPos={hudPos}
                  doorStates={doorsRef.current}
                  completedTasks={completedTaskSet}
                  assignedTaskIds={assignedTaskSet}
                  hideTasksForComms={commsJammedForCrew}
                  navMalfunction={navMalfunctionForCrew}
                  sabotageRoomId={sabKind !== 'none' ? SABOTAGE_ROOM_ID[sabKind] : null}
                  showSpawns={false}
                  variant="corner"
                  onOpenTactical={() => {
                    if (snapshot.phase === 'PLAYING' && !navMalfunctionForCrew) {
                      setTacticalMapOpen(true);
                    }
                  }}
                />
              </div>
            </div>
          </div>

          {/* Mobile Compact Sabotage Banner */}
          {snapshot.phase === 'PLAYING' && sabKind !== 'none' && (
            <div className="mx-auto flex items-center gap-2 rounded-lg border border-rose-500/80 bg-rose-950/92 px-3 py-1.5 text-[11px] font-semibold text-rose-100 sm:hidden">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
              <span className="truncate">{SABOTAGE_HINT[sabKind]}</span>
              {sabotageCountdownSec !== null && (
                <span className="font-mono-tabular font-bold text-rose-300">
                  {sabotageCountdownSec}s
                </span>
              )}
            </div>
          )}

          {/* Inside-Vent Travel Strip (Imposter) */}
          {currentVent && (
            <div className="pointer-events-auto mx-auto mb-3 flex flex-wrap items-center justify-center gap-2 rounded-xl border border-rose-500/60 bg-[#0b1220]/95 px-4 py-3 shadow-2xl">
              <span className="text-xs font-semibold text-rose-300">
                Inside {currentVent.label}:
              </span>
              {currentVent.connectedTo.map((targetId) => {
                const target = VENT_NETWORK.find((v) => v.id === targetId);
                if (!target) return null;
                return (
                  <button
                    key={target.id}
                    type="button"
                    onClick={() => {
                      orbitAudio.playTaskClick(1);
                      sendWs({ type: 'game:vent_move', targetVentId: target.id });
                    }}
                    className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 hover:text-slate-950"
                  >
                    Move to {target.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={handleVentToggle}
                className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-400"
              >
                Exit Vent (V)
              </button>
            </div>
          )}

          {/* Spectator Status Strip */}
          {snapshot.phase === 'PLAYING' && selfPlayer && !selfPlayer.alive && (
            <div className="mx-auto mb-2 flex items-center gap-2 rounded-lg border border-slate-700 bg-[#080d18]/90 px-4 py-2 text-xs text-slate-300">
              <Eye className="h-4 w-4 text-sky-400" />
              <span>Spectator Mode — float through walls and observe the remaining crew.</span>
            </div>
          )}

          {/* Desktop Action Bar (hidden when touch controls are shown so bottom edges stay clean) */}
          {!showTouchControls && (
            <div className="mb-2 flex flex-wrap items-center justify-center gap-2.5">
              {nearby && (
                <button
                  type="button"
                  onClick={handleInteract}
                  className="pointer-events-auto flex items-center gap-2 rounded-lg border border-amber-400/75 bg-[#0b1220]/95 px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:bg-slate-800"
                >
                  <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono-tabular text-[11px] font-bold text-slate-950">
                    E
                  </span>
                  <span>
                    {nearby.kind === 'door'
                      ? `${doorsRef.current[nearby.door.id]?.isOpen ? 'Close' : 'Open'} ${nearby.door.label}`
                      : nearby.kind === 'task'
                      ? nearby.task.title
                      : `Use ${nearby.prop.label || 'Console'}`}
                  </span>
                </button>
              )}

              {snapshot.phase === 'PLAYING' && selfPlayer?.alive && nearbyBody && (
                <button
                  type="button"
                  onClick={handleReportBody}
                  className="pointer-events-auto flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-400 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg hover:bg-amber-300"
                >
                  <Megaphone className="h-4 w-4" />
                  <span>Report {nearbyBody.victimName} (R)</span>
                </button>
              )}

              {snapshot.phase === 'PLAYING' && selfPlayer?.alive && isImposter && (
                <>
                  <button
                    type="button"
                    disabled={!nearbyKillTarget || (secrets?.killCooldownRemaining || 0) > 0}
                    onClick={handleEliminate}
                    className="pointer-events-auto flex items-center gap-2 rounded-lg border border-rose-500/80 bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg hover:bg-rose-500 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-900/90 disabled:text-slate-500"
                  >
                    <Skull className="h-4 w-4" />
                    <span>
                      {(secrets?.killCooldownRemaining || 0) > 0
                        ? `Eliminate (${secrets?.killCooldownRemaining}s)`
                        : nearbyKillTarget
                        ? `Eliminate ${nearbyKillTarget.name} (Q)`
                        : 'Eliminate (Q)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={sabKind !== 'none' || (secrets?.sabotageCooldownRemaining || 0) > 0}
                    onClick={() => setSabotageModalOpen(true)}
                    className="pointer-events-auto flex items-center gap-2 rounded-lg border border-rose-400/60 bg-[#0b1220]/95 px-3.5 py-2.5 text-xs font-semibold text-rose-200 shadow-lg hover:bg-rose-950 disabled:cursor-not-allowed disabled:border-slate-800 disabled:text-slate-500"
                  >
                    <AlertTriangle className="h-4 w-4" />
                    <span>
                      {(secrets?.sabotageCooldownRemaining || 0) > 0
                        ? `Sabotage (${secrets?.sabotageCooldownRemaining}s)`
                        : 'Sabotage'}
                    </span>
                  </button>

                  {(nearbyVent || selfPlayer.inVentId) && (
                    <button
                      type="button"
                      onClick={handleVentToggle}
                      className="pointer-events-auto flex items-center gap-2 rounded-lg border border-sky-400/70 bg-sky-500/20 px-3.5 py-2.5 text-xs font-semibold text-sky-200 shadow-lg hover:bg-sky-500/30"
                    >
                      <Wind className="h-4 w-4" />
                      <span>{selfPlayer.inVentId ? 'Exit Vent (V)' : 'Enter Vent (V)'}</span>
                    </button>
                  )}
                </>
              )}

              {snapshot.phase === 'PLAYING' &&
                selfPlayer?.alive &&
                secrets?.role === 'DETECTIVE' &&
                !secrets.detectiveUsedThisRound && (
                  <button
                    type="button"
                    disabled={!nearbyInvestigateTarget}
                    onClick={() => {
                      if (nearbyInvestigateTarget) {
                        sendWs({
                          type: 'role:detective_investigate',
                          targetId: nearbyInvestigateTarget.id,
                        });
                      }
                    }}
                    className="pointer-events-auto flex items-center gap-2 rounded-lg border border-teal-400/70 bg-teal-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg hover:bg-teal-400 disabled:cursor-not-allowed disabled:border-slate-700 disabled:bg-slate-900/90 disabled:text-slate-500"
                  >
                    <Search className="h-4 w-4" />
                    <span>
                      {nearbyInvestigateTarget
                        ? `Investigate ${nearbyInvestigateTarget.name}`
                        : 'Move Near Player to Investigate'}
                    </span>
                  </button>
                )}

              {snapshot.phase === 'PLAYING' &&
                selfPlayer?.alive &&
                secrets?.role === 'DOCTOR' &&
                !secrets.doctorUsedThisRound && (
                  <button
                    type="button"
                    onClick={() => {
                      if (nearbyProtectTarget) {
                        sendWs({ type: 'role:doctor_protect', targetId: nearbyProtectTarget.id });
                      } else {
                        setDoctorModalOpen(true);
                      }
                    }}
                    className="pointer-events-auto flex items-center gap-2 rounded-lg border border-emerald-400/70 bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg hover:bg-emerald-400"
                  >
                    <HeartPulse className="h-4 w-4" />
                    <span>
                      {nearbyProtectTarget
                        ? `Shield ${nearbyProtectTarget.name}`
                        : 'Assign Bio-Shield'}
                    </span>
                  </button>
                )}
            </div>
          )}
        </div>
      )}

      {/* MOBILE TOUCH CONTROLS */}
      {showTouchControls && (
        <TouchControls
          onMoveVector={(vec) => {
            touchVectorRef.current = vec;
          }}
          onAction={handleInteract}
          nearby={nearby}
          extraActions={mobileExtraActions}
        />
      )}

      {/* TASK MINI-GAME MODAL */}
      {activeTask && (
        <TaskModal
          task={activeTask}
          onComplete={(id) => {
            if (isImposter) {
              setFakeCompletedTasks((prev) => {
                const next = new Set(prev);
                next.add(id);
                return next;
              });
              showToast('Fake task simulated (does not count toward crew progress).', 'info');
            } else {
              sendWs({ type: 'game:complete_task', taskId: id });
              spawnParticles(localPlayerRef.current.x, localPlayerRef.current.y, '#34d399', 14);
            }
            setActiveTask(null);
          }}
          onClose={() => setActiveTask(null)}
        />
      )}

      {/* INTERACTIVE CONSOLES (Security Cams, Emergency Table, Sabotage Repair, Lab) */}
      {activeConsoleProp && snapshot && (
        <InteractiveConsoleModal
          prop={activeConsoleProp}
          sabotage={sabKind}
          doorStates={doorsRef.current}
          completedTasks={completedTaskSet}
          remotePlayers={remoteCameraList}
          bodies={snapshot.bodies}
          isAlive={Boolean(selfPlayer?.alive)}
          emergencyMeetingsLeft={selfPlayer?.emergencyMeetingsLeft || 0}
          meetingCooldownRemaining={snapshot.meetingCooldownRemaining}
          onCallEmergency={() => sendWs({ type: 'game:call_emergency' })}
          onResolveSabotage={() => sendWs({ type: 'game:repair_sabotage' })}
          onClose={() => setActiveConsoleProp(null)}
        />
      )}

      {/* IMPOSTER SABOTAGE MENU */}
      {sabotageModalOpen && secrets && (
        <SabotageMenuModal
          cooldownRemaining={secrets.sabotageCooldownRemaining}
          activeSabotage={sabKind}
          onTrigger={(kind) => sendWs({ type: 'game:sabotage', kind })}
          onClose={() => setSabotageModalOpen(false)}
        />
      )}

      {/* DOCTOR SHIELD TARGET SELECTOR */}
      {doctorModalOpen && snapshot && secrets?.role === 'DOCTOR' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#050811]/75 p-4"
          onClick={() => setDoctorModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-emerald-500/50 bg-[#0d1424] p-5 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="h-4 w-4 text-emerald-400" />
                <h2 className="font-display text-base font-bold text-white">Assign Round Shield</h2>
              </div>
              <button
                type="button"
                onClick={() => setDoctorModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-400">
              Protect one living crewmate this round. Cannot repeat your previous round target.
            </p>
            <div className="mt-3 space-y-2">
              {snapshot.players
                .filter((p) => p.alive)
                .map((p) => {
                  const col = getColorById(p.colorId);
                  const blocked = secrets.doctorLastProtectedId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={blocked}
                      onClick={() => {
                        sendWs({ type: 'role:doctor_protect', targetId: p.id });
                        setDoctorModalOpen(false);
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:border-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="h-3 w-3 rounded-full"
                          style={{ backgroundColor: col.body }}
                        />
                        {p.name}
                        {p.id === snapshot.selfId ? ' (Self)' : ''}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {blocked ? 'Used Last Round' : 'Protect'}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* TACTICAL MAP MODAL (M) */}
      {tacticalMapOpen && snapshot && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#050811]/85 p-4 sm:p-8"
          onClick={() => setTacticalMapOpen(false)}
        >
          <div
            className="flex w-full max-w-4xl items-center justify-between pb-3 text-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h2 className="font-display text-lg font-bold text-white">Tactical Ship Schematic</h2>
              <p className="text-xs text-slate-400">
                Yellow dots mark your assigned tasks · Green/Red bars show Blast Door status
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTacticalMapOpen(false)}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="w-full max-w-4xl" onClick={(e) => e.stopPropagation()}>
            <Minimap
              map={ORBIT_STATION_MAP}
              playerPos={hudPos}
              doorStates={doorsRef.current}
              completedTasks={completedTaskSet}
              assignedTaskIds={assignedTaskSet}
              hideTasksForComms={commsJammedForCrew}
              navMalfunction={navMalfunctionForCrew}
              sabotageRoomId={sabKind !== 'none' ? SABOTAGE_ROOM_ID[sabKind] : null}
              showSpawns={false}
              variant="tactical"
            />
          </div>
        </div>
      )}

      {/* EMERGENCY MEETING / VOTING / RESULTS */}
      {snapshot &&
        (snapshot.phase === 'MEETING_DISCUSSION' ||
          snapshot.phase === 'MEETING_VOTING' ||
          snapshot.phase === 'MEETING_RESULTS') && (
          <MeetingModal
            snapshot={snapshot}
            onVote={(targetId) => sendWs({ type: 'meeting:vote', targetId })}
            onSendChat={(text) => sendWs({ type: 'meeting:chat', text })}
          />
        )}

      {/* GAME OVER VICTORY SCREEN */}
      {snapshot?.phase === 'GAME_OVER' && (
        <GameOverModal
          snapshot={snapshot}
          onPlayAgain={() => sendWs({ type: 'game:play_again' })}
          onReturnToLobby={() => sendWs({ type: 'game:return_lobby' })}
        />
      )}
    </div>
  );
}
