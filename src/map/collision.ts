import {
  DoorDef,
  DoorRuntimeState,
  MapVector2,
  OrbitMapBlueprint,
  PropDef,
  Rect,
  RoomDef,
  TaskDef,
} from './types';

interface SpatialGrid {
  cellSize: number;
  cols: number;
  rows: number;
  cells: Rect[][];
  stamp: Uint32Array;
  colliderIndex: Map<Rect, number>;
  visitId: number;
}

const gridCache = new WeakMap<OrbitMapBlueprint, SpatialGrid>();
const CELL_SIZE = 160;

function getSpatialGrid(map: OrbitMapBlueprint): SpatialGrid {
  const cached = gridCache.get(map);
  if (cached) return cached;

  const cols = Math.ceil(map.width / CELL_SIZE) + 1;
  const rows = Math.ceil(map.height / CELL_SIZE) + 1;
  const cells: Rect[][] = Array.from({ length: cols * rows }, () => []);
  const staticRects: Rect[] = [];

  for (let i = 0; i < map.walls.length; i++) {
    staticRects.push(map.walls[i]);
  }
  for (let i = 0; i < map.props.length; i++) {
    const p = map.props[i];
    if (p.solid) {
      staticRects.push(p.bounds);
    }
  }

  const colliderIndex = new Map<Rect, number>();
  const pad = 28;
  for (let idx = 0; idx < staticRects.length; idx++) {
    const r = staticRects[idx];
    colliderIndex.set(r, idx);
    const minC = Math.max(0, Math.floor((r.x - pad) / CELL_SIZE));
    const maxC = Math.min(cols - 1, Math.floor((r.x + r.w + pad) / CELL_SIZE));
    const minR = Math.max(0, Math.floor((r.y - pad) / CELL_SIZE));
    const maxR = Math.min(rows - 1, Math.floor((r.y + r.h + pad) / CELL_SIZE));
    for (let cy = minR; cy <= maxR; cy++) {
      for (let cx = minC; cx <= maxC; cx++) {
        cells[cy * cols + cx].push(r);
      }
    }
  }

  const grid: SpatialGrid = {
    cellSize: CELL_SIZE,
    cols,
    rows,
    cells,
    stamp: new Uint32Array(staticRects.length),
    colliderIndex,
    visitId: 1,
  };
  gridCache.set(map, grid);
  return grid;
}

const nearbyScratch: Rect[] = [];

function collectNearbyColliders(
  x: number,
  y: number,
  radius: number,
  map: OrbitMapBlueprint,
  doorStates: Record<string, DoorRuntimeState>
): Rect[] {
  const grid = getSpatialGrid(map);
  grid.visitId = (grid.visitId + 1) >>> 0;
  if (grid.visitId === 0) {
    grid.stamp.fill(0);
    grid.visitId = 1;
  }
  const vid = grid.visitId;
  nearbyScratch.length = 0;

  const pad = radius + 6;
  const minC = Math.max(0, Math.floor((x - pad) / grid.cellSize));
  const maxC = Math.min(grid.cols - 1, Math.floor((x + pad) / grid.cellSize));
  const minR = Math.max(0, Math.floor((y - pad) / grid.cellSize));
  const maxR = Math.min(grid.rows - 1, Math.floor((y + pad) / grid.cellSize));

  for (let cy = minR; cy <= maxR; cy++) {
    const rowOff = cy * grid.cols;
    for (let cx = minC; cx <= maxC; cx++) {
      const bucket = grid.cells[rowOff + cx];
      for (let i = 0; i < bucket.length; i++) {
        const rect = bucket[i];
        const idx = grid.colliderIndex.get(rect)!;
        if (grid.stamp[idx] !== vid) {
          grid.stamp[idx] = vid;
          nearbyScratch.push(rect);
        }
      }
    }
  }

  for (let i = 0; i < map.doors.length; i++) {
    const d = map.doors[i];
    const state = doorStates[d.id];
    if (state && state.openProgress < 0.65) {
      const b = d.bounds;
      if (
        x + pad >= b.x &&
        x - pad <= b.x + b.w &&
        y + pad >= b.y &&
        y - pad <= b.y + b.h
      ) {
        nearbyScratch.push(b);
      }
    }
  }

  return nearbyScratch;
}

/**
 * Resolves a moving circle entity against nearby walls, solid props, and closed doors.
 * Resolves flat-edge contacts before corner contacts to eliminate internal wall-seam snagging.
 * Pure TypeScript function — portable directly to a Node.js multiplayer server.
 */
