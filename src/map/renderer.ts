import {
  DoorRuntimeState,
  MapVector2,
  OrbiterColor,
  OrbitMapBlueprint,
  PropDef,
  Rect,
  RoomChamfers,
  RoomDef,
  RoomFloorStyle,
  SabotageType,
} from './types';
import type { CosmeticAccessory, DownedBody } from '../shared/gameTypes';
import { VENT_NETWORK } from '../shared/gameTypes';
import { NearbyInteractable } from './collision';
import { MapTextureCache, TextureKey } from './textures';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface RenderPlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // radians
  walkCycle: number;
  color: OrbiterColor;
  label: string;
  alive?: boolean;
  accessory?: CosmeticAccessory;
  protectedGlow?: boolean;
  isImposterTag?: boolean;
}

export interface AmbientCrewBot {
  id: string;
  x: number;
  y: number;
  facing: number;
  walkCycle: number;
  color: OrbiterColor;
  label: string;
  waypoints: MapVector2[];
  waypointIndex: number;
  pauseTimer: number;
}

export interface DebugOverlayFlags {
  showSpawns: boolean;
  showCollisions: boolean;
  showRoomLabels: boolean;
}

interface Star {
  x: number;
  y: number;
  size: number;
  alpha: number;
  parallax: number;
  twinkleSpeed: number;
  color: string;
}

interface AmbientMote {
  baseX: number;
  baseY: number;
  radius: number;
  speed: number;
  phase: number;
  size: number;
  color: string;
}

interface MapChunk {
  x: number;
  y: number;
  w: number;
  h: number;
  canvas: HTMLCanvasElement;
}

type DrawEntity =
  | { kind: 'prop'; y: number; prop: PropDef }
  | { kind: 'char'; y: number; char: RenderPlayerState };

const CHUNK_W = 1000;
const CHUNK_H = 1140;
const CHUNK_COLS = 4;
const CHUNK_ROWS = 2;

const STATIC_NON_SOLID_PROPS = new Set([
  'pipe_run',
  'cable_conduit',
  'hazard_strip',
  'radiation_decal',
  'floor_vent',
  'warning_sign',
  'directional_sign',
  'room_plaque',
]);

export class OrbitMapRenderer {
  private stars: Star[] = [];
  private motes: AmbientMote[] = [];
  private textures = new MapTextureCache();
  private starTileCanvas: HTMLCanvasElement | null = null;
  private nebulaSprite: HTMLCanvasElement | null = null;
  private lightSprites = new Map<string, HTMLCanvasElement>();
  private groundChunks: MapChunk[] = [];
  private wallLabelChunks: MapChunk[] = [];
  private builtTexVersion = -1;
  private lastChunkBuildMs = 0;
  private builtChunkScale = 1;
  private entitiesScratch: DrawEntity[] = [];

