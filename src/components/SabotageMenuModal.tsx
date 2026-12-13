import React from 'react';
import { Compass, Flame, Radio, Wind, X, Zap } from 'lucide-react';
import type { SabotageKind } from '../shared/gameTypes';

interface SabotageMenuModalProps {
  cooldownRemaining: number;
  activeSabotage: SabotageKind;
  onTrigger: (kind: Exclude<SabotageKind, 'none'>) => void;
  onClose: () => void;
}

const SABOTAGE_OPTIONS: {
  kind: Exclude<SabotageKind, 'none'>;
  title: string;
  desc: string;
  critical: boolean;
  iconSrc: string;
}[] = [
  {
    kind: 'reactor',
    title: 'Reactor Meltdown',
    desc: '45s critical timer. Crew must stabilize Reactor Core.',
    critical: true,
    iconSrc: '/assets/pack/ui/sab_reactor.png',
  },
  {
    kind: 'oxygen',
    title: 'O2 Depletion',
    desc: '45s critical timer. Crew must purge O2 Scrubbers in O2.',
    critical: true,
    iconSrc: '/assets/pack/ui/sab_o2.png',
  },
  {
    kind: 'electrical',
    title: 'Electrical Blackout',
    desc: 'Reduces Crewmate vision until Electrical Breakers are reset.',
    critical: false,
    iconSrc: '/assets/pack/ui/sab_electrical.png',
  },
  {
    kind: 'comms',
    title: 'Comms Disruption',
    desc: 'Hides crew task markers until Comms Relay is repaired.',
    critical: false,
    iconSrc: '/assets/pack/ui/sab_comms.png',
  },
  {
    kind: 'navigation',
    title: 'Navigation Malfunction',
    desc: 'Disables crew minimap signal until Helm is calibrated.',
    critical: false,
    iconSrc: '/assets/pack/ui/sab_map.png',
  },
];

export const SabotageMenuModal: React.FC<SabotageMenuModalProps> = ({
  cooldownRemaining,
  activeSabotage,
  onTrigger,
  onClose,
}) => {
  const blocked = cooldownRemaining > 0 || activeSabotage !== 'none';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#050811]/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-rose-500/40 bg-[#0d1424] p-5 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-3">
            <img src="/assets/pack/ui/btn_sabotage.png" alt="Sabotage" className="h-8 w-8 object-contain" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">Station Sabotage</h2>
              <p className="text-xs text-slate-400">
                {activeSabotage !== 'none'
                  ? `Active disruption: ${activeSabotage.toUpperCase()}`
                  : cooldownRemaining > 0
                  ? `Cooldown: ${cooldownRemaining}s`
                  : 'Select a subsystem to disrupt'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2.5">
          {SABOTAGE_OPTIONS.map((opt) => (
            <button
              key={opt.kind}
              type="button"
              disabled={blocked}
              onClick={() => {
                onTrigger(opt.kind);
                onClose();
              }}
              className="flex w-full items-center gap-3 rounded-lg border border-slate-800 bg-slate-900/80 p-3 text-left transition-colors hover:border-rose-500/60 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <img src={opt.iconSrc} alt={opt.title} className="h-8 w-8 shrink-0 object-contain" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">{opt.title}</span>
                  {opt.critical && (
                    <span className="font-mono-tabular text-[10px] font-bold text-rose-400">
                      CRITICAL
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{opt.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
