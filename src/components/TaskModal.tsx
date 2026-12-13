import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { TaskDef } from '../map/types';
import { orbitAudio } from '../map/audio';

interface TaskModalProps {
  task: TaskDef;
  onComplete: (taskId: string) => void;
  onClose: () => void;
}

export const TaskModal: React.FC<TaskModalProps> = ({ task, onComplete, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const finishTask = () => {
    orbitAudio.playTaskComplete();
    onComplete(task.id);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#050811]/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-700/80 bg-[#0e1525] p-6 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold tracking-tight text-white">
              {task.title}
            </h2>
            <p className="mt-1 text-sm text-slate-400">{task.shortInstruction}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close task"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-700/80 bg-slate-800/70 text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5">
          {task.kind === 'bio_scan' && (
            <div className="mb-4 overflow-hidden rounded-lg border border-emerald-500/40 bg-emerald-950/30 p-2 text-center">
              <img src="/assets/pack/tasks/medscan_header.png" alt="Bio-Scan" className="mx-auto h-16 object-contain" />
            </div>
          )}
          {task.kind === 'emergency_beacon' && (
            <div className="mb-4 overflow-hidden rounded-lg border border-amber-500/40 bg-amber-950/30 p-2 text-center">
              <img src="/assets/pack/tasks/emergency_pad.png" alt="Emergency Beacon" className="mx-auto h-16 object-contain" />
            </div>
          )}
          {task.kind === 'breaker_grid' && (
            <div className="mb-4 overflow-hidden rounded-lg border border-sky-500/40 bg-sky-950/30 p-2 text-center">
              <img src="/assets/pack/tasks/wires_bg.png" alt="Breakers" className="mx-auto h-16 object-contain opacity-85" />
            </div>
          )}

          {(task.kind === 'breaker_grid' || task.kind === 'cargo_manifest') && (
            <ToggleSwitchTask
              labels={
                task.kind === 'breaker_grid'
                  ? ['Relay Alpha', 'Relay Beta', 'Relay Gamma', 'Relay Delta']
                  : ['Crate Seal A', 'Crate Seal B', 'Manifest Log', 'Dock Lock']
              }
              onFinish={finishTask}
            />
          )}

          {(task.kind === 'cryo_sequence' || task.kind === 'orbital_plot' || task.kind === 'security_sweep') && (
            <SequenceNodesTask
              count={task.kind === 'cryo_sequence' ? 5 : 4}
              accentLabel={
                task.kind === 'orbital_plot'
                  ? 'Waypoint'
                  : task.kind === 'security_sweep'
                  ? 'Sector Cam'
                  : 'Cryo Pod'
              }
              onFinish={finishTask}
            />
          )}

          {(task.kind === 'plasma_stabilize' ||
            task.kind === 'dish_calibrate' ||
            task.kind === 'telescope_align' ||
            task.kind === 'thruster_tune') && (
            <SliderAlignTask onFinish={finishTask} />
          )}

          {(task.kind === 'bio_scan' ||
            task.kind === 'shield_capacitor' ||
            task.kind === 'oxygen_purge' ||
            task.kind === 'galley_brew' ||
            task.kind === 'emergency_beacon') && (
            <HoldChargeTask
              actionText={
                task.kind === 'bio_scan'
                  ? 'Hold to Run Bio-Scan'
                  : task.kind === 'emergency_beacon'
                  ? 'Hold to Sync Beacon'
                  : 'Hold to Complete Cycle'
              }
              onFinish={finishTask}
            />
          )}
        </div>
      </div>
    </div>
  );
};

const ToggleSwitchTask: React.FC<{ labels: string[]; onFinish: () => void }> = ({ labels, onFinish }) => {
  const [states, setStates] = useState<boolean[]>(() => labels.map(() => false));

  const toggle = (idx: number) => {
    const next = [...states];
    next[idx] = !next[idx];
    setStates(next);
    orbitAudio.playTaskClick(idx);
    if (next.every(Boolean)) {
      setTimeout(onFinish, 180);
    }
  };

  return (
    <div className="grid grid-cols-2 gap-3">
      {labels.map((label, idx) => {
        const active = states[idx];
        return (
          <button
            key={label}
            type="button"
            onClick={() => toggle(idx)}
            className={`flex min-h-[52px] items-center justify-between rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors ${
              active
                ? 'border-emerald-500/70 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:border-slate-500 hover:text-white'
            }`}
          >
            <span>{label}</span>
            <span className="font-mono-tabular text-xs">
              {active ? 'ON' : 'OFF'}
            </span>
          </button>
        );
      })}
    </div>
  );
};

const SequenceNodesTask: React.FC<{ count: number; accentLabel: string; onFinish: () => void }> = ({
  count,
  accentLabel,
  onFinish,
}) => {
  const [order] = useState<number[]>(() => {
    const arr = Array.from({ length: count }, (_, i) => i + 1);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  });
  const [nextExpected, setNextExpected] = useState(1);

  const handleTap = (num: number) => {
    if (num === nextExpected) {
      orbitAudio.playTaskClick(num);
      if (num === count) {
        setNextExpected(count + 1);
        setTimeout(onFinish, 180);
      } else {
        setNextExpected(num + 1);
      }
    } else {
      orbitAudio.playTaskClick(-3);
      setNextExpected(1);
    }
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
        <span>Tap {accentLabel}s in order 1 to {count}</span>
        <span className="font-mono-tabular text-sky-300">
          Next: {Math.min(nextExpected, count)}/{count}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {order.map((num) => {
          const done = num < nextExpected;
          return (
            <button
              key={num}
              type="button"
              onClick={() => handleTap(num)}
              className={`flex min-h-[56px] items-center justify-center rounded-lg border font-mono-tabular text-base font-semibold transition-colors ${
                done
                  ? 'border-emerald-500/70 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-800/80 text-white hover:border-sky-400 hover:bg-slate-700'
              }`}
            >
              {done ? <Check className="h-5 w-5" /> : num}
            </button>
          );
        })}
      </div>
    </div>
  );
};

const SliderAlignTask: React.FC<{ onFinish: () => void }> = ({ onFinish }) => {
  const [targetA] = useState(() => 25 + Math.floor(Math.random() * 55));
  const [targetB] = useState(() => 25 + Math.floor(Math.random() * 55));
  const [valA, setValA] = useState(10);
  const [valB, setValB] = useState(90);

  const alignedA = Math.abs(valA - targetA) <= 5;
  const alignedB = Math.abs(valB - targetB) <= 5;

  const confirm = () => {
    if (alignedA && alignedB) {
      onFinish();
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 flex justify-between text-xs text-slate-300">
          <span>Primary Harmonic</span>
          <span className="font-mono-tabular text-sky-300">
            {valA}% / Target {targetA}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={valA}
          onChange={(e) => setValA(Number(e.target.value))}
          className="h-3 w-full cursor-pointer accent-sky-400"
        />
      </div>

      <div>
        <div className="mb-1.5 flex justify-between text-xs text-slate-300">
          <span>Secondary Harmonic</span>
          <span className="font-mono-tabular text-sky-300">
            {valB}% / Target {targetB}%
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={100}
          value={valB}
          onChange={(e) => setValB(Number(e.target.value))}
          className="h-3 w-full cursor-pointer accent-sky-400"
        />
      </div>

      <button
        type="button"
        disabled={!(alignedA && alignedB)}
        onClick={confirm}
        className={`w-full rounded-lg py-3 text-sm font-semibold transition-colors ${
          alignedA && alignedB
            ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            : 'cursor-not-allowed bg-slate-800 text-slate-500'
        }`}
      >
        {alignedA && alignedB ? 'Lock Alignment' : 'Align Both Channels Within 5%'}
      </button>
    </div>
  );
};

const HoldChargeTask: React.FC<{ actionText: string; onFinish: () => void }> = ({ actionText, onFinish }) => {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!holding) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setProgress((prev) => {
        const next = Math.min(100, prev + dt * 78);
        if (next >= 100) {
          setHolding(false);
          setTimeout(onFinish, 120);
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [holding, onFinish]);

  return (
    <div className="space-y-4">
      <div className="h-4 w-full overflow-hidden rounded-lg border border-slate-700 bg-slate-900">
        <div
          className="h-full bg-sky-400 transition-[width] duration-75"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span>Cycle Charge</span>
        <span className="font-mono-tabular text-slate-200">{Math.round(progress)}%</span>
      </div>
      <button
        type="button"
        onPointerDown={() => {
          orbitAudio.playTaskClick(1);
          setHolding(true);
        }}
        onPointerUp={() => setHolding(false)}
        onPointerLeave={() => setHolding(false)}
        onPointerCancel={() => setHolding(false)}
        className="w-full min-h-[52px] rounded-lg bg-sky-500 px-4 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-sky-400 active:bg-sky-300"
      >
        {actionText}
      </button>
    </div>
  );
};
