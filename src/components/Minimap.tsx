import React from 'react';
import { DoorRuntimeState, MapVector2, OrbitMapBlueprint } from '../map/types';

interface MinimapProps {
  map: OrbitMapBlueprint;
  playerPos: MapVector2;
  doorStates: Record<string, DoorRuntimeState>;
  completedTasks: Set<string>;
  assignedTaskIds?: Set<string> | null;
  hideTasksForComms?: boolean;
  navMalfunction?: boolean;
  sabotageRoomId?: string | null;
  showSpawns: boolean;
  variant: 'corner' | 'tactical';
  onTeleport?: (pos: MapVector2) => void;
  onOpenTactical?: () => void;
}

const StaticMapGeometry = React.memo<{
  map: OrbitMapBlueprint;
  isTactical: boolean;
  sabotageRoomId?: string | null;
  showSpawns: boolean;
  onTeleport?: (pos: MapVector2) => void;
}>(({ map, isTactical, sabotageRoomId, showSpawns, onTeleport }) => (
  <>
    {map.corridors.map((c) => (
      <rect
        key={c.id}
        x={c.bounds.x}
        y={c.bounds.y}
        width={c.bounds.w}
        height={c.bounds.h}
        fill="#1e293b"
        stroke="#334155"
        strokeWidth={14}
      />
    ))}

    {map.rooms.map((r) => {
      const isSabotagedRoom = sabotageRoomId === r.id;
      const b = r.bounds;
      const ch = r.chamfers;
      const tl = ch?.tl || 0;
      const tr = ch?.tr || 0;
      const bl = ch?.bl || 0;
      const br = ch?.br || 0;
      const points = [
        `${b.x + tl},${b.y}`,
        `${b.x + b.w - tr},${b.y}`,
        ...(tr > 0 ? [`${b.x + b.w},${b.y + tr}`] : []),
        `${b.x + b.w},${b.y + b.h - br}`,
        ...(br > 0 ? [`${b.x + b.w - br},${b.y + b.h}`] : []),
        `${b.x + bl},${b.y + b.h}`,
        ...(bl > 0 ? [`${b.x},${b.y + b.h - bl}`] : []),
        `${b.x},${b.y + tl}`,
      ].join(' ');
      return (
        <g
          key={r.id}
          className={isTactical && onTeleport ? 'cursor-pointer' : undefined}
          onClick={() => {
            if (isTactical && onTeleport) {
              onTeleport({
                x: r.bounds.x + r.bounds.w / 2,
                y: r.bounds.y + r.bounds.h / 2,
              });
            }
          }}
        >
          {ch ? (
            <polygon
              points={points}
              fill={isSabotagedRoom ? '#450a0a' : '#263349'}
              stroke={isSabotagedRoom ? '#ef4444' : r.accentColor}
              strokeOpacity={isSabotagedRoom ? 1 : 0.75}
              strokeWidth={isSabotagedRoom ? 28 : 18}
              strokeLinejoin="round"
            />
          ) : (
            <rect
              x={r.bounds.x}
              y={r.bounds.y}
              width={r.bounds.w}
              height={r.bounds.h}
              fill={isSabotagedRoom ? '#450a0a' : '#263349'}
              stroke={isSabotagedRoom ? '#ef4444' : r.accentColor}
              strokeOpacity={isSabotagedRoom ? 1 : 0.75}
              strokeWidth={isSabotagedRoom ? 28 : 18}
              rx={16}
            />
          )}
          {isTactical && (
            <text
              x={r.bounds.x + r.bounds.w / 2}
              y={r.bounds.y + 72}
              textAnchor="middle"
              fill="#e2e8f0"
              fontSize={58}
              fontWeight={700}
              fontFamily="Outfit, sans-serif"
            >
              {r.shortLabel}
            </text>
          )}
        </g>
      );
    })}

    {showSpawns &&
      map.spawns.map((sp) => (
        <circle
          key={sp.id}
          cx={sp.position.x}
          cy={sp.position.y}
          r={28}
          fill="none"
          stroke="#38bdf8"
          strokeWidth={14}
        />
      ))}
  </>
));

export const Minimap: React.FC<MinimapProps> = React.memo(({
  map,
  playerPos,
  doorStates,
  completedTasks,
  assignedTaskIds,
  hideTasksForComms,
  navMalfunction,
  sabotageRoomId,
  showSpawns,
  variant,
  onTeleport,
  onOpenTactical,
}) => {
  const isTactical = variant === 'tactical';

  return (
    <div
      onClick={!isTactical ? onOpenTactical : undefined}
      title={!isTactical ? 'Click or press M for Tactical Map' : undefined}
      className={`relative overflow-hidden rounded-lg border border-slate-700/80 bg-[#080d18]/92 ${
        isTactical
          ? 'w-full max-w-4xl p-4 shadow-2xl'
          : 'h-[98px] w-[148px] cursor-pointer transition-transform hover:scale-[1.02] sm:h-[130px] sm:w-[198px]'
      }`}
    >
      {navMalfunction ? (
        <div className="flex h-full w-full flex-col items-center justify-center bg-[#080d18] p-2 text-center">
          <span className="font-mono-tabular text-xs font-semibold text-amber-400">
            NAV SIGNAL LOST
          </span>
          <span className="mt-1 text-[10px] text-slate-400">
            Repair Helm in Navigation
          </span>
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${map.width} ${map.height}`}
          className="h-full w-full"
          preserveAspectRatio="xMidYMid meet"
        >
          <StaticMapGeometry
            map={map}
            isTactical={isTactical}
            sabotageRoomId={sabotageRoomId}
            showSpawns={showSpawns}
            onTeleport={onTeleport}
          />

          {map.doors.map((d) => {
            const open = doorStates[d.id]?.isOpen ?? d.defaultOpen;
            return (
              <rect
                key={d.id}
                x={d.bounds.x}
                y={d.bounds.y}
                width={d.bounds.w}
                height={d.bounds.h}
                fill={open ? '#10b981' : '#ef4444'}
                opacity={0.9}
              />
            );
          })}

          {!hideTasksForComms &&
            map.tasks.map((t) => {
              if (assignedTaskIds && !assignedTaskIds.has(t.id)) return null;
              const done = completedTasks.has(t.id);
              return (
                <circle
                  key={t.id}
                  cx={t.position.x}
                  cy={t.position.y}
                  r={isTactical ? 42 : 38}
                  fill={done ? '#10b981' : '#facc15'}
                  stroke="#090d16"
                  strokeWidth={12}
                />
              );
            })}

          <g transform={`translate(${playerPos.x}, ${playerPos.y})`}>
            <circle r={85} fill="rgba(56, 189, 248, 0.28)" />
            <circle r={46} fill="#38bdf8" stroke="#ffffff" strokeWidth={16} />
          </g>
        </svg>
      )}
    </div>
  );
});
