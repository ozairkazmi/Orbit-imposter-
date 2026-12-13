import React, { useState } from 'react';
import { Check, Copy, Download, RotateCcw, X } from 'lucide-react';
import { exportMapAsJson, ORBIT_STATION_MAP } from '../map/orbitStationMap';
import { DebugOverlayFlags } from '../map/renderer';
import { MapVector2, SabotageType } from '../map/types';

interface MapPreviewModalProps {
  debug: DebugOverlayFlags;
  onChangeDebug: (next: DebugOverlayFlags) => void;
  showBots: boolean;
  onToggleBots: () => void;
  forceTouchUI: boolean;
  onToggleTouchUI: () => void;
  sabotage: SabotageType;
  onChangeSabotage: (s: SabotageType) => void;
  onSetAllDoors: (open: boolean) => void;
  onResetTasks: () => void;
  onTeleport: (pos: MapVector2) => void;
  onResume: () => void;
  onExitToTitle: () => void;
}

export const MapPreviewModal: React.FC<MapPreviewModalProps> = ({
  debug,
  onChangeDebug,
  showBots,
  onToggleBots,
  forceTouchUI,
  onToggleTouchUI,
  sabotage,
  onChangeSabotage,
  onSetAllDoors,
  onResetTasks,
  onTeleport,
  onResume,
  onExitToTitle,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(exportMapAsJson());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback handled silently
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([exportMapAsJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orbit-imposterverse-map.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#050811]/80 p-4"
      onClick={onResume}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0d1424] p-6 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              Map Inspector & Export
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {ORBIT_STATION_MAP.rooms.length} Rooms · {ORBIT_STATION_MAP.doors.length} Blast Doors ·{' '}
              {ORBIT_STATION_MAP.tasks.length} Tasks · {ORBIT_STATION_MAP.spawns.length} Spawns
            </p>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label="Close menu"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Preview Toggles */}
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-slate-200">Preview Overlays & Controls</h3>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <ToggleRow
              label="Show Spawn Points"
              checked={debug.showSpawns}
              onClick={() => onChangeDebug({ ...debug, showSpawns: !debug.showSpawns })}
            />
            <ToggleRow
              label="Show Collision Boxes"
              checked={debug.showCollisions}
              onClick={() => onChangeDebug({ ...debug, showCollisions: !debug.showCollisions })}
            />
            <ToggleRow
              label="Show Room Labels"
              checked={debug.showRoomLabels}
              onClick={() => onChangeDebug({ ...debug, showRoomLabels: !debug.showRoomLabels })}
            />
            <ToggleRow
              label="Ambient Crew Bots"
              checked={showBots}
              onClick={onToggleBots}
            />
            <ToggleRow
              label="Preview Mobile Touch Controls"
              checked={forceTouchUI}
              onClick={onToggleTouchUI}
            />
          </div>
        </div>

        {/* Door & Task Testing */}
        <div className="mt-6 border-t border-slate-800 pt-5">
          <h3 className="text-sm font-semibold text-slate-200">Bulkhead Doors & Tasks</h3>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onSetAllDoors(true)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Open All Doors
            </button>
            <button
              type="button"
              onClick={() => onSetAllDoors(false)}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Lock All Doors
            </button>
            <button
              type="button"
              onClick={onResetTasks}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Tasks
            </button>
          </div>
        </div>

        {/* Sabotage & Emergency Lighting Preview */}
        <div className="mt-6 border-t border-slate-800 pt-5">
          <h3 className="text-sm font-semibold text-slate-200">Emergency Lighting & Sabotage Preview</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {(['none', 'reactor', 'electrical', 'comms', 'oxygen'] as SabotageType[]).map((mode) => {
              const active = sabotage === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onChangeSabotage(mode)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                    active
                      ? mode === 'none'
                        ? 'border-emerald-500/70 bg-emerald-500/20 text-emerald-200'
                        : 'border-rose-500/70 bg-rose-500/20 text-rose-200'
                      : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {mode === 'none' ? 'Nominal Power' : `${mode} Alert`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Teleport to Room */}
        <div className="mt-6 border-t border-slate-800 pt-5">
          <h3 className="text-sm font-semibold text-slate-200">Quick Warp to Room</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {ORBIT_STATION_MAP.rooms.map((rm) => (
              <button
                key={rm.id}
                type="button"
                onClick={() => {
                  onTeleport({
                    x: rm.bounds.x + rm.bounds.w / 2,
                    y: rm.bounds.y + rm.bounds.h / 2,
                  });
                  onResume();
                }}
                className="rounded-md border border-slate-700/80 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-sky-400/70 hover:text-white"
              >
                {rm.shortLabel}
              </button>
            ))}
          </div>
        </div>

        {/* Export Architecture */}
        <div className="mt-6 border-t border-slate-800 pt-5">
          <h3 className="text-sm font-semibold text-slate-200">Export for ORBIT Multiplayer</h3>
          <p className="mt-1 text-xs text-slate-400">
            Map layout, collision rectangles, doors, tasks, and spawn coordinates are decoupled in modular TypeScript files and export cleanly to JSON.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400"
            >
              <Download className="h-4 w-4" />
              Download Map JSON
            </button>
            <button
              type="button"
              onClick={handleCopyJson}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-700"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Copied JSON' : 'Copy JSON'}
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5">
          <button
            type="button"
            onClick={onExitToTitle}
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            Return to Title
          </button>
          <button
            type="button"
            onClick={onResume}
            className="rounded-lg bg-slate-100 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-white"
          >
            Resume Exploration
          </button>
        </div>
      </div>
    </div>
  );
};

const ToggleRow: React.FC<{ label: string; checked: boolean; onClick: () => void }> = ({
  label,
  checked,
  onClick,
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex min-h-[44px] items-center justify-between rounded-lg border px-3.5 py-2 text-left text-sm transition-colors ${
      checked
        ? 'border-sky-500/60 bg-sky-500/12 text-sky-100'
        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
    }`}
  >
    <span>{label}</span>
    <span className="font-mono-tabular text-xs font-semibold">
      {checked ? 'ON' : 'OFF'}
    </span>
  </button>
);
