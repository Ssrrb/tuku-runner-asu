import React, { useEffect, useState } from 'react';
import { OsmSourceMode } from '../game/asuncionRoute';
import { AsuncionWeather, GameMode, WEATHER_PRESETS } from '../game/asuncionTheme';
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
      <span className="font-ui block whitespace-nowrap text-[11px] font-medium leading-[1.2] text-[#CBD5E1]">
        Datos del mapa © OpenStreetMap
      </span>
    </GlassDock>
  );
}

interface MapsTitleCardProps {
  onPlay: () => void;
  demo?: boolean;
  compact?: boolean;
  osmMode?: OsmSourceMode;
  osmSyncing?: boolean;
  osmBuildingCount?: number;
  osmError?: string | null;
  onSwitchOsm?: (mode: OsmSourceMode, forceRefresh?: boolean) => void;
  weather?: AsuncionWeather;
  gameMode?: GameMode;
  onChangeWeather?: (w: AsuncionWeather) => void;
  onChangeGameMode?: (m: GameMode) => void;
}

const DEFAULT_CONTROLS: ControlStripItem[] = [
  { keys: ['A', 'D'], label: 'Carriles', slash: true },
  { keys: ['Espacio'], label: 'Saltar / Colectivo' },
  { keys: ['S'], label: 'Deslizar' },
  { keys: ['E'], label: 'Tereré Turbo' },
];

