import React from 'react';
import { ORBITER_COLORS } from '../map/orbitStationMap';
import type { ClientRoomSnapshot, SecretRole } from '../shared/gameTypes';

const ROLE_COPY: Record<
  SecretRole,
  { title: string; colorClass: string; borderClass: string; desc: string }
> = {
  CREWMATE: {
    title: 'CREWMATE',
    colorClass: 'text-sky-300',
    borderClass: 'border-sky-400/50',
    desc: 'Complete your assigned orbital tasks, report downed crewmates, and vote out every Imposter.',
  },
  IMPOSTER: {
    title: 'IMPOSTER',
    colorClass: 'text-rose-400',
    borderClass: 'border-rose-500/60',
    desc: 'Blend in with the crew, sabotage station systems, use secret vents, and eliminate targets unseen.',
  },
  DETECTIVE: {
    title: 'DETECTIVE',
    colorClass: 'text-teal-300',
    borderClass: 'border-teal-400/50',
    desc: 'Investigate one nearby player each round to uncover their allegiance, while completing crew tasks.',
  },
  DOCTOR: {
    title: 'DOCTOR',
    colorClass: 'text-emerald-300',
    borderClass: 'border-emerald-400/50',
    desc: 'Protect one crewmate each round against elimination. Cannot shield the same person twice in a row.',
  },
};

export const RoleRevealOverlay: React.FC<{ snapshot: ClientRoomSnapshot }> = ({ snapshot }) => {
  const secrets = snapshot.selfSecrets;
  if (!secrets) return null;

  const info = ROLE_COPY[secrets.role];
  const allies = snapshot.players.filter((p) => secrets.fellowImposters.includes(p.id));
  const isImposter = secrets.role === 'IMPOSTER';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020409]/98 p-6">
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-slate-700/85 bg-[#080d18] p-8 text-center shadow-2xl">
        {/* Ambient Glow / Starburst background */}
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />
        <div className="absolute -left-16 -bottom-16 h-64 w-64 rounded-full bg-rose-500/10 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col items-center">
          {/* Shh Visual Header */}
          <div className="relative mb-4 flex h-36 w-36 items-center justify-center">
            <img
              src="/assets/pack/reveal/shh_bg.png"
              alt="Background"
              className="absolute inset-0 h-full w-full object-contain opacity-80 animate-pulse"
            />
            <img
              src={isImposter ? '/assets/pack/reveal/shh_crew.png' : '/assets/pack/reveal/shh_hand.png'}
              alt="Character"
              className="relative z-10 h-28 w-28 object-contain drop-shadow-lg"
            />
          </div>

          <img
            src="/assets/pack/reveal/shh_text.png"
            alt="Shhhhhh!"
            className="h-8 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]"
          />

          <div className="mt-4 font-mono-tabular text-xs font-semibold tracking-widest text-slate-400">
            SECRET ASSIGNMENT
          </div>

          <h2 className={`font-display mt-2 text-4xl font-extrabold tracking-tight ${info.colorClass}`}>
            {info.title}
          </h2>

          <p className="mt-3 text-sm leading-relaxed text-slate-300">{info.desc}</p>

          {isImposter && allies.length > 0 && (
            <div className="mt-6 w-full border-t border-slate-800/80 pt-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-rose-400">
                Fellow Imposters
              </div>
              <div className="mt-2.5 flex flex-wrap justify-center gap-2">
                {allies.map((a) => {
                  const col = ORBITER_COLORS.find((c) => c.id === a.colorId) || ORBITER_COLORS[0];
                  return (
                    <div
                      key={a.id}
                      className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-200 shadow"
                    >
                      <span className="h-3 w-3 rounded-full border border-black/30" style={{ backgroundColor: col.body }} />
                      <span>{a.name}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