  constructor() {
    const palette = ['#ffffff', '#e2e8f0', '#bae6fd', '#fde68a', '#cbd5e1'];
    for (let i = 0; i < 240; i++) {
      this.stars.push({
        x: Math.random() * 1024,
        y: Math.random() * 1024,
        size: 0.9 + Math.random() * 1.9,
        alpha: 0.35 + Math.random() * 0.65,
        parallax: 0.16,
        twinkleSpeed: 0.6 + Math.random() * 2.2,
        color: palette[i % palette.length],
      });
    }

    if (typeof document !== 'undefined') {
      const tile = document.createElement('canvas');
      tile.width = 1024;
      tile.height = 1024;
      const tctx = tile.getContext('2d');
      if (tctx) {
        for (const s of this.stars) {
          tctx.globalAlpha = s.alpha;
          tctx.fillStyle = s.color;
          tctx.beginPath();
          tctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          tctx.fill();
        }
        this.starTileCanvas = tile;
      }

      const neb = document.createElement('canvas');
      neb.width = 256;
      neb.height = 256;
      const nctx = neb.getContext('2d');
      if (nctx) {
        const g = nctx.createRadialGradient(128, 128, 12, 128, 128, 128);
        g.addColorStop(0, 'rgba(30, 58, 138, 0.11)');
        g.addColorStop(1, 'rgba(4, 6, 13, 0)');
        nctx.fillStyle = g;
        nctx.fillRect(0, 0, 256, 256);
        this.nebulaSprite = neb;
      }
    }

    // Lightweight atmospheric motes in Reactor, O2, Cafeteria, Navigation & Shields
    const moteZones = [
      { x: 280, y: 1050, spread: 140, count: 14, color: 'rgba(96, 165, 250, 0.5)' },
      { x: 2610, y: 850, spread: 130, count: 12, color: 'rgba(74, 222, 128, 0.45)' },
      { x: 1950, y: 600, spread: 300, count: 14, color: 'rgba(253, 230, 138, 0.32)' },
      { x: 3640, y: 1040, spread: 150, count: 10, color: 'rgba(56, 189, 248, 0.45)' },
      { x: 3120, y: 1680, spread: 140, count: 10, color: 'rgba(56, 189, 248, 0.4)' },
    ];
    for (const z of moteZones) {
      for (let i = 0; i < z.count; i++) {
        this.motes.push({
          baseX: z.x + (Math.random() - 0.5) * z.spread * 2,
          baseY: z.y + (Math.random() - 0.5) * z.spread * 1.4,
          radius: 10 + Math.random() * 20,
          speed: 0.5 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
          size: 1.4 + Math.random() * 1.9,
          color: z.color,
        });
      }
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    camX: number,
    camY: number,
    zoom: number,
    timeSec: number,
    map: OrbitMapBlueprint,
    doorStates: Record<string, DoorRuntimeState>,
    completedTasks: Set<string>,
    nearby: NearbyInteractable | null,
    player: RenderPlayerState | null,
    remotePlayers: RenderPlayerState[],
    particles: Particle[],
    debug: DebugOverlayFlags,
    sabotage: SabotageType = 'none',
    options?: {
      assignedTaskIds?: Set<string> | null;
      bodies?: DownedBody[];
      isImposter?: boolean;
      blackoutVision?: boolean;
      commsJammed?: boolean;
      lowPower?: boolean;
    }
  ) {
    // 1. Deep space void
    ctx.fillStyle = '#04060d';
    ctx.fillRect(0, 0, viewportW, viewportH);

    // 2. Parallax deep-space starfield (pre-baked tile)
    this.drawStarfield(ctx, viewportW, viewportH, camX, camY, timeSec);

    ctx.save();
    ctx.translate(viewportW / 2, viewportH / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);

    // Compute visible world bounds for culling
    const halfW = viewportW / (2 * zoom) + 180;
    const halfH = viewportH / (2 * zoom) + 180;
    const viewRect: Rect = {
      x: camX - halfW,
      y: camY - halfH,
      w: halfW * 2,
      h: halfH * 2,
    };

    const chunkScale = options?.lowPower ? 1 : 1.2;
    const chunksReady = this.ensureStaticChunks(map, timeSec * 1000, chunkScale);

    if (chunksReady) {
      // 3-5a. Blit cached static hull, corridors, room floors, inlays & static floor props
      for (let i = 0; i < this.groundChunks.length; i++) {
        const ch = this.groundChunks[i];
        if (!rectsOverlap(ch, viewRect)) continue;
        ctx.drawImage(ch.canvas, ch.x, ch.y, ch.w, ch.h);
      }

      // Dynamic thruster glow & beacon lights + Shields pulsing floor emblem
      this.drawDynamicHullEffects(ctx, timeSec, sabotage, viewRect);
      for (let i = 0; i < map.rooms.length; i++) {
        const r = map.rooms[i];
        if (r.id === 'shields' && rectsOverlap(r.bounds, viewRect)) {
          this.drawRoomFloorInlay(ctx, r, timeSec);
          break;
        }
      }

      // 5b. Only dynamic non-solid props (wall lights, security cameras, access panels)
      for (let i = 0; i < map.props.length; i++) {
        const p = map.props[i];
        if (p.solid || STATIC_NON_SOLID_PROPS.has(p.type)) continue;
        if (!rectsOverlap(expandRect(p.bounds, 120), viewRect)) continue;
        this.drawProp(ctx, p, timeSec, nearby, doorStates, sabotage);
      }
    } else {
      // Fallback non-DOM render path
      this.drawExteriorHullChassis(ctx, timeSec, sabotage);
      for (const c of map.corridors) {
        if (!rectsOverlap(c.bounds, viewRect)) continue;
        this.drawFloorRect(ctx, c.bounds, 'corridor', '#94a3b8', undefined, c.orientation);
        this.drawCorridorDetails(ctx, c.bounds, c.orientation);
      }
      this.drawReactorSecurityPlaque(ctx, viewRect);
      for (const r of map.rooms) {
        if (!rectsOverlap(r.bounds, viewRect)) continue;
        this.drawFloorRect(ctx, r.bounds, r.floorStyle, r.accentColor, r.chamfers);
        this.drawRoomFloorInlay(ctx, r, timeSec);
      }
      for (const p of map.props) {
        if (p.solid || !rectsOverlap(expandRect(p.bounds, 120), viewRect)) continue;
        this.drawProp(ctx, p, timeSec, nearby, doorStates, sabotage);
      }
    }

    // 6. Task interaction beacons on floor (filtered by assignedTaskIds when in match, hidden when Comms jammed for crew)
    const assigned = options?.assignedTaskIds;
    const hideTasksForComms = Boolean(options?.commsJammed && !options?.isImposter);
    if (!hideTasksForComms) {
      for (let i = 0; i < map.tasks.length; i++) {
        const task = map.tasks[i];
        if (assigned && !assigned.has(task.id)) continue;
        if (
          task.position.x + 120 < viewRect.x ||
          task.position.x - 120 > viewRect.x + viewRect.w ||
          task.position.y + 120 < viewRect.y ||
          task.position.y - 120 > viewRect.y + viewRect.h
        ) {
          continue;
        }
        const done = completedTasks.has(task.id);
        const isActive = nearby?.kind === 'task' && nearby.task.id === task.id;
        this.drawTaskHalo(ctx, task.position.x, task.position.y, task.radius, done, isActive, timeSec);
      }
    }

    // 6b. Imposter Vent Halos
    if (options?.isImposter) {
      for (let i = 0; i < VENT_NETWORK.length; i++) {
        const vent = VENT_NETWORK[i];
        if (
          vent.x + 60 < viewRect.x ||
          vent.x - 60 > viewRect.x + viewRect.w ||
          vent.y + 60 < viewRect.y ||
          vent.y - 60 > viewRect.y + viewRect.h
        ) {
          continue;
        }
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 3.2);
        ctx.strokeStyle = `rgba(244, 63, 94, ${0.55 * pulse})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(vent.x, vent.y, 32, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 6c. Downed Suit Beacons (Non-graphic elimination markers)
    if (options?.bodies) {
      for (let i = 0; i < options.bodies.length; i++) {
        const body = options.bodies[i];
        if (
          body.x + 60 < viewRect.x ||
          body.x - 60 > viewRect.x + viewRect.w ||
          body.y + 60 < viewRect.y ||
          body.y - 60 > viewRect.y + viewRect.h
        ) {
          continue;
        }
        this.drawDownedBody(ctx, body, timeSec);
      }
    }

    // 7. Door thresholds & animated blast doors
    for (let i = 0; i < map.doors.length; i++) {
      const door = map.doors[i];
      if (!rectsOverlap(door.bounds, viewRect)) continue;
      const state = doorStates[door.id] || { isOpen: door.defaultOpen, openProgress: door.defaultOpen ? 1 : 0 };
      const isHighlighted = nearby?.kind === 'door' && nearby.door.id === door.id;
      this.drawDoor(ctx, door.bounds, door.orientation, state.openProgress, isHighlighted, timeSec);
    }

    // 8. Solid props + characters sorted by Y for crisp 2.5D overlap (zero per-frame array churn)
    const entities = this.entitiesScratch;
    entities.length = 0;
    for (let i = 0; i < map.props.length; i++) {
      const p = map.props[i];
      if (!p.solid || !rectsOverlap(p.bounds, viewRect)) continue;
      entities.push({ kind: 'prop', y: p.bounds.y + p.bounds.h, prop: p });
    }
    for (let i = 0; i < remotePlayers.length; i++) {
      entities.push({ kind: 'char', y: remotePlayers[i].y, char: remotePlayers[i] });
    }
    if (player) {
      entities.push({ kind: 'char', y: player.y, char: player });
    }
    entities.sort((a, b) => a.y - b.y);

    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (ent.kind === 'prop') {
        this.drawProp(ctx, ent.prop, timeSec, nearby, doorStates, sabotage);
      } else {
        this.drawOrbiter(ctx, ent.char);
      }
    }

    // 9. Ambient floating motes & footstep/steam particles
    if (!options?.lowPower) {
      this.drawAmbientMotes(ctx, timeSec, viewRect);
    }
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha * 0.65;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 10 & 12. 2.5D Walls + Room Labels (cached in static chunks when showRoomLabels is active)
    if (chunksReady && debug.showRoomLabels) {
      for (let i = 0; i < this.wallLabelChunks.length; i++) {
        const ch = this.wallLabelChunks[i];
        if (!rectsOverlap(ch, viewRect)) continue;
        ctx.drawImage(ch.canvas, ch.x, ch.y, ch.w, ch.h);
      }
      // 11. Subtle Atmospheric Lighting Pools & Sabotage Emergency Lighting (fast pre-baked sprites)
      this.drawLighting(ctx, map, timeSec, viewRect, sabotage);
    } else {
      for (const w of map.walls) {
        if (!rectsOverlap({ x: w.x, y: w.y, w: w.w, h: w.h + 24 }, viewRect)) continue;
        this.drawWall(ctx, w);
      }
      this.drawLighting(ctx, map, timeSec, viewRect, sabotage);
      if (debug.showRoomLabels) {
        this.drawRoomLabels(ctx, map);
      }
    }

    if (debug.showSpawns) {
      this.drawSpawnMarkers(ctx, map, timeSec);
    }
    if (debug.showCollisions) {
      this.drawCollisionWireframes(ctx, map, doorStates);
    }

    ctx.restore();

    // Screen-space electrical blackout vision restriction for living crew
    if (options?.blackoutVision && player) {
      const visionGrad = ctx.createRadialGradient(
        viewportW / 2,
        viewportH / 2,
        Math.min(viewportW, viewportH) * 0.14,
        viewportW / 2,
        viewportH / 2,
        Math.min(viewportW, viewportH) * 0.42
      );
      visionGrad.addColorStop(0, 'rgba(4, 6, 13, 0)');
      visionGrad.addColorStop(0.65, 'rgba(4, 6, 13, 0.72)');
      visionGrad.addColorStop(1, 'rgba(4, 6, 13, 0.96)');
      ctx.fillStyle = visionGrad;
      ctx.fillRect(0, 0, viewportW, viewportH);
    }

    // Screen-space subtle emergency pulse border when sabotage active
    if (sabotage !== 'none') {
      const alarm = 0.5 + 0.5 * Math.sin(timeSec * 5.5);
      const edgeGrad = ctx.createRadialGradient(
        viewportW / 2,
        viewportH / 2,
        Math.min(viewportW, viewportH) * 0.35,
        viewportW / 2,
        viewportH / 2,
        Math.max(viewportW, viewportH) * 0.72
      );
      edgeGrad.addColorStop(0, 'rgba(220, 38, 38, 0)');
      edgeGrad.addColorStop(1, `rgba(220, 38, 38, ${0.18 * alarm})`);
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, viewportW, viewportH);
    }
  }

  private ensureStaticChunks(map: OrbitMapBlueprint, nowMs: number, chunkScale: number): boolean {
    if (typeof document === 'undefined') return false;
    const texVersion = this.textures.getVersion();
    const needsInitial = this.groundChunks.length === 0 || this.builtChunkScale !== chunkScale;
    const needsTexRefresh =
      !needsInitial && texVersion !== this.builtTexVersion && nowMs - this.lastChunkBuildMs >= 260;

    if (!needsInitial && !needsTexRefresh) {
      return true;
    }

    this.builtTexVersion = texVersion;
    this.builtChunkScale = chunkScale;
    this.lastChunkBuildMs = nowMs;

    if (needsInitial) {
      this.groundChunks = [];
      this.wallLabelChunks = [];
      for (let row = 0; row < CHUNK_ROWS; row++) {
        for (let col = 0; col < CHUNK_COLS; col++) {
          const x = col * CHUNK_W;
          const y = row * CHUNK_H;
          const gc = document.createElement('canvas');
          gc.width = Math.round(CHUNK_W * chunkScale);
          gc.height = Math.round(CHUNK_H * chunkScale);
          this.groundChunks.push({ x, y, w: CHUNK_W, h: CHUNK_H, canvas: gc });

          const wc = document.createElement('canvas');
          wc.width = Math.round(CHUNK_W * chunkScale);
          wc.height = Math.round(CHUNK_H * chunkScale);
          this.wallLabelChunks.push({ x, y, w: CHUNK_W, h: CHUNK_H, canvas: wc });
        }
      }
    }

    // Bake static ground chunks
    for (let i = 0; i < this.groundChunks.length; i++) {
      const ch = this.groundChunks[i];
      const gctx = ch.canvas.getContext('2d');
      if (!gctx) continue;
      gctx.setTransform(1, 0, 0, 1, 0, 0);
      gctx.clearRect(0, 0, ch.canvas.width, ch.canvas.height);
      gctx.save();
      gctx.scale(chunkScale, chunkScale);
      gctx.translate(-ch.x, -ch.y);

      const chunkRect: Rect = { x: ch.x - 40, y: ch.y - 40, w: ch.w + 80, h: ch.h + 80 };
      this.drawExteriorHullChassisStatic(gctx);

      for (const c of map.corridors) {
        if (!rectsOverlap(c.bounds, chunkRect)) continue;
        this.drawFloorRect(gctx, c.bounds, 'corridor', '#94a3b8', undefined, c.orientation);
        this.drawCorridorDetails(gctx, c.bounds, c.orientation);
      }

      this.drawReactorSecurityPlaque(gctx, chunkRect);

      for (const r of map.rooms) {
        if (!rectsOverlap(r.bounds, chunkRect)) continue;
        this.drawFloorRect(gctx, r.bounds, r.floorStyle, r.accentColor, r.chamfers);
        if (r.id !== 'shields') {
          this.drawRoomFloorInlay(gctx, r, 0);
        }
      }

      for (const p of map.props) {
        if (p.solid || !STATIC_NON_SOLID_PROPS.has(p.type)) continue;
        if (!rectsOverlap(expandRect(p.bounds, 40), chunkRect)) continue;
        this.drawProp(gctx, p, 0, null, {}, 'none');
      }

      gctx.restore();
    }

    // Bake static walls & room labels chunks
    for (let i = 0; i < this.wallLabelChunks.length; i++) {
      const ch = this.wallLabelChunks[i];
      const wctx = ch.canvas.getContext('2d');
      if (!wctx) continue;
      wctx.setTransform(1, 0, 0, 1, 0, 0);
      wctx.clearRect(0, 0, ch.canvas.width, ch.canvas.height);
      wctx.save();
      wctx.scale(chunkScale, chunkScale);
      wctx.translate(-ch.x, -ch.y);

      const chunkRect: Rect = { x: ch.x - 60, y: ch.y - 60, w: ch.w + 120, h: ch.h + 120 };
      for (const w of map.walls) {
        if (!rectsOverlap({ x: w.x, y: w.y, w: w.w, h: w.h + 24 }, chunkRect)) continue;
        this.drawWall(wctx, w);
      }
      this.drawRoomLabels(wctx, map);
      wctx.restore();
    }

    return true;
  }

  private drawReactorSecurityPlaque(ctx: CanvasRenderingContext2D, viewRect: Rect) {
    const reactorSecPlaque: Rect = { x: 568, y: 1004, w: 304, h: 112 };
    if (!rectsOverlap(reactorSecPlaque, viewRect)) return;
    const signImg = this.textures.getImage('floorReactorSecSign');
    if (!signImg) return;
    ctx.save();
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.roundRect(reactorSecPlaque.x, reactorSecPlaque.y, reactorSecPlaque.w, reactorSecPlaque.h, 8);
    ctx.clip();
    ctx.drawImage(
      signImg,
      reactorSecPlaque.x,
      reactorSecPlaque.y,
      reactorSecPlaque.w,
      reactorSecPlaque.h
    );
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(
      reactorSecPlaque.x,
      reactorSecPlaque.y,
      reactorSecPlaque.w,
      reactorSecPlaque.h
    );
    ctx.restore();
  }

  private getLightSprite(color: string): HTMLCanvasElement | null {
    const cached = this.lightSprites.get(color);
    if (cached) return cached;
    if (typeof document === 'undefined') return null;

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const gctx = c.getContext('2d');
    if (!gctx) return null;

    const grad = gctx.createRadialGradient(128, 128, 6, 128, 128, 128);
    grad.addColorStop(0, hexToRgba(color, 1));
    grad.addColorStop(1, hexToRgba(color, 0));
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 256, 256);

    this.lightSprites.set(color, c);
    return c;
  }

  private drawStarfield(
    ctx: CanvasRenderingContext2D,
    viewportW: number,
    viewportH: number,
    camX: number,
    camY: number,
    timeSec: number
  ) {
    if (this.nebulaSprite) {
      const nebX = viewportW * 0.2 - camX * 0.04;
      const nebY = viewportH * 0.22 - camY * 0.04;
      ctx.drawImage(this.nebulaSprite, nebX - 580, nebY - 580, 1160, 1160);
    }

    if (this.starTileCanvas) {
      const tileSize = 1024;
      const offX = -(((camX * 0.16) % tileSize + tileSize) % tileSize);
      const offY = -(((camY * 0.16) % tileSize + tileSize) % tileSize);
      ctx.save();
      ctx.globalAlpha = 0.85 + 0.15 * Math.sin(timeSec * 1.4);
      for (let x = offX; x < viewportW; x += tileSize) {
        for (let y = offY; y < viewportH; y += tileSize) {
          ctx.drawImage(this.starTileCanvas, x, y);
        }
      }
      ctx.restore();
      return;
    }

    for (const s of this.stars) {
      const sx = ((s.x - camX * s.parallax) % (viewportW + 200) + (viewportW + 200)) % (viewportW + 200) - 100;
      const sy = ((s.y - camY * s.parallax) % (viewportH + 200) + (viewportH + 200)) % (viewportH + 200) - 100;
      const twinkle = 0.65 + 0.35 * Math.sin(timeSec * s.twinkleSpeed + s.x);
      ctx.globalAlpha = s.alpha * twinkle;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawExteriorHullChassisStatic(ctx: CanvasRenderingContext2D) {
    // Main armored spaceship silhouette wrapping all rooms, corridors, and structural voids
    ctx.save();
    ctx.fillStyle = '#36404d';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.moveTo(1360, 220);
    ctx.lineTo(1500, 72);
    ctx.lineTo(2340, 72);
    ctx.lineTo(2460, 195);
    ctx.lineTo(2715, 195);
    ctx.lineTo(2720, 78);
    ctx.lineTo(3110, 78);
    ctx.lineTo(3240, 210);
    ctx.lineTo(3640, 620);
    ctx.lineTo(3800, 680);
    ctx.lineTo(3935, 815);
    ctx.lineTo(3935, 1275);
    ctx.lineTo(3800, 1410);
    ctx.lineTo(3520, 1440);
    ctx.lineTo(3420, 1875);
    ctx.lineTo(3310, 1985);
    ctx.lineTo(2860, 1985);
    ctx.lineTo(2760, 2165);
    ctx.lineTo(2675, 2245);
    ctx.lineTo(2395, 2245);
    ctx.lineTo(2315, 2165);
    ctx.lineTo(2245, 2095);
    ctx.lineTo(2160, 2165);
    ctx.lineTo(1755, 2165);
    ctx.lineTo(1675, 2085);
    ctx.lineTo(1600, 2085);
    ctx.lineTo(1545, 2055);
    ctx.lineTo(1010, 2055);
    ctx.lineTo(940, 1980);
    ctx.lineTo(845, 1980);
    ctx.lineTo(790, 2065);
    ctx.lineTo(410, 2065);
    ctx.lineTo(315, 1955);
    ctx.lineTo(315, 1525);
    ctx.lineTo(185, 1495);
    ctx.lineTo(32, 1340);
    ctx.lineTo(32, 780);
    ctx.lineTo(185, 625);
    ctx.lineTo(315, 595);
    ctx.lineTo(315, 250);
    ctx.lineTo(435, 148);
    ctx.lineTo(835, 148);
    ctx.lineTo(890, 220);
    ctx.closePath();
    ctx.fill();

    const hullPat = this.textures.getPattern(ctx, 'wallExterior', 96, 50);
    if (hullPat) {
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = hullPat;
      ctx.fillRect(0, 50, 4000, 2220);
      ctx.restore();
    }
    ctx.stroke();

    ctx.fillStyle = '#2b3440';
    ctx.beginPath();
    ctx.roundRect(790, 620, 2400, 1080, 32);
    ctx.fill();

    const circuitPat = this.textures.getPattern(ctx, 'hudCircuitSilver', 180, 180);
    if (circuitPat) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(790, 620, 2400, 1080, 32);
      ctx.clip();
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = circuitPat;
      ctx.fillRect(790, 620, 2400, 1080);
      ctx.restore();
    }

    ctx.strokeStyle = '#1d242e';
    ctx.lineWidth = 3;
    const seams: Array<[number, number, number, number]> = [
      [3200, 180, 3550, 680],
      [3220, 300, 3560, 680],
      [3380, 1440, 3380, 1900],
      [840, 1910, 1680, 1910],
      [360, 1955, 790, 1955],
      [215, 1465, 215, 1920],
      [215, 220, 215, 655],
    ];
    for (const [x1, y1, x2, y2] of seams) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    for (const ty of [360, 1665]) {
      ctx.fillStyle = '#252d38';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(268, ty, 52, 115, 8);
      ctx.fill();
      ctx.stroke();
    }

    const hullGrilles: Rect[] = [
      { x: 455, y: 1965, w: 120, h: 68 },
      { x: 1125, y: 1915, w: 345, h: 108 },
      { x: 1850, y: 2015, w: 195, h: 105 },
    ];
    for (const g of hullGrilles) {
      ctx.fillStyle = '#1b222c';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(g.x, g.y, g.w, g.h, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f141c';
      const cols = g.w > 220 ? 5 : 3;
      const pad = 12;
      const slotW = (g.w - pad * 2 - (cols - 1) * 8) / cols;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < 3; r++) {
          const sx = g.x + pad + c * (slotW + 8);
          const sy = g.y + 12 + r * ((g.h - 24) / 3);
          ctx.fillRect(sx, sy, slotW, (g.h - 32) / 3);
        }
      }
    }
    ctx.restore();
  }

  private drawDynamicHullEffects(
    ctx: CanvasRenderingContext2D,
    timeSec: number,
    sabotage: SabotageType,
    viewRect: Rect
  ) {
    const thrSprite = this.getLightSprite('#38bdf8');
    if (thrSprite && viewRect.x < 420) {
      for (const ty of [360, 1665]) {
        const thrustPulse = 0.55 + 0.25 * Math.sin(timeSec * 5.2 + ty);
        ctx.save();
        ctx.globalAlpha = 0.44 * thrustPulse;
        ctx.drawImage(thrSprite, 250 - 95, ty + 58 - 95, 190, 190);
        ctx.restore();
      }
    }

    if (Math.sin(timeSec * 3.5) > 0.25) {
      ctx.fillStyle = sabotage !== 'none' ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(1520, 82, 5, 0, Math.PI * 2);
      ctx.arc(2320, 82, 5, 0, Math.PI * 2);
      ctx.arc(3922, 1040, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawExteriorHullChassis(ctx: CanvasRenderingContext2D, timeSec: number, sabotage: SabotageType) {
    this.drawExteriorHullChassisStatic(ctx);
    this.drawDynamicHullEffects(ctx, timeSec, sabotage, { x: 0, y: 0, w: 4000, h: 2280 });
  }

  private traceChamferedRectPath(ctx: CanvasRenderingContext2D, r: Rect, ch?: RoomChamfers) {
    const tl = ch?.tl || 0;
    const tr = ch?.tr || 0;
    const bl = ch?.bl || 0;
    const br = ch?.br || 0;
    ctx.beginPath();
    ctx.moveTo(r.x + tl, r.y);
    ctx.lineTo(r.x + r.w - tr, r.y);
    if (tr > 0) ctx.lineTo(r.x + r.w, r.y + tr);
    ctx.lineTo(r.x + r.w, r.y + r.h - br);
    if (br > 0) ctx.lineTo(r.x + r.w - br, r.y + r.h);
    ctx.lineTo(r.x + bl, r.y + r.h);
    if (bl > 0) ctx.lineTo(r.x, r.y + r.h - bl);
    ctx.lineTo(r.x, r.y + tl);
    ctx.closePath();
  }

  private drawFloorRect(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    style: RoomFloorStyle,
    _accent: string,
    chamfers?: RoomChamfers,
    orientation?: 'horizontal' | 'vertical' | 'hub'
  ) {
    const baseColors: Record<RoomFloorStyle, string> = {
      cafeteria: '#ccc3b0',
      upper_engine: '#684539',
      lower_engine: '#684539',
      reactor: '#4e426b',
      lab: '#546b7d',
      weapons: '#82474e',
      o2: '#6b655f',
      navigation: '#4b576d',
      comms: '#465264',
      storage: '#75665f',
      electrical: '#60523e',
      medbay: '#9cb1c0',
      security: '#5b6052',
      admin: '#5d846f',
      observation: '#4b576d',
      hydroponics: '#546b5f',
      airlock: '#57606e',
      shields: '#666354',
      corridor: '#6e7785',
    };

    ctx.save();
    if (chamfers) {
      this.traceChamferedRectPath(ctx, r, chamfers);
      ctx.clip();
    }

    ctx.fillStyle = baseColors[style];
    ctx.fillRect(r.x, r.y, r.w, r.h);

    if (style === 'cafeteria') {
      const pat = this.textures.getPattern(ctx, 'floorCafeteria', 96, 96);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        const grain = this.textures.getPattern(ctx, 'floorGroundGrain', 128, 128);
        if (grain) {
          ctx.globalAlpha = 0.07;
          ctx.fillStyle = grain;
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.globalAlpha = 1;
        }
      } else {
        // Fallback warm cream/tan diamond checkerboard
        const size = 48;
        ctx.fillStyle = '#c1b6a1';
        ctx.save();
        const cx = r.x + r.w / 2;
        const cy = r.y + r.h / 2;
        ctx.translate(cx, cy);
        ctx.rotate(Math.PI / 4);
        const span = Math.max(r.w, r.h) * 1.1;
        for (let ix = -span; ix < span; ix += size) {
          const colIdx = Math.round(ix / size);
          for (let iy = -span; iy < span; iy += size) {
            const rowIdx = Math.round(iy / size);
            if ((colIdx + rowIdx) % 2 === 0) {
              ctx.fillRect(ix, iy, size, size);
            }
          }
        }
        ctx.restore();
      }
    } else if (style === 'o2') {
      // Reference O2 split floor: warm utility deck on left, cool slate-cyan tile on right
      const splitX = r.x + r.w * 0.45;
      const leftPat = this.textures.getPattern(ctx, 'floorElectrical', 120, 120);
      if (leftPat) {
        ctx.fillStyle = leftPat;
        ctx.fillRect(r.x, r.y, r.w * 0.45, r.h);
      }

      ctx.fillStyle = '#536574';
      ctx.fillRect(splitX, r.y, r.w * 0.55, r.h);
      const rightPat = this.textures.getPattern(ctx, 'floorMedbay', 160, 186);
      if (rightPat) {
        ctx.fillStyle = rightPat;
        ctx.fillRect(splitX, r.y, r.w * 0.55, r.h);
        ctx.fillStyle = 'rgba(64, 88, 108, 0.24)';
        ctx.fillRect(splitX, r.y, r.w * 0.55, r.h);
      }

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
      ctx.lineWidth = 1.5;
      const step = 48;
      ctx.beginPath();
      for (let x = r.x + step; x < r.x + r.w; x += step) {
        ctx.moveTo(x, r.y);
        ctx.lineTo(x, r.y + r.h);
      }
      for (let y = r.y + step; y < r.y + r.h; y += step) {
        ctx.moveTo(r.x, y);
        ctx.lineTo(r.x + r.w, y);
      }
      ctx.stroke();
    } else if (style === 'corridor') {
      const rotate = orientation === 'vertical';
      const pat = this.textures.getPattern(ctx, 'floorCorridor', 240, 160, rotate);
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(r.x, r.y, r.w, r.h);
        const chevPat = this.textures.getPattern(ctx, 'floorCorridorChevrons', 240, 160, rotate);
        if (chevPat) {
          ctx.globalAlpha = 0.14;
          ctx.fillStyle = chevPat;
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.globalAlpha = 1;
        }
      } else {
        // Fallback steel hallway tile grid
        const step = 40;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = r.x + step; x < r.x + r.w; x += step) {
          ctx.moveTo(x, r.y);
          ctx.lineTo(x, r.y + r.h);
        }
        for (let y = r.y + step; y < r.y + r.h; y += step) {
          ctx.moveTo(r.x, y);
          ctx.lineTo(r.x + r.w, y);
        }
        ctx.stroke();
      }
    } else {
      const roomTexSpec: Partial<
        Record<
          RoomFloorStyle,
          { key: TextureKey; w: number; h: number; glaze?: string; grain?: number; hudBorder?: TextureKey }
        >
      > = {
        admin: { key: 'floorAdmin', w: 384, h: 208 },
        reactor: { key: 'floorReactor', w: 160, h: 186 },
        navigation: {
          key: 'floorReactor',
          w: 160,
          h: 186,
          glaze: 'rgba(54, 72, 98, 0.35)',
          hudBorder: 'hudCircuitSilver',
        },
        medbay: { key: 'floorMedbay', w: 160, h: 186, glaze: 'rgba(220, 238, 250, 0.22)' },
        security: { key: 'floorSecurity', w: 80, h: 80 },
        electrical: { key: 'floorElectrical', w: 120, h: 120, hudBorder: 'hudCircuitGold' },
        storage: { key: 'floorStorage', w: 160, h: 96, grain: 0.08 },
        comms: { key: 'floorComms', w: 160, h: 160 },
        upper_engine: { key: 'floorEngine', w: 80, h: 80, glaze: 'rgba(116, 56, 40, 0.40)' },
        lower_engine: { key: 'floorEngine', w: 80, h: 80, glaze: 'rgba(116, 56, 40, 0.40)' },
        shields: { key: 'floorShields', w: 160, h: 112, glaze: 'rgba(88, 84, 68, 0.28)' },
        weapons: { key: 'floorWeapons', w: 160, h: 112, glaze: 'rgba(132, 52, 60, 0.45)' },
      };

      const spec = roomTexSpec[style];
      const pat = spec ? this.textures.getPattern(ctx, spec.key, spec.w, spec.h) : null;

      if (pat && spec) {
        ctx.fillStyle = pat;
        ctx.fillRect(r.x, r.y, r.w, r.h);

        if (spec.glaze) {
          ctx.fillStyle = spec.glaze;
          ctx.fillRect(r.x, r.y, r.w, r.h);
        }

        if (spec.grain) {
          const grainPat = this.textures.getPattern(ctx, 'floorGroundGrain', 128, 128);
          if (grainPat) {
            ctx.globalAlpha = spec.grain;
            ctx.fillStyle = grainPat;
            ctx.fillRect(r.x, r.y, r.w, r.h);
            ctx.globalAlpha = 1;
          }
        }

        if (spec.hudBorder) {
          const hudPat = this.textures.getPattern(ctx, spec.hudBorder, 160, 160);
          if (hudPat) {
            ctx.save();
            ctx.globalAlpha = 0.2;
            ctx.strokeStyle = hudPat;
            ctx.lineWidth = 20;
            if (chamfers) {
              this.traceChamferedRectPath(ctx, r, chamfers);
              ctx.stroke();
            } else {
              ctx.strokeRect(r.x + 10, r.y + 10, r.w - 20, r.h - 20);
            }
            ctx.restore();
          }
        }
      } else {
        // Fallback room floor deck plates & tile grid
        const step = style === 'medbay' || style === 'admin' || style === 'security' ? 40 : 80;
        ctx.strokeStyle =
          style === 'medbay' ? 'rgba(15, 23, 42, 0.16)' : 'rgba(10, 14, 22, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let x = r.x + step; x < r.x + r.w; x += step) {
          ctx.moveTo(x, r.y);
          ctx.lineTo(x, r.y + r.h);
        }
        for (let y = r.y + step; y < r.y + r.h; y += step) {
          ctx.moveTo(r.x, y);
          ctx.lineTo(r.x + r.w, y);
        }
        ctx.stroke();
      }

      // Subtle floor perimeter shading for depth
      ctx.strokeStyle = 'rgba(9, 13, 22, 0.26)';
      ctx.lineWidth = 8;
      if (chamfers) {
        this.traceChamferedRectPath(ctx, r, chamfers);
        ctx.stroke();
      } else {
        ctx.strokeRect(r.x, r.y, r.w, r.h);
      }
    }

    ctx.restore();
  }

  private drawCorridorDetails(
    ctx: CanvasRenderingContext2D,
    r: Rect,
    orientation: 'horizontal' | 'vertical' | 'hub'
  ) {
    // Subtle dark edge trim & divider seam along hallway walls
    ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
    if (orientation === 'horizontal') {
      ctx.fillRect(r.x, r.y, r.w, 8);
      ctx.fillRect(r.x, r.y + r.h - 8, r.w, 8);
    } else if (orientation === 'vertical') {
      ctx.fillRect(r.x, r.y, 8, r.h);
      ctx.fillRect(r.x + r.w - 8, r.y, 8, r.h);
    }

    const divPat = this.textures.getPattern(
      ctx,
      'trimDivider',
      120,
      18,
      orientation === 'vertical'
    );
    if (divPat) {
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = divPat;
      if (orientation === 'horizontal') {
        ctx.fillRect(r.x, r.y + r.h / 2 - 5, r.w, 10);
      } else if (orientation === 'vertical') {
        ctx.fillRect(r.x + r.w / 2 - 5, r.y, 10, r.h);
      }
      ctx.restore();
    }
  }

  private drawRoomFloorInlay(ctx: CanvasRenderingContext2D, room: RoomDef, timeSec: number) {
    const cx = room.bounds.x + room.bounds.w / 2;
    const cy = room.bounds.y + room.bounds.h / 2;

    if (room.id === 'shields') {
      // Glowing blue Shield Emblem inlaid in center of Shields floor
      const pulse = 0.85 + 0.15 * Math.sin(timeSec * 2.2);
      ctx.save();
      ctx.translate(cx - 20, cy + 10);

      ctx.fillStyle = `rgba(59, 130, 246, ${0.22 * pulse})`;
      ctx.beginPath();
      ctx.arc(0, 0, 74, 0, Math.PI * 2);
      ctx.fill();

      // Outer shield silhouette
      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -48);
      ctx.lineTo(42, -32);
      ctx.quadraticCurveTo(42, 18, 0, 48);
      ctx.quadraticCurveTo(-42, 18, -42, -32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner blue gradient half-shield
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath();
      ctx.moveTo(0, -39);
      ctx.lineTo(33, -25);
      ctx.quadraticCurveTo(33, 14, 0, 38);
      ctx.quadraticCurveTo(-33, 14, -33, -25);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.moveTo(0, -39);
      ctx.lineTo(0, 38);
      ctx.quadraticCurveTo(-33, 14, -33, -25);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (room.id === 'navigation') {
      // Sleek forward navigation chevron arrow inlaid in floor
      ctx.save();
      ctx.translate(cx - 20, cy);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-26, -30);
      ctx.lineTo(28, 0);
      ctx.lineTo(-26, 30);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (room.id === 'reactor') {
      // Caution ring around central plasma core
      ctx.strokeStyle = 'rgba(234, 179, 8, 0.36)';
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(280, 1050, 96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawTaskHalo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    completed: boolean,
    isActive: boolean,
    timeSec: number
  ) {
    const pulse = 0.7 + 0.3 * Math.sin(timeSec * 3.4);
    if (completed) {
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    ctx.save();
    ctx.strokeStyle = isActive ? 'rgba(250, 204, 21, 0.9)' : `rgba(56, 189, 248, ${0.38 * pulse})`;
    ctx.lineWidth = isActive ? 3 : 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(x, y, isActive ? radius * 0.55 : 26 + pulse * 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = isActive ? '#facc15' : '#38bdf8';
    ctx.translate(x, y);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-5, -5, 10, 10);
    ctx.restore();
  }

  private drawDoor(
    ctx: CanvasRenderingContext2D,
    b: Rect,
    orientation: 'horizontal' | 'vertical',
    openProgress: number,
    highlighted: boolean,
    timeSec: number
  ) {
    ctx.fillStyle = '#202733';
    ctx.fillRect(b.x, b.y, b.w, b.h);

    ctx.strokeStyle = highlighted ? '#facc15' : 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = highlighted ? 2.5 : 1.5;
    ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);

    const closedFactor = 1 - openProgress;
    if (closedFactor > 0.02) {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = '#090d16';
      ctx.lineWidth = 2;

      if (orientation === 'horizontal') {
        const leafW = (b.w / 2) * closedFactor;
        ctx.fillRect(b.x, b.y + 4, leafW, b.h - 8);
        ctx.strokeRect(b.x, b.y + 4, leafW, b.h - 8);
        ctx.fillRect(b.x + b.w - leafW, b.y + 4, leafW, b.h - 8);
        ctx.strokeRect(b.x + b.w - leafW, b.y + 4, leafW, b.h - 8);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(b.x + Math.max(0, leafW - 6), b.y + 6, 4, b.h - 12);
        ctx.fillRect(b.x + b.w - leafW + 2, b.y + 6, 4, b.h - 12);
      } else {
        const leafH = (b.h / 2) * closedFactor;
        ctx.fillRect(b.x + 4, b.y, b.w - 8, leafH);
        ctx.strokeRect(b.x + 4, b.y, b.w - 8, leafH);
        ctx.fillRect(b.x + 4, b.y + b.h - leafH, b.w - 8, leafH);
        ctx.strokeRect(b.x + 4, b.y + b.h - leafH, b.w - 8, leafH);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(b.x + 6, b.y + Math.max(0, leafH - 6), b.w - 12, 4);
        ctx.fillRect(b.x + 6, b.y + b.h - leafH + 2, b.w - 12, 4);
      }
    }

    const ledPulse = 0.7 + 0.3 * Math.sin(timeSec * 4);
    ctx.fillStyle = openProgress > 0.5 ? `rgba(16, 185, 129, ${ledPulse})` : `rgba(239, 68, 68, ${ledPulse})`;
    ctx.beginPath();
    ctx.arc(b.x + 10, b.y + 10, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawProp(
    ctx: CanvasRenderingContext2D,
    p: PropDef,
    timeSec: number,
    nearby: NearbyInteractable | null,
    doorStates: Record<string, DoorRuntimeState>,
    sabotage: SabotageType
  ) {
    const { x, y, w, h } = p.bounds;

    if (p.solid && p.type !== 'hazard_strip') {
      ctx.fillStyle = 'rgba(2, 6, 15, 0.42)';
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 8, w, h, 10);
      ctx.fill();
    }

    switch (p.type) {
      case 'briefing_table': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const rx = w / 2;
        const ry = h / 2;

        // Outer blue segmented bench ring
        ctx.fillStyle = '#1d4ed8';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Bench divider notches around rim
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * (rx * 0.78), cy + Math.sin(ang) * (ry * 0.78));
          ctx.lineTo(cx + Math.cos(ang) * rx, cy + Math.sin(ang) * ry);
          ctx.stroke();
        }

        // Vivid blue oval tabletop
        ctx.fillStyle = '#2b6cb0';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx * 0.8, ry * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Table surface items (plates/cups/papers)
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(cx - 72, cy - 16, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(cx - 66, cy - 19, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx + 58, cy - 26, 20, 14);
        ctx.strokeRect(cx + 58, cy - 26, 20, 14);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(cx + 76, cy + 4, 6, 0, Math.PI * 2);
        ctx.fill();

        // Metallic Emergency Button housing (sprite + pulsing glow)
        const emergImg = this.textures.getImage('propCafeteriaEmergency');
        const pulse = 0.78 + 0.22 * Math.sin(timeSec * (sabotage !== 'none' ? 8 : 3));
        if (emergImg) {
          ctx.drawImage(emergImg, cx - 34, cy - 38, 68, 54);
          ctx.save();
          ctx.fillStyle = `rgba(239, 68, 68, ${pulse * 0.42})`;
          ctx.beginPath();
          ctx.ellipse(cx, cy - 12, 20, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else {
          ctx.fillStyle = '#94a3b8';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(cx - 34, cy - 38, 68, 52, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#334155';
          ctx.fillRect(cx - 26, cy - 30, 52, 36);

          ctx.fillStyle = `rgba(220, 38, 38, ${pulse})`;
          ctx.beginPath();
          ctx.roundRect(cx - 20, cy - 24, 40, 24, 6);
          ctx.fill();
          ctx.strokeStyle = '#fca5a5';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        // Crisp white EMERGENCY text
        ctx.font = '800 18px "Outfit", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 4;
        ctx.strokeText('EMERGENCY', cx, cy + 44);
        ctx.fillStyle = '#ffffff';
        ctx.fillText('EMERGENCY', cx, cy + 44);
        break;
      }

      case 'cafeteria_table': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const r = Math.min(w, h) / 2;

        // Segmented outer blue circular bench ring
        ctx.fillStyle = '#1d4ed8';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * (r * 0.72), cy + Math.sin(ang) * (r * 0.72));
          ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
          ctx.stroke();
        }

        // Main blue circular tabletop
        ctx.fillStyle = '#2b6cb0';
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Subtle inner plate/food tray & laptop details
        const laptopImg = this.textures.getImage('propCafeteriaLaptop');
        if ((p.variant || 1) % 2 === 1) {
          if (laptopImg) {
            ctx.drawImage(laptopImg, cx - 36, cy - 34, 44, 38);
          } else {
            ctx.fillStyle = '#475569';
            ctx.fillRect(cx - 32, cy - 26, 30, 22);
          }
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.arc(cx + 24, cy + 16, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(cx - 24, cy + 26, 7, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.arc(cx + 22, cy - 16, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc(cx - 26, cy + 8, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#334155';
          ctx.fillRect(cx - 12, cy + 18, 28, 18);
        }
        break;
      }

      case 'galley_counter': {
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 6);
        ctx.fill();
        ctx.stroke();

        const formicaPat = this.textures.getPattern(ctx, 'formica', 112, 112);
        if (formicaPat) {
          ctx.save();
          ctx.globalAlpha = 0.82;
          ctx.fillStyle = formicaPat;
          ctx.fillRect(x + 6, y + 5, w - 12, h - 10);
          ctx.restore();
        }

        // Prep tray & sinks with animated water caustics
        ctx.fillStyle = '#475569';
        ctx.fillRect(x + 12, y + 8, 96, h - 16);
        ctx.strokeRect(x + 12, y + 8, 96, h - 16);

        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + w * 0.36, y + 8, 110, h - 16);

        const waterPat = this.textures.getPattern(ctx, 'waterCaustics', 120, 68);
        const sinkRects = [
          { sx: x + w * 0.38, sy: y + 14, sw: 42, sh: h - 28 },
          { sx: x + w * 0.49, sy: y + 14, sw: 42, sh: h - 28 },
        ];
        for (const sr of sinkRects) {
          ctx.fillStyle = '#0c4a6e';
          ctx.fillRect(sr.sx, sr.sy, sr.sw, sr.sh);
          if (waterPat) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(sr.sx, sr.sy, sr.sw, sr.sh);
            ctx.clip();
            ctx.translate((timeSec * 14) % 120, (timeSec * 6) % 68);
            ctx.globalAlpha = 0.72;
            ctx.fillStyle = waterPat;
            ctx.fillRect(sr.sx - 120, sr.sy - 68, sr.sw + 240, sr.sh + 136);
            ctx.restore();
          }
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sr.sx, sr.sy, sr.sw, sr.sh);
        }

        // Coffee pots on right counter
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(x + w - 85, y + h / 2, 10, 0, Math.PI * 2);
        ctx.arc(x + w - 50, y + h / 2, 10, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'trash_bins': {
        // Blue recycling bin + green waste bin
        const binW = (w - 8) / 2;
        ctx.fillStyle = '#2563eb';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, binW, h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1d4ed8';
        ctx.fillRect(x + 6, y + 8, binW - 12, h - 16);

        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.roundRect(x + binW + 8, y, binW, h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#15803d';
        ctx.fillRect(x + binW + 14, y + 8, binW - 12, h - 16);
        break;
      }

      case 'vending_machine': {
        ctx.fillStyle = '#b91c1c';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x + 10, y + 10, w - 20, h - 28);
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? '#38bdf8' : '#fbbf24';
            ctx.fillRect(x + 14 + c * 14, y + 14 + r * 14, 10, 10);
          }
        }
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 12, y + h - 14, w - 24, 8);
        break;
      }

      case 'engine_thruster': {
        const engImg = this.textures.getImage('propEngineThruster');
        const glow = 0.72 + 0.28 * Math.sin(timeSec * 4.5 + y);
        if (engImg) {
          ctx.drawImage(engImg, x - 6, y - 6, w + 12, h + 12);
          ctx.save();
          ctx.fillStyle =
            sabotage === 'reactor'
              ? `rgba(239, 68, 68, ${glow * 0.4})`
              : `rgba(56, 189, 248, ${glow * 0.35})`;
          ctx.beginPath();
          ctx.ellipse(x + w - 24, y + h / 2, 22, h * 0.34, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }
        // Fallback procedural engine thruster
        ctx.fillStyle = '#c2592b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x, y + 8, w, h - 16, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.roundRect(x + 34, y, w - 68, h, 14);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(x + 48, y + 14, w - 96, h - 28, 10);
        ctx.fill();
        ctx.stroke();

        const barColor =
          sabotage === 'reactor' ? `rgba(239, 68, 68, ${glow})` : `rgba(103, 232, 249, ${glow})`;
        const barRim = sabotage === 'reactor' ? '#fca5a5' : '#e0f2fe';
        for (let i = 0; i < 3; i++) {
          const by = y + 24 + i * ((h - 48) / 3) + 2;
          const bh = (h - 68) / 3;
          ctx.fillStyle = barColor;
          ctx.beginPath();
          ctx.roundRect(x + 60, by, w - 120, bh, 6);
          ctx.fill();
          ctx.fillStyle = barRim;
          ctx.globalAlpha = 0.7;
          ctx.fillRect(x + 68, by + 3, w - 136, Math.max(3, bh * 0.35));
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(x + 12, y + 24, 14, h - 48);
        ctx.fillRect(x + w - 26, y + 24, 14, h - 48);
        break;
      }

      case 'engine_manifold': {
        ctx.fillStyle = '#b85024';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 10, y + 12, w - 20, 16);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 16, y + h - 24, w - 32, 10);
        break;
      }

      case 'radiation_decal': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const rad = Math.min(w, h) * 0.45;
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#090d16';
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, rad * 0.78, a - 0.35, a + 0.35);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#eab308';
        ctx.beginPath();
        ctx.arc(cx, cy, rad * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.beginPath();
        ctx.arc(cx, cy, rad * 0.14, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'weapons_turret': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const r = Math.min(w, h) * 0.48;

        // Circular mounting platform
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#475569';
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.76, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Rotating turret assembly & twin laser barrels
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.6 + Math.sin(timeSec * 0.8) * 0.22);

        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-14, -r * 0.92, 8, 36);
        ctx.strokeRect(-14, -r * 0.92, 8, 36);
        ctx.fillRect(6, -r * 0.92, 8, 36);
        ctx.strokeRect(6, -r * 0.92, 8, 36);

        // Gunner seat & housing
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(-22, -20, 44, 44, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, -10, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }

      case 'admin_holo_table': {
        ctx.fillStyle = '#64748b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();

        // Glowing green orbital station schematic screen
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(x + 12, y + 12, w - 24, h - 24);
        const holoImg = this.textures.getImage('floorAdmin');
        if (holoImg) {
          ctx.save();
          ctx.globalAlpha = 0.28;
          ctx.drawImage(holoImg, x + 12, y + 12, w - 24, h - 24);
          ctx.restore();
        }
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 12, y + 12, w - 24, h - 24);

        const pulse = 0.75 + 0.25 * Math.sin(timeSec * 3.0);
        ctx.fillStyle = `rgba(74, 222, 128, ${0.82 * pulse})`;
        // Schematic room outlines
        ctx.fillRect(x + 36, y + 24, 42, 26);
        ctx.fillRect(x + 22, y + 58, 28, 34);
        ctx.fillRect(x + 62, y + 58, 28, 34);
        ctx.fillRect(x + 38, y + 98, 38, 22);
        break;
      }

      case 'swivel_chair': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const r = Math.min(w, h) * 0.44;
        const chairColor = p.accent || '#334155';

        ctx.fillStyle = chairColor;
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Backrest & armrests
        ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.roundRect(cx - r * 0.85, cy + r * 0.2, r * 1.7, r * 0.65, 6);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'shields_console_ring': {
        // Vertical glowing cyan/blue angled deflector consoles
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 14);
        ctx.fill();
        ctx.stroke();

        for (let i = 0; i < 4; i++) {
          const sy = y + 20 + i * ((h - 40) / 4);
          const sh = (h - 68) / 4;
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x + 12, sy, w - 24, sh);
          ctx.fillStyle = ((Math.floor(timeSec * 2.5) + i) % 2 === 0) ? '#38bdf8' : '#60a5fa';
          ctx.fillRect(x + 18, sy + 8, w - 36, sh - 16);
        }
        break;
      }

      case 'o2_tanks': {
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();

        const waterPat = this.textures.getPattern(ctx, 'waterCaustics', 110, 62);
        // Twin vertical steel-blue oxygen canisters
        for (const tx of [x + 18, x + 52]) {
          ctx.fillStyle = '#64748b';
          ctx.beginPath();
          ctx.roundRect(tx, y + 10, 26, h - 20, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(tx + 5, y + 18, 8, h - 36);
          if (waterPat) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(tx + 5, y + 18, 8, h - 36);
            ctx.clip();
            ctx.translate(0, (-timeSec * 12) % 62);
            ctx.globalAlpha = 0.65;
            ctx.fillStyle = waterPat;
            ctx.fillRect(tx + 5, y + 18 - 62, 8, h + 100);
            ctx.restore();
          }
        }

        // Small glowing O2 screen on right
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 84, y + 22, 34, 38);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText('O2', x + 101, y + 45);
        break;
      }

      case 'o2_greenery': {
        const terraImg = this.textures.getImage('propO2Terrarium');
        if (terraImg) {
          ctx.drawImage(terraImg, x - 4, y - 4, w + 8, h + 8);
          break;
        }
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();

        const sway = Math.sin(timeSec * 1.4 + x) * 1.5;
        const leafCoords = [
          [0.32, 0.3],
          [0.68, 0.32],
          [0.36, 0.68],
          [0.65, 0.66],
          [0.5, 0.48],
        ];
        for (let i = 0; i < leafCoords.length; i++) {
          const [lx, ly] = leafCoords[i];
          ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#22c55e';
          ctx.beginPath();
          ctx.arc(x + w * lx + sway, y + h * ly, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }

      case 'cargo_drums': {
        const drumColors = ['#dc2626', '#2563eb', '#64748b', '#059669'];
        const cols = Math.max(1, Math.floor(w / 44));
        const rows = Math.max(1, Math.floor(h / 44));
        let idx = 0;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const dx = x + 22 + c * (w / cols);
            const dy = y + 22 + r * (h / rows);
            ctx.fillStyle = drumColors[idx % drumColors.length];
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(dx, dy, 17, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
            ctx.beginPath();
            ctx.arc(dx - 4, dy - 4, 5, 0, Math.PI * 2);
            ctx.fill();
            idx++;
          }
        }
        break;
      }

      case 'hazard_strip': {
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.fillStyle = '#eab308';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#111827';
        for (let sx = x - 30; sx < x + w + 30; sx += 28) {
          ctx.beginPath();
          ctx.moveTo(sx, y + h);
          ctx.lineTo(sx + 14, y + h);
          ctx.lineTo(sx + 28, y);
          ctx.lineTo(sx + 14, y);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, w, h);
        break;
      }

      case 'potted_plant': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const sway = Math.sin(timeSec * 1.4 + x) * 1.5;
        ctx.fillStyle = '#15803d';
        for (let i = 0; i < 5; i++) {
          const ang = (i / 5) * Math.PI * 2 + 0.3;
          ctx.beginPath();
          ctx.ellipse(
            cx + Math.cos(ang) * 7 + sway,
            cy + Math.sin(ang) * 7,
            8,
            5,
            ang,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(cx + sway * 0.5, cy, 5, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'reactor_core': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Stepped metallic ring
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Glowing cyan plasma containment column
        const glow = 0.8 + 0.2 * Math.sin(timeSec * 4.5);
        const coreColor = sabotage === 'reactor' ? '#ef4444' : '#38bdf8';
        const aura = ctx.createRadialGradient(cx, cy, 8, cx, cy, w * 0.42);
        aura.addColorStop(0, hexToRgba(coreColor, 0.75 * glow));
        aura.addColorStop(1, hexToRgba(coreColor, 0));
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.42, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = sabotage === 'reactor' ? '#fca5a5' : '#bae6fd';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(cx - 22, cy - 38, 44, 72, 16);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'comms_console': {
        if (w >= h) {
          // Reference Communications station: amber desk + glowing cyan radio-wave display ((•))
          ctx.fillStyle = '#92400e';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(x, y + h * 0.55, w, h * 0.45, 6);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#1e293b';
          ctx.beginPath();
          ctx.roundRect(x + 12, y, w - 24, h * 0.68, 8);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#0f294a';
          ctx.fillRect(x + 20, y + 8, w - 40, h * 0.52);

          const cx = x + w / 2;
          const cy = y + 8 + (h * 0.52) / 2;
          const pulse = 0.7 + 0.3 * Math.sin(timeSec * 4);
          ctx.fillStyle = `rgba(186, 230, 253, ${pulse})`;
          ctx.beginPath();
          ctx.arc(cx, cy, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 2.5;
          for (const rad of [13, 22]) {
            ctx.beginPath();
            ctx.arc(cx, cy, rad, -0.7, 0.7);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, rad, Math.PI - 0.7, Math.PI + 0.7);
            ctx.stroke();
          }
        } else {
          // Admin upload terminal
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(x + 10, y + 10, w - 20, h - 20);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + 16, y + 18, w - 32, 18);
          ctx.fillStyle = '#34d399';
          ctx.fillRect(x + 16, y + 46, w - 32, 18);
        }
        break;
      }

      case 'reactor_console':
      case 'helm_console':
      case 'breaker_panel':
      case 'emergency_panel': {
        if (p.type === 'helm_console' && h > w * 1.6) {
          const navConsoleImg = this.textures.getImage('propNavConsole');
          const navHelmImg = this.textures.getImage('propNavHelm');
          if (navHelmImg && navConsoleImg) {
            ctx.drawImage(navConsoleImg, x + 4, y + 2, w - 8, 76);
            ctx.drawImage(navHelmImg, x + 4, y + 72, w - 8, h - 76);
            break;
          }
        }
        ctx.fillStyle = '#3b4656';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();

        const circuitPat = this.textures.getPattern(
          ctx,
          p.type === 'breaker_panel' ? 'hudCircuitGold' : 'hudCircuitSilver',
          96,
          96
        );
        if (circuitPat) {
          ctx.save();
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = circuitPat;
          ctx.fillRect(x + 3, y + 3, w - 6, h - 6);
          ctx.restore();
        }

        const screenColor =
          p.type === 'breaker_panel'
            ? '#facc15'
            : p.type === 'helm_console'
            ? '#22d3ee'
            : p.type === 'emergency_panel'
            ? '#f43f5e'
            : p.accent || '#38bdf8';
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 8, y + 8, w - 16, h - 16);

        const monKey: TextureKey =
          p.type === 'breaker_panel' || p.type === 'reactor_console' ? 'monitorGauges' : 'monitorDiag';
        const monImg = this.textures.getImage(monKey);
        if (monImg && w - 16 >= 20 && h - 16 >= 16) {
          ctx.save();
          ctx.globalAlpha = 0.78;
          ctx.drawImage(monImg, x + 8, y + 8, w - 16, h - 16);
          ctx.restore();
        } else {
          ctx.fillStyle = screenColor;
          if (w >= h) {
            const barW = Math.max(10, (w - 32) / 4);
            for (let i = 0; i < 4; i++) {
              const flicker = ((Math.floor(timeSec * 3.5) + i) % 3 === 0) ? 0.95 : 0.65;
              ctx.globalAlpha = flicker;
              ctx.fillRect(x + 12 + i * (barW + 3), y + 12, barW, h - 24);
            }
          } else {
            for (let i = 0; i < 3; i++) {
              ctx.globalAlpha = 0.78;
              ctx.fillRect(x + 12, y + 14 + i * ((h - 28) / 3), w - 24, (h - 46) / 3);
            }
          }
          ctx.globalAlpha = 1;
        }
        break;
      }

      case 'security_desk': {
        const secDeskImg = this.textures.getImage('propSecurityDesk');
        if (secDeskImg) {
          ctx.drawImage(secDeskImg, x + 10, y - 10, w - 20, h + 16);
          const blink = Math.floor(timeSec * 2) % 2 === 0 ? '#34d399' : '#ef4444';
          ctx.fillStyle = blink;
          ctx.beginPath();
          ctx.arc(x + w / 2 + 26, y + h - 12, 3, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        ctx.fillStyle = '#2d3748';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();

        // Row of 4 glowing surveillance monitors powered by custom CRT textures
        const screenKeys: TextureKey[] = [
          'monitorDiag',
          'monitorGauges',
          'monitorVitals',
          'monitorDiag',
        ];
        const cols = 4;
        const monW = (w - 28) / cols;
        for (let col = 0; col < cols; col++) {
          const mx = x + 10 + col * (monW + 3);
          const my = y + 10;
          ctx.fillStyle = '#062c1b';
          ctx.fillRect(mx, my, monW, h - 20);

          const monImg = this.textures.getImage(screenKeys[col % screenKeys.length]);
          if (monImg) {
            ctx.save();
            ctx.globalAlpha = 0.88;
            ctx.drawImage(monImg, mx, my, monW, h - 20);
            ctx.restore();
          }

          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(mx, my, monW, h - 20);

          const scanY = my + 4 + ((timeSec * 18 + col * 10) % Math.max(8, h - 30));
          ctx.fillStyle = 'rgba(74, 222, 128, 0.55)';
          ctx.fillRect(mx + 3, scanY, monW - 6, 3);
          ctx.fillStyle = ((Math.floor(timeSec * 2) + col) % 2 === 0) ? '#34d399' : '#ef4444';
          ctx.beginPath();
          ctx.arc(mx + monW - 6, my + 6, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'coolant_pipe': {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();
        const waterPat = this.textures.getPattern(ctx, 'waterCaustics', 120, 68);
        if (waterPat) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(x + w * 0.35, y + 10, w * 0.3, h - 20);
          ctx.clip();
          ctx.translate(0, (-timeSec * 16) % 68);
          ctx.globalAlpha = 0.8;
          ctx.fillStyle = waterPat;
          ctx.fillRect(x + w * 0.35, y + 10 - 68, w * 0.3, h + 136);
          ctx.restore();
        } else {
          ctx.fillStyle = '#38bdf8';
          ctx.globalAlpha = 0.45 + 0.15 * Math.sin(timeSec * 3);
          ctx.fillRect(x + w * 0.35, y + 10, w * 0.3, h - 20);
          ctx.globalAlpha = 1;
        }
        break;
      }

      case 'pipe_run': {
        ctx.fillStyle = '#293548';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1.5;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = p.accent || '#38bdf8';
        ctx.globalAlpha = 0.35;
        if (w > h) {
          ctx.fillRect(x + 4, y + h * 0.35, w - 8, h * 0.3);
        } else {
          ctx.fillRect(x + w * 0.35, y + 4, w * 0.3, h - 8);
        }
        ctx.globalAlpha = 1;
        break;
      }

      case 'cable_conduit': {
        // Curved yellow/black insulated power cable matching Electrical floor
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(x + 12, y);
        ctx.bezierCurveTo(x + 20, y + h * 0.65, x + w - 20, y + h * 0.35, x + w - 12, y + h);
        ctx.stroke();

        ctx.strokeStyle = p.accent || '#facc15';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(x + 12, y);
        ctx.bezierCurveTo(x + 20, y + h * 0.65, x + w - 20, y + h * 0.35, x + w - 12, y + h);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      }

      case 'cryo_pod':
      case 'centrifuge':
      case 'lab_bench':
      case 'microscope_station':
      case 'sample_rack':
      case 'telescope_rig':
      case 'lounge_bench':
      case 'hydro_bed':
      case 'airlock_hatch': {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'holo_chart': {
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0284c7';
        ctx.fillRect(x + 14, y + 10, w - 28, h - 20);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillRect(x + 24, y + 18, w - 48, 8);
        break;
      }

      case 'viewport_window':
      case 'window_porthole': {
        ctx.fillStyle = '#050814';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
        break;
      }

      case 'server_rack':
      case 'security_lockers':
      case 'suit_locker':
      case 'med_cabinet': {
        ctx.fillStyle = p.type === 'security_lockers' ? '#a16207' : '#334155';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 6);
        ctx.fill();
        ctx.stroke();
        const cols = Math.max(2, Math.floor(w / 24));
        for (let i = 0; i < cols; i++) {
          const lx = x + 8 + i * ((w - 16) / cols);
          ctx.fillStyle =
            p.type === 'server_rack' && (Math.floor(timeSec * 3) + i) % 2 === 0
              ? '#38bdf8'
              : p.type === 'security_lockers'
              ? '#ca8a04'
              : '#475569';
          ctx.fillRect(lx, y + 8, Math.max(6, (w - 24) / cols), h - 16);
        }
        break;
      }

      case 'radio_console': {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 10, y + 10, w - 20, h - 20);
        for (let i = 0; i < 4; i++) {
          const bh = 8 + Math.abs(Math.sin(timeSec * 5 + i)) * Math.max(10, h - 36);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + 14 + i * 11, y + h - 14 - bh, 7, bh);
        }
        break;
      }

      case 'antenna_array': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.44, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'electrical_coil': {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(x + w / 2, y + h / 2, 12, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'cargo_crate':
      case 'cargo_pallet': {
        const isGreen =
          p.accent === '#16a34a' ||
          p.accent === '#059669' ||
          p.accent === '#22c55e' ||
          (p.variant || 0) % 2 === 1;
        const topKey: TextureKey = isGreen ? 'crateGreenTop' : 'crateRedTop';
        const sideKey: TextureKey = isGreen ? 'crateGreenSide' : 'crateRedSide';
        const crateImg = this.textures.getImage(p.type === 'cargo_crate' ? topKey : sideKey);

        if (crateImg) {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 4);
          ctx.clip();
          ctx.drawImage(crateImg, x, y, w, h);
          ctx.restore();
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 4);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.accent ? p.accent : '#64748b';
          ctx.strokeStyle = '#090d16';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.roundRect(x, y, w, h, 6);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
          ctx.beginPath();
          ctx.moveTo(x + 8, y + 8);
          ctx.lineTo(x + w - 8, y + h - 8);
          ctx.stroke();
        }
        break;
      }

      case 'storage_shelf': {
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 6);
        ctx.fill();
        ctx.stroke();
        const boxPalette = ['#94a3b8', '#64748b', '#d97706', '#0284c7'];
        const crateKeys: TextureKey[] = ['crateRedTop', 'crateGreenTop', 'crateRedSide'];
        for (let i = 0; i < 3; i++) {
          const bx = x + 10 + i * ((w - 20) / 3);
          const by = y + 10;
          const bw = (w - 30) / 3;
          const bh = h - 20;
          const cImg = this.textures.getImage(crateKeys[i % crateKeys.length]);
          if (cImg) {
            ctx.drawImage(cImg, bx, by, bw, bh);
            ctx.strokeStyle = '#090d16';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(bx, by, bw, bh);
          } else {
            ctx.fillStyle = boxPalette[i % boxPalette.length];
            ctx.fillRect(bx, by, bw, bh);
          }
        }
        break;
      }

      case 'industrial_forklift': {
        ctx.fillStyle = '#d97706';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'o2_scrubber': {
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x + 12, y + 12, w - 24, h - 24);
        const diagImg = this.textures.getImage('monitorDiag');
        if (diagImg) {
          ctx.save();
          ctx.globalAlpha = 0.85;
          ctx.drawImage(diagImg, x + 12, y + 12, w - 24, h - 24);
          ctx.restore();
        } else {
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x + 18, y + 20, w - 36, 12);
        }
        break;
      }

      case 'med_scanner': {
        const cx = x + w / 2;
        const scanImg = this.textures.getImage('propMedbayScanner');
        if (scanImg) {
          ctx.drawImage(scanImg, x - 12, y + 6, w + 24, h - 10);
          const scanOffset = (Math.sin(timeSec * 2.4) + 1) * 0.5 * (h - 28);
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.88)';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(x + 8, y + 14 + scanOffset);
          ctx.lineTo(x + w - 8, y + 14 + scanOffset);
          ctx.stroke();
          break;
        }
        const cy = y + h / 2;
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(x + 8, y + 8, w - 16, h - 16, 6);
        ctx.fill();

        const scanOffset = (Math.sin(timeSec * 2.4) + 1) * 0.5 * (h - 22);
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + 10, y + 11 + scanOffset);
        ctx.lineTo(x + w - 10, y + 11 + scanOffset);
        ctx.stroke();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'med_bed': {
        // White hospital frame + pillow + bright sky/cyan blanket
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();

        if (w > h) {
          // Horizontal bed
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.roundRect(x + w - 32, y + 12, 22, h - 24, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0ea5e9';
          ctx.beginPath();
          ctx.roundRect(x + 10, y + 8, w - 48, h - 16, 6);
          ctx.fill();
          ctx.stroke();
        } else {
          // Vertical bed
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.roundRect(x + 12, y + 10, w - 24, 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0ea5e9';
          ctx.beginPath();
          ctx.roundRect(x + 8, y + 36, w - 16, h - 46, 6);
          ctx.fill();
          ctx.stroke();
        }
        break;
      }

      case 'med_monitor': {
        const medConImg = this.textures.getImage('propMedbayConsole');
        if (medConImg) {
          ctx.drawImage(medConImg, x - 2, y - 4, w + 4, h + 8);
          break;
        }
        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#09111a';
        ctx.fillRect(x + 5, y + 6, w - 10, h - 14);
        const vitalsImg = this.textures.getImage('monitorVitals');
        if (vitalsImg) {
          ctx.drawImage(vitalsImg, x + 5, y + 6, w - 10, h - 14);
        } else {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x + w / 2, y + 12);
          ctx.lineTo(x + w / 2, y + h - 14);
          ctx.moveTo(x + 14, y + h / 2 - 1);
          ctx.lineTo(x + w - 14, y + h / 2 - 1);
          ctx.stroke();
        }
        break;
      }

      case 'shield_emitter': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        ctx.fillStyle = '#1e253d';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, w * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }

      case 'capacitor_pylon': {
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(x + 16, y + 12, w - 32, h - 24);
        break;
      }

      case 'floor_vent': {
        ctx.fillStyle = '#26303d';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 5);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 3;
        for (let vy = y + 10; vy < y + h - 6; vy += 9) {
          ctx.beginPath();
          ctx.moveTo(x + 7, vy);
          ctx.lineTo(x + w - 7, vy);
          ctx.stroke();
        }
        break;
      }

      case 'wall_light':
      case 'ceiling_light': {
        const color = sabotage !== 'none' ? '#ef4444' : p.accent || '#38bdf8';
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 4);
        ctx.fill();
        ctx.globalAlpha = 1;
        break;
      }

      case 'security_camera': {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const baseAng =
          p.direction === 'east'
            ? 0
            : p.direction === 'west'
            ? Math.PI
            : p.direction === 'south'
            ? Math.PI / 2
            : -Math.PI / 2;
        const sweep = baseAng + Math.sin(timeSec * 1.1 + x) * 0.45;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(sweep);
        const coneGrad = ctx.createLinearGradient(0, 0, 110, 0);
        coneGrad.addColorStop(0, 'rgba(239, 68, 68, 0.18)');
        coneGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(110, -30);
        ctx.lineTo(110, 30);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#cbd5e1';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-8, -7, 18, 14, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(8, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }

      case 'warning_sign': {
        ctx.fillStyle = 'rgba(234, 179, 8, 0.2)';
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1.5;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        break;
      }

      case 'directional_sign':
      case 'room_plaque': {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, w, h);
        break;
      }

      case 'access_panel': {
        const doorId = p.id.replace('panel_', '');
        const open = doorStates[doorId]?.isOpen ?? true;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = '#090d16';
        ctx.lineWidth = 1.5;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        ctx.fillStyle = open ? '#10b981' : '#ef4444';
        ctx.fillRect(x + 2, y + 2, Math.max(4, w - 4), Math.max(4, h - 4));
        break;
      }
    }

    // Highlight interactive asset ring when player is near it
    if (nearby?.kind === 'prop' && nearby.prop.id === p.id) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - 4, y - 4, w + 8, h + 8, 12);
      ctx.stroke();
    } else if (p.label && nearby?.kind === 'task') {
      const dist = Math.hypot(
        nearby.task.position.x - (x + w / 2),
        nearby.task.position.y - (y + h / 2)
      );
      if (dist < 130) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x - 3, y - 3, w + 6, h + 6, 10);
        ctx.stroke();
      }
    }
  }

  private drawAmbientMotes(ctx: CanvasRenderingContext2D, timeSec: number, viewRect: Rect) {
    for (const m of this.motes) {
      if (
        m.baseX < viewRect.x - 40 ||
        m.baseX > viewRect.x + viewRect.w + 40 ||
        m.baseY < viewRect.y - 40 ||
        m.baseY > viewRect.y + viewRect.h + 40
      ) {
        continue;
      }
      const x = m.baseX + Math.cos(timeSec * m.speed + m.phase) * m.radius;
      const y = m.baseY + Math.sin(timeSec * m.speed * 0.8 + m.phase) * (m.radius * 0.7);
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(x, y, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawDownedBody(ctx: CanvasRenderingContext2D, body: DownedBody, timeSec: number) {
    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 4.2);
    ctx.save();
    ctx.translate(body.x, body.y);

    ctx.strokeStyle = `rgba(245, 158, 11, ${0.8 * pulse})`;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(2, 6, 15, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 10, 22, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-18, -8, 36, 18, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `rgba(250, 204, 21, ${pulse})`;
    ctx.beginPath();
    ctx.arc(10, -2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawOrbiter(ctx: CanvasRenderingContext2D, char: RenderPlayerState) {
    const { x, y, facing, walkCycle, color, label } = char;
    const isGhost = char.alive === false;
    const speedMag = Math.hypot(char.vx, char.vy);
    const moving = speedMag > 5;
    const bounce = isGhost
      ? 4 + Math.sin(walkCycle * 0.4 + x * 0.02) * 3
      : moving
      ? Math.abs(Math.sin(walkCycle)) * 3.5
      : 0;
    const legSwing = moving && !isGhost ? Math.sin(walkCycle) * 6 : 0;

    ctx.save();
    ctx.translate(x, y);
    if (isGhost) {
      ctx.globalAlpha = 0.48;
    }

    if (char.protectedGlow) {
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -2, 27, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(2, 6, 15, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 18, 17, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    const dirX = Math.cos(facing);
    const facingLeft = dirX < -0.15;

    ctx.translate(0, -bounce);

    const packX = facingLeft ? 10 : -18;
    ctx.fillStyle = color.shadow;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(packX, -10, 9, 22, 4);
    ctx.fill();
    ctx.stroke();

    if (!isGhost) {
      ctx.fillStyle = color.shadow;
      ctx.beginPath();
      ctx.roundRect(-11, 10 + legSwing * 0.5, 9, 9, 4);
      ctx.roundRect(2, 10 - legSwing * 0.5, 9, 9, 4);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = color.body;
    ctx.beginPath();
    ctx.roundRect(-14, -20, 28, isGhost ? 29 : 34, 13);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = color.shadow;
    ctx.globalAlpha = isGhost ? 0.2 : 0.35;
    ctx.beginPath();
    ctx.roundRect(-12, 2, 24, 10, 6);
    ctx.fill();
    ctx.globalAlpha = isGhost ? 0.48 : 1;

    const visorX = facingLeft ? -12 : -4;
    ctx.fillStyle = color.visor;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(visorX, -14, 17, 11, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.beginPath();
    ctx.roundRect(visorX + 3, -12, 7, 3, 1.5);
    ctx.fill();

    this.drawAccessory(ctx, char.accessory || 'none', visorX);

    ctx.restore();

    if (label) {
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(6, 9, 17, 0.78)';
      const textW = ctx.measureText(label).width + 14;
      ctx.beginPath();
      ctx.roundRect(x - textW / 2, y - 46, textW, 18, 4);
      ctx.fill();
      ctx.fillStyle = char.isImposterTag ? '#fb7185' : isGhost ? '#94a3b8' : '#f8fafc';
      ctx.fillText(label, x, y - 33);
    }
  }

  private drawAccessory(ctx: CanvasRenderingContext2D, accessory: CosmeticAccessory, visorX: number) {
    if (accessory === 'none') return;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.8;

    if (accessory === 'visor_stripe') {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(visorX + 2, -9, 13, 2.5);
    } else if (accessory === 'antenna') {
      ctx.beginPath();
      ctx.moveTo(0, -20);
      ctx.lineTo(0, -30);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(0, -31, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (accessory === 'halo') {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -27, 11, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (accessory === 'cap') {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-12, -25, 24, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(visorX + 2, -21, 14, 3);
    } else if (accessory === 'goggles') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(-5, -20, 4.5, 0, Math.PI * 2);
      ctx.arc(5, -20, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (accessory === 'crown') {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-9, -20);
      ctx.lineTo(-9, -29);
      ctx.lineTo(-4, -24);
      ctx.lineTo(0, -30);
      ctx.lineTo(4, -24);
      ctx.lineTo(9, -29);
      ctx.lineTo(9, -20);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawWall(
    ctx: CanvasRenderingContext2D,
    w: { x: number; y: number; w: number; h: number; hasFrontFace: boolean; isExterior: boolean }
  ) {
    if (w.hasFrontFace) {
      ctx.fillStyle = '#202733';
      ctx.fillRect(w.x, w.y + w.h, w.w, 16);

      // Select room-authentic bulkhead wall face texture
      let wallKey: TextureKey = 'wallBulkhead';
      let tileW = 36;
      if (w.x >= 1360 && w.x + w.w <= 2480 && w.y <= 200) {
        wallKey = 'wallCafeteria';
        tileW = 24;
      } else if (w.x >= 2240 && w.x + w.w <= 2760 && w.y >= 1220 && w.y <= 1300) {
        wallKey = 'wallAdmin';
        tileW = 48;
      } else if (w.x >= 1000 && w.x + w.w <= 2240 && w.y >= 1260 && w.y <= 1380) {
        wallKey = 'wallStorage';
        tileW = 48;
      } else if (w.x >= 2320 && w.x + w.w <= 2760 && w.y >= 1860 && w.y <= 1940) {
        wallKey = 'wallCommsBand';
        tileW = 48;
      }

      const wallPat = this.textures.getPattern(ctx, wallKey, tileW, 16);
      if (wallPat) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = wallPat;
        ctx.fillRect(w.x, w.y + w.h, w.w, 16);
        ctx.restore();
      }

      // MedBay upper wall medical cross emblem
      if (w.x >= 980 && w.x + w.w <= 1420 && w.y >= 460 && w.y + w.h <= 540 && w.w >= 48) {
        const medImg = this.textures.getImage('wallMedbayCross');
        if (medImg) {
          const emblemW = Math.min(36, w.w - 8);
          const emblemX = w.x + (w.w - emblemW) / 2;
          ctx.drawImage(medImg, emblemX, w.y + w.h, emblemW, 15);
        }
      }

      ctx.fillStyle = 'rgba(11, 15, 25, 0.72)';
      ctx.fillRect(w.x, w.y + w.h + 13, w.w, 3);
    }

    ctx.fillStyle = w.isExterior ? '#242c38' : '#2e3847';
    ctx.fillRect(w.x, w.y, w.w, w.h);

    const capPat = this.textures.getPattern(
      ctx,
      w.isExterior ? 'wallExterior' : 'wallTrimDark',
      w.isExterior ? 80 : 120,
      w.isExterior ? 42 : 90
    );
    if (capPat) {
      ctx.save();
      ctx.globalAlpha = w.isExterior ? 0.34 : 0.28;
      ctx.fillStyle = capPat;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.restore();
    }

    ctx.fillStyle = w.isExterior ? '#364152' : '#435063';
    ctx.fillRect(w.x, w.y, w.w, 4);

    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w.x, w.y, w.w, w.h);
  }

  private drawLighting(
    ctx: CanvasRenderingContext2D,
    map: OrbitMapBlueprint,
    timeSec: number,
    viewRect: Rect,
    sabotage: SabotageType
  ) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const isEmergency = sabotage !== 'none';
    const flicker = isEmergency ? 0.45 + 0.55 * Math.abs(Math.sin(timeSec * 5.5)) : 1;

    for (let i = 0; i < map.lights.length; i++) {
      const l = map.lights[i];
      if (
        l.x + l.radius < viewRect.x ||
        l.x - l.radius > viewRect.x + viewRect.w ||
        l.y + l.radius < viewRect.y ||
        l.y - l.radius > viewRect.y + viewRect.h
      ) {
        continue;
      }
      const pulse = l.pulseSpeed ? 0.85 + 0.15 * Math.sin(timeSec * l.pulseSpeed) : 1;
      const alpha = l.intensity * pulse * flicker;
      const color = isEmergency ? '#ef4444' : l.color;
      const sprite = this.getLightSprite(color);
      if (sprite) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, l.x - l.radius, l.y - l.radius, l.radius * 2, l.radius * 2);
      } else {
        const grad = ctx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.radius);
        grad.addColorStop(0, hexToRgba(color, alpha));
        grad.addColorStop(1, hexToRgba(color, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private drawRoomLabels(ctx: CanvasRenderingContext2D, map: OrbitMapBlueprint) {
    ctx.font = '800 24px "Outfit", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of map.rooms) {
      const cx = r.bounds.x + r.bounds.w / 2;
      let cy = r.bounds.y + 44;
      if (r.id === 'reactor') cy = r.bounds.y + 120;
      if (r.id === 'navigation') cy = r.bounds.y + 84;
      if (r.id === 'shields') cy = r.bounds.y + 72;
      if (r.id === 'comms') cy = r.bounds.y + 42;
      if (r.id === 'cafeteria') cy = r.bounds.y + 104;

      ctx.lineWidth = 6;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#090d16';
      ctx.strokeText(r.name, cx, cy);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(r.name, cx, cy);
    }
    ctx.textBaseline = 'alphabetic';
  }

  private drawSpawnMarkers(ctx: CanvasRenderingContext2D, map: OrbitMapBlueprint, timeSec: number) {
    const pulse = 0.75 + 0.25 * Math.sin(timeSec * 3);
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < map.spawns.length; i++) {
      const sp = map.spawns[i];
      ctx.strokeStyle = `rgba(34, 211, 238, ${0.85 * pulse})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sp.position.x, sp.position.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(`S${i + 1}`, sp.position.x, sp.position.y + 4);
    }
  }

  private drawCollisionWireframes(
    ctx: CanvasRenderingContext2D,
    map: OrbitMapBlueprint,
    doorStates: Record<string, DoorRuntimeState>
  ) {
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.7)';
    for (const w of map.walls) {
      ctx.strokeRect(w.x, w.y, w.w, w.h);
    }
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.8)';
    for (const p of map.props) {
      if (p.solid) {
        ctx.strokeRect(p.bounds.x, p.bounds.y, p.bounds.w, p.bounds.h);
      }
    }
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
    for (const d of map.doors) {
      const st = doorStates[d.id];
      if (st && st.openProgress < 0.65) {
        ctx.strokeRect(d.bounds.x, d.bounds.y, d.bounds.w, d.bounds.h);
      }
    }
  }
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function expandRect(r: Rect, pad: number): Rect {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