export function resolveCircleMapCollision(
  pos: MapVector2,
  radius: number,
  map: OrbitMapBlueprint,
  doorStates: Record<string, DoorRuntimeState>
): MapVector2 {
  let x = pos.x;
  let y = pos.y;
  const colliders = collectNearbyColliders(x, y, radius, map, doorStates);
  const rSq = radius * radius;

  // 3 solver passes: flat-face pushes first, then corner pushes so abutting wall seams never snag
  for (let pass = 0; pass < 3; pass++) {
    // Phase A: Flat-face (axis-aligned) penetrations
    for (let i = 0; i < colliders.length; i++) {
      const rect = colliders[i];
      const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
      const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx !== 0 && dy !== 0) continue; // defer corners to Phase B
      const distSq = dx * dx + dy * dy;
      if (distSq >= rSq) continue;

      if (distSq === 0) {
        const leftPen = x - rect.x;
        const rightPen = rect.x + rect.w - x;
        const topPen = y - rect.y;
        const bottomPen = rect.y + rect.h - y;
        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
        if (minPen === leftPen) x = rect.x - radius;
        else if (minPen === rightPen) x = rect.x + rect.w + radius;
        else if (minPen === topPen) y = rect.y - radius;
        else y = rect.y + rect.h + radius;
      } else {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        x += (dx / dist) * overlap;
        y += (dy / dist) * overlap;
      }
    }

    // Phase B: Exposed corner contacts
    for (let i = 0; i < colliders.length; i++) {
      const rect = colliders[i];
      const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.w));
      const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.h));
      const dx = x - closestX;
      const dy = y - closestY;
      if (dx === 0 || dy === 0) continue;
      const distSq = dx * dx + dy * dy;
      if (distSq >= rSq) continue;

      const dist = Math.sqrt(distSq);
      const overlap = radius - dist;
      x += (dx / dist) * overlap;
      y += (dy / dist) * overlap;
    }
  }

  x = Math.max(radius, Math.min(map.width - radius, x));
  y = Math.max(radius, Math.min(map.height - radius, y));

  return { x, y };
}

/**
 * Sub-stepped movement solver from `from` -> `to`.
 * Prevents fast movement or frame hitches from catching on doorway edges or thin bulkheads.
 */
export function resolveCircleMovement(
  from: MapVector2,
  to: MapVector2,
  radius: number,
  map: OrbitMapBlueprint,
  doorStates: Record<string, DoorRuntimeState>
): MapVector2 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const maxStep = Math.max(6, radius * 0.48);

  if (dist <= maxStep) {
    return resolveCircleMapCollision(to, radius, map, doorStates);
  }

  const steps = Math.min(5, Math.ceil(dist / maxStep));
  let curX = from.x;
  let curY = from.y;
  const stepX = dx / steps;
  const stepY = dy / steps;

  for (let s = 0; s < steps; s++) {
    const resolved = resolveCircleMapCollision(
      { x: curX + stepX, y: curY + stepY },
      radius,
      map,
      doorStates
    );
    curX = resolved.x;
    curY = resolved.y;
  }

  return { x: curX, y: curY };
}

export function getRoomAtPosition(pos: MapVector2, map: OrbitMapBlueprint): RoomDef | null {
  for (let i = 0; i < map.rooms.length; i++) {
    const b = map.rooms[i].bounds;
    if (pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h) {
      return map.rooms[i];
    }
  }
  return null;
}

export function getZoneLabelAtPosition(pos: MapVector2, map: OrbitMapBlueprint): string {
  const room = getRoomAtPosition(pos, map);
  if (room) return room.name;
  for (let i = 0; i < map.corridors.length; i++) {
    const c = map.corridors[i];
    if (
      pos.x >= c.bounds.x &&
      pos.x <= c.bounds.x + c.bounds.w &&
      pos.y >= c.bounds.y &&
      pos.y <= c.bounds.y + c.bounds.h
    ) {
      return c.label;
    }
  }
  return 'Transit Deck';
}

export type NearbyInteractable =
  | { kind: 'task'; task: TaskDef; distance: number }
  | { kind: 'door'; door: DoorDef; distance: number }
  | { kind: 'prop'; prop: PropDef; distance: number };

export function getNearestInteractable(
  pos: MapVector2,
  map: OrbitMapBlueprint,
  completedTasks: Set<string>,
  allowedTaskIds?: Set<string> | null
): NearbyInteractable | null {
  let best: NearbyInteractable | null = null;

  for (let i = 0; i < map.tasks.length; i++) {
    const t = map.tasks[i];
    if (allowedTaskIds && !allowedTaskIds.has(t.id)) continue;
    if (completedTasks.has(t.id)) continue;
    const dist = Math.hypot(pos.x - t.position.x, pos.y - t.position.y);
    if (dist <= t.radius && (!best || dist < best.distance)) {
      best = { kind: 'task', task: t, distance: dist };
    }
  }

  for (let i = 0; i < map.doors.length; i++) {
    const d = map.doors[i];
    const cx = d.bounds.x + d.bounds.w / 2;
    const cy = d.bounds.y + d.bounds.h / 2;
    const dist = Math.hypot(pos.x - cx, pos.y - cy);
    const maxRange = Math.max(d.bounds.w, d.bounds.h) * 0.55 + 65;
    if (dist <= maxRange && (!best || dist < best.distance)) {
      best = { kind: 'door', door: d, distance: dist };
    }
  }

  // Interactive consoles (Emergency Meeting Table, Security Monitors, Repair Consoles, Lab Analyzer)
  for (let i = 0; i < map.props.length; i++) {
    const p = map.props[i];
    if (!p.interactiveType) continue;
    const cx = p.bounds.x + p.bounds.w / 2;
    const cy = p.bounds.y + p.bounds.h / 2;
    const dist = Math.hypot(pos.x - cx, pos.y - cy);
    const maxRange = Math.max(p.bounds.w, p.bounds.h) * 0.55 + 58;
    // Slight preference to uncompleted tasks if both overlap
    const weightedDist = dist + (best?.kind === 'task' ? 18 : 0);
    if (dist <= maxRange && (!best || weightedDist < best.distance)) {
      best = { kind: 'prop', prop: p, distance: dist };
    }
  }

  return best;
}