export function MapsTitleCard({
  onPlay,
  demo = false,
  compact = false,
  osmMode = 'bundled',
  osmSyncing = false,
  osmBuildingCount = 0,
  osmError = null,
  onSwitchOsm,
  weather = 'atardecer',
  gameMode = 'ruta',
  onChangeWeather,
  onChangeGameMode,
}: MapsTitleCardProps) {
  const [, setTick] = useState(0);
  useEffect(() => ArcadeBackend.instance.subscribe(() => setTick((t) => t + 1)), []);

  const backend = ArcadeBackend.instance;
  const needsLogin = backend.required && !demo && backend.user == null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10">
      <div className="absolute inset-x-0 bottom-[30px] flex justify-center px-5">
        <GlassDock
          strong
          className="pointer-events-auto w-fit min-w-[min(540px,calc(100vw-40px))] max-w-[calc(100vw-40px)] rounded-[22px] px-[26px] pt-5 pb-4"
        >
          <div className="flex flex-col">
            <div className="flex items-center justify-between gap-6">
              <div className="flex flex-col items-start">
                <div className="flex items-center gap-2.5">
                  <PlasmaDot />
                  <h1 className="font-ui whitespace-nowrap text-[26px] font-bold leading-none tracking-[0.05em] text-[#F1F5F9]">
                    TUKU RUNNER
                  </h1>
                  <span className="font-ui shrink-0 whitespace-nowrap rounded-full border border-[#38BDF8]/[0.35] bg-[#38BDF8]/[0.14] px-2.5 py-[3px] text-[10.5px] font-bold leading-none tracking-[0.08em] text-[#7DD3FC]">
                    ASUNCIÓN
                  </span>
                </div>
                <p className="font-ui mt-[6px] pl-[18px] text-[13.5px] font-medium leading-[1.25] text-[#CBD5E1]">
                  Panteón de los Héroes → Plaza Uruguaya · Av. España → Oficina Arai · Google
                </p>
              </div>

              {needsLogin ? (
                <button
                  type="button"
                  disabled={backend.busy}
                  onClick={() => void backend.signIn()}
                  className="font-ui inline-flex h-[46px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border-t border-white/[0.32] bg-gradient-to-br from-[#FF6B1A] to-[#FBBC04] px-6 text-[14.5px] font-bold leading-none text-[#07090E] shadow-[0_8px_24px_rgba(255,107,26,0.36)] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-[1.5px] hover:border-white/[0.42] hover:shadow-[0_12px_28px_rgba(255,107,26,0.48)] active:translate-y-0 active:scale-[0.97] disabled:opacity-60"
                >
                  {backend.busy ? 'Conectando…' : 'Continuar con Google'}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={osmSyncing}
                  onClick={onPlay}
                  className="font-ui inline-flex h-[46px] shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border-t border-white/[0.32] bg-gradient-to-br from-[#FF6B1A] to-[#FBBC04] px-7 text-[15.5px] font-bold leading-none tracking-[0.08em] text-[#07090E] shadow-[0_8px_24px_rgba(255,107,26,0.36)] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-[1.5px] hover:border-white/[0.42] hover:shadow-[0_12px_28px_rgba(255,107,26,0.48)] active:translate-y-0 active:scale-[0.97] disabled:opacity-60"
                >
                  <PlayTriangleIcon size={15} color="#07090E" />
                  <span>JUGAR</span>
                </button>
              )}
            </div>

            {(onChangeGameMode || onChangeWeather) && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#94A3B8]/[0.12] pt-2.5">
                {onChangeGameMode && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-ui mr-1 whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] text-[#94A3B8]">
                      MODO
                    </span>
                    <button
                      type="button"
                      onClick={() => onChangeGameMode('ruta')}
                      className={`font-ui inline-flex h-7 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold transition-colors ${
                        gameMode === 'ruta'
                          ? 'bg-[#FF6B1A]/[0.24] text-[#FFB480] border border-[#FF6B1A]/[0.45]'
                          : 'bg-white/[0.05] text-[#CBD5E1] border border-[#94A3B8]/[0.16] hover:bg-white/[0.1]'
                      }`}
                    >
                      Ruta Histórica
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeGameMode('infinito')}
                      className={`font-ui inline-flex h-7 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold transition-colors ${
                        gameMode === 'infinito'
                          ? 'bg-[#10B981]/[0.22] text-[#6EE7B7] border border-[#10B981]/[0.45]'
                          : 'bg-white/[0.05] text-[#CBD5E1] border border-[#94A3B8]/[0.16] hover:bg-white/[0.1]'
                      }`}
                    >
                      Circuito Libre ∞
                    </button>
                  </div>
                )}

                {onChangeWeather && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-ui mr-1 whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] text-[#94A3B8]">
                      CLIMA
                    </span>
                    {(['atardecer', 'noche', 'tormenta'] as AsuncionWeather[]).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => onChangeWeather(w)}
                        className={`font-ui inline-flex h-7 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-semibold transition-colors ${
                          weather === w
                            ? 'bg-[#38BDF8]/[0.22] text-[#7DD3FC] border border-[#38BDF8]/[0.45]'
                            : 'bg-white/[0.05] text-[#CBD5E1] border border-[#94A3B8]/[0.16] hover:bg-white/[0.1]'
                        }`}
                      >
                        {WEATHER_PRESETS[w].label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {onSwitchOsm && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#94A3B8]/[0.12] pt-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="font-ui mr-1 whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] text-[#94A3B8]">
                    MAPA OSM
                  </span>
                  <button
                    type="button"
                    disabled={osmSyncing}
                    onClick={() => onSwitchOsm('bundled', false)}
                    className={`font-ui inline-flex h-7 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold transition-colors disabled:opacity-55 ${
                      osmMode === 'bundled'
                        ? 'bg-[#FF6B1A]/[0.24] text-[#FFB480] border border-[#FF6B1A]/[0.45]'
                        : 'bg-white/[0.05] text-[#CBD5E1] border border-[#94A3B8]/[0.16] hover:bg-white/[0.1]'
                    }`}
                  >
                    OSM Base
                  </button>
                  <button
                    type="button"
                    disabled={osmSyncing}
                    onClick={() => onSwitchOsm('overpass', false)}
                    className={`font-ui inline-flex h-7 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3 text-[11.5px] font-semibold transition-colors disabled:opacity-55 ${
                      osmMode === 'overpass'
                        ? 'bg-[#38BDF8]/[0.22] text-[#7DD3FC] border border-[#38BDF8]/[0.45]'
                        : 'bg-white/[0.05] text-[#CBD5E1] border border-[#94A3B8]/[0.16] hover:bg-white/[0.1]'
                    }`}
                  >
                    Overpass en vivo
                  </button>
                  {osmMode === 'overpass' && (
                    <button
                      type="button"
                      disabled={osmSyncing}
                      onClick={() => onSwitchOsm('overpass', true)}
                      className="font-ui inline-flex h-7 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border border-[#94A3B8]/[0.2] bg-white/[0.05] px-2.5 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:bg-white/[0.11] disabled:opacity-50"
                    >
                      Actualizar
                    </button>
                  )}
                </div>

                <span className="font-mono-tab whitespace-nowrap text-[11.5px] font-medium text-[#94A3B8]">
                  {osmSyncing
                    ? 'Sincronizando Overpass…'
                    : osmBuildingCount > 0
                      ? `${osmBuildingCount} edificios`
                      : 'Listo'}
                </span>
              </div>
            )}

            {osmError && (
              <p className="font-ui mt-1.5 text-[11.5px] font-medium text-[#FCA5A5]">
                {osmError} (usando OSM Base)
              </p>
            )}

            {!demo && backend.required && (
              <div className="mt-3 max-w-[440px] text-left text-[12.5px] leading-[1.35] text-[#94A3B8]">
                {backend.user == null ? (
                  <p>
                    Tu usuario (tu correo sin @dominio) aparecerá en el ranking.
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

            <div className="mt-3 border-t border-[#94A3B8]/[0.12] pt-2.5">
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
