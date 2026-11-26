import React, { useEffect, useState } from 'react';
import { ArcadeBackend } from '../services/arcadeBackend';
import { PlayTriangleIcon } from './HudIcons';
import { GlassDock, Kbd, PlasmaDot } from './UiTokens';

export interface ControlStripItem {
  keys: string[];
  label: string;
  slash?: boolean;
}

export function ControlsStrip({
  items,
  textClass = 'text-[#94A3B8]',
}: {
  items: ControlStripItem[];
  textClass?: string;
}) {
  return (
    <div className={`font-ui flex flex-wrap items-center justify-center text-[12.5px] font-medium ${textClass}`}>
      {items.map((item, i) => (
        <React.Fragment key={`${item.label}-${i}`}>
          {i > 0 && <span className="mx-2.5 text-[#94A3B8] opacity-65">·</span>}
          <span className="inline-flex items-center gap-[5px]">
            {item.keys.map((k, ki) => (
              <React.Fragment key={`${k}-${ki}`}>
                {ki > 0 && item.slash && (
                  <span className="text-[11px] font-medium text-[#94A3B8] opacity-72">/</span>
                )}
                <Kbd label={k} />
              </React.Fragment>
            ))}
            <span>{item.label}</span>
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

export function OsmAttributionBadge() {
  return (
    <GlassDock className="pointer-events-none rounded-full bg-[#0B0F19]/[0.82] px-3 py-[5px]">
      <span className="font-ui block text-[11px] font-medium leading-[1.2] text-[#CBD5E1]">
        Map data © OpenStreetMap contributors
      </span>
    </GlassDock>
  );
}

interface MapsTitleCardProps {
  onPlay: () => void;
  demo?: boolean;
  compact?: boolean;
}

const DEFAULT_CONTROLS: ControlStripItem[] = [
  { keys: ['A', 'D'], label: 'Lanes', slash: true },
  { keys: ['Space'], label: 'Jump / Roof Vault' },
  { keys: ['S'], label: 'Slide' },
];

export function MapsTitleCard({ onPlay, demo = false, compact = false }: MapsTitleCardProps) {
  const [, setTick] = useState(0);
  useEffect(() => ArcadeBackend.instance.subscribe(() => setTick((t) => t + 1)), []);

  const backend = ArcadeBackend.instance;
  const needsLogin = backend.required && !demo && backend.user == null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      <div className="absolute inset-x-0 bottom-[34px] flex justify-center px-5">
        <GlassDock
          strong
          className="pointer-events-auto w-fit min-w-[min(488px,calc(100vw-40px))] max-w-[calc(100vw-40px)] rounded-[22px] px-[26px] pt-5 pb-4"
        >
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-7">
              <div className="flex flex-col items-start">
                <div className="flex items-center gap-2.5">
                  <PlasmaDot />
                  <h1 className="font-ui text-[28px] font-bold leading-none tracking-[0.05em] text-[#F1F5F9]">
                    TUKU RUNNER
                  </h1>
                </div>
                <p className="font-ui mt-[5px] pl-[18px] text-[14px] font-medium leading-[1.2] text-[#CBD5E1]">
                  Shibuya Crossing → Google Tokyo
                </p>
              </div>

              {needsLogin ? (
                <button
                  type="button"
                  disabled={backend.busy}
                  onClick={() => void backend.signIn()}
                  className="font-ui inline-flex h-[46px] cursor-pointer items-center justify-center rounded-full border-t border-white/[0.32] bg-gradient-to-br from-[#FF6B1A] to-[#FBBC04] px-7 text-[15px] font-bold leading-none text-[#07090E] shadow-[0_8px_24px_rgba(255,107,26,0.36)] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-[1.5px] hover:border-white/[0.42] hover:shadow-[0_12px_28px_rgba(255,107,26,0.48)] active:translate-y-0 active:scale-[0.97] disabled:opacity-60"
                >
                  {backend.busy ? 'Conectando…' : 'Continuar con Google'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onPlay}
                  className="font-ui inline-flex h-[46px] cursor-pointer items-center justify-center gap-2 rounded-full border-t border-white/[0.32] bg-gradient-to-br from-[#FF6B1A] to-[#FBBC04] px-7 text-[16px] font-bold leading-none tracking-[0.08em] text-[#07090E] shadow-[0_8px_24px_rgba(255,107,26,0.36)] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-[1.5px] hover:border-white/[0.42] hover:shadow-[0_12px_28px_rgba(255,107,26,0.48)] active:translate-y-0 active:scale-[0.97]"
                >
                  <PlayTriangleIcon size={15} color="#07090E" />
                  <span>PLAY</span>
                </button>
              )}
            </div>

            {!demo && backend.required && (
              <div className="mt-3 max-w-[420px] text-left text-[12.5px] leading-[1.35] text-[#94A3B8]">
                {backend.user == null ? (
                  <p>
                    Tu usuario (tu correo sin @dominio) aparecerá en el ranking y Arai podrá contactarte.
                  </p>
                ) : (
                  <div className="flex items-center gap-2">
                    <span>Jugando como {backend.name}</span>
                    <span>·</span>
                    <button
                      type="button"
                      onClick={() => void backend.signOut()}
                      className="cursor-pointer text-[#FFB480] transition-colors hover:text-[#F1F5F9]"
                    >
                      Salir
                    </button>
                  </div>
                )}
                {backend.error && <p className="mt-1 text-[#FCA5A5]">{backend.error}</p>}
              </div>
            )}

            <div className="mt-3.5 border-t border-[#94A3B8]/[0.12] pt-3">
              <ControlsStrip items={DEFAULT_CONTROLS} />
            </div>
          </div>
        </GlassDock>
      </div>

      <div className={`absolute left-5 ${compact ? 'top-4' : 'bottom-5'}`}>
        <OsmAttributionBadge />
      </div>
    </div>
  );
}
