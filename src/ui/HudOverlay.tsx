import React from 'react';
import { WEATHER_PRESETS } from '../game/asuncionTheme';
import {
  ActionCallout,
  AppPhase,
  CalloutAccent,
  GameState,
  ParkourMove,
  PhotoPreset,
} from '../game/gameState';
import { ShibuyaLevel } from '../game/levelData';
import { ArcadeBackend } from '../services/arcadeBackend';
import { CameraIcon, SpeakerIcon } from './HudIcons';
import { LeaderboardPanel } from './LeaderboardPanel';
import { ControlsStrip, OsmAttributionBadge } from './MapsTitleCard';
import { MinimapPill } from './Minimap';
import { StreetEntryPill } from './StreetPill';
import { GlassDock, Kbd, PlasmaDot } from './UiTokens';

interface HudOverlayProps {
  state: GameState;
  level: ShibuyaLevel;
  viewportWidth: number;
  viewportHeight: number;
  onToggleAutoPilot: () => void;
  onToggleMute: () => void;
  onTogglePhoto: () => void;
  onPlayAgain: () => void;
  onPhotoPreset: (preset: PhotoPreset) => void;
  onCycleWeather?: () => void;
  onActivateTerere?: () => void;
}

export function HudOverlay({
  state,
  level,
  viewportWidth,
  viewportHeight,
  onToggleAutoPilot,
  onToggleMute,
  onTogglePhoto,
  onPlayAgain,
  onPhotoPreset,
  onCycleWeather,
  onActivateTerere,
}: HudOverlayProps) {
  if (!state.isGameplay) return null;

  const compact = viewportWidth <= 1360;
  const narrow = viewportWidth <= 1180;
  const photo = state.photoMode;
  const finale = state.runEnded;
  const callout = state.callout;

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* Top-left Telemetry & Top-right Actions */}
      <div
        className={`transition-all duration-220 ${
          photo ? 'pointer-events-none -translate-y-2 opacity-0' : 'opacity-100'
        }`}
      >
        <div className="pointer-events-auto fixed top-5 left-5 flex flex-col items-start gap-2">
          <TelemetryPill state={state} compact={compact} />
          <AsuncionStatusStrip state={state} onActivateTerere={onActivateTerere} />
        </div>
        <div className="pointer-events-auto fixed top-5 right-5">
          <ActionsPill
            state={state}
            compact={compact}
            onToggleAutoPilot={onToggleAutoPilot}
            onToggleMute={onToggleMute}
            onTogglePhoto={onTogglePhoto}
            onCycleWeather={onCycleWeather}
          />
        </div>
      </div>

      {/* Bottom-right Minimap */}
      <div
        className={`transition-all duration-220 ${
          photo ? 'pointer-events-none translate-y-2.5 opacity-0' : 'opacity-100'
        }`}
      >
        <div className="pointer-events-auto fixed right-5 bottom-5">
          <MinimapPill state={state} level={level} compact={narrow} />
        </div>
      </div>

      {/* Street entry pill */}
      {!photo && !finale && state.streetPill && (
        <div
          className={`pointer-events-none fixed right-5 ${
            narrow ? 'bottom-[190px]' : 'bottom-[208px]'
          }`}
        >
          <StreetEntryPill pill={state.streetPill} compact={narrow} />
        </div>
      )}

      {/* Onboarding hint */}
      {!photo && state.onboardingVisible && !finale && (
        <div className="pointer-events-none fixed inset-x-0 bottom-7 flex justify-center">
          <div className="animate-card-reveal">
            <GlassDock className="rounded-full px-[18px] py-[9px]">
              <ControlsStrip
                textClass="text-[#CBD5E1]"
                items={[
                  { keys: ['A', 'D'], label: 'Carriles', slash: true },
                  { keys: ['Espacio'], label: 'Saltar / Colectivo' },
                  { keys: ['S'], label: 'Deslizar' },
                  { keys: ['E'], label: 'Tereré Turbo' },
                ]}
              />
            </GlassDock>
          </div>
        </div>
      )}

      {/* Action callout */}
      {!photo && callout && !finale && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[34px] flex justify-center">
          <CalloutPill key={callout.id} callout={callout} />
        </div>
      )}

      {/* Leaderboard (non-demo authenticated runs) */}
      {!photo && finale && !state.demo && ArcadeBackend.instance.user != null && viewportHeight >= 600 && (
        <div className="pointer-events-auto fixed top-[84px] left-5 animate-card-reveal">
          <LeaderboardPanel score={state.score} />
        </div>
      )}

      {/* Finale / Game Over banner */}
      {!photo && finale && (
        <div
          className={`pointer-events-none fixed bottom-[22px] flex ${
            narrow ? 'left-5 justify-start' : 'inset-x-0 justify-center'
          }`}
        >
          <div className="pointer-events-auto animate-card-reveal">
            <FinaleBanner
              state={state}
              narrow={narrow}
              onPlayAgain={onPlayAgain}
              onPhoto={onTogglePhoto}
            />
          </div>
        </div>
      )}

      {/* Photo mode bar & OSM badge */}
      {photo && (
        <>
          <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center">
            <div className="pointer-events-auto animate-card-reveal">
              <PhotoModeBar
                preset={state.photoPreset}
                compact={compact}
                onPreset={onPhotoPreset}
                onResume={onTogglePhoto}
              />
            </div>
          </div>
          <div className={`fixed left-5 ${narrow ? 'top-4' : 'bottom-5'}`}>
            <OsmAttributionBadge />
          </div>
        </>
      )}
    </div>
  );
}

function VDivider() {
  return <div className="h-6 w-px shrink-0 bg-[#94A3B8]/[0.12]" />;
}

function TelemetryPill({ state, compact }: { state: GameState; compact: boolean }) {
  const overcharge = state.speedOvercharge;
  const highChain = state.highChain;
  const speedKmh = Math.round(state.speedKmh);
  const peak = state.runEnded;
  const peakKmh = Math.round(state.maxSpeedKmh);
  const cellPad = compact ? 'px-[9px]' : 'px-3';

  return (
    <GlassDock
      className={`flex h-[52px] items-center rounded-full ${
        compact ? 'pl-3.5 pr-2.5' : 'pl-4 pr-3'
      }`}
    >
      {/* Brand chip */}
      <div className={`flex items-center gap-2 ${compact ? 'pr-2.5' : 'pr-3'}`}>
        <PlasmaDot />
        <span className="font-ui text-[17px] font-bold leading-none tracking-[0.05em] text-[#F1F5F9]">
          TUKU RUNNER
        </span>
      </div>

      <VDivider />
      <div className={compact ? 'w-[5px]' : 'w-[7px]'} />

      <div className="flex h-[50px] items-start">
        <TelemetryCell
          label="PUNTAJE"
          value={GameState.formatInt(state.score)}
          minCh={6.4}
          padClass={cellPad}
        />
        <TelemetryCell
          label={peak ? 'MÁXIMA' : 'VELOCIDAD'}
          value={peak ? (peakKmh > 0 ? `${peakKmh} km/h` : '--') : `${speedKmh} km/h`}
          minCh={7.8}
          padClass={cellPad}
          valueClass={
            peak
              ? 'text-[#CBD5E1]'
              : overcharge
                ? 'text-[#FF8E53] [text-shadow:0_0_12px_rgba(255,79,0,0.8),0_0_3px_rgba(255,243,236,0.55)]'
                : 'text-[#F1F5F9]'
          }
        />
        <TelemetryCell
          label="VIDAS"
          value={'●'.repeat(state.lives) + '○'.repeat(Math.max(0, GameState.maxLives - state.lives))}
          minCh={3.4}
          padClass={cellPad}
          valueClass={state.lives === 1 ? 'text-[#FF8E53]' : 'text-[#F1F5F9]'}
        />
        <TelemetryCell
          label="COMBO"
          value={`${state.combo}x`}
          minCh={3.4}
          padClass={`${compact ? 'pl-[9px]' : 'pl-3'} pr-2`}
          last
          valueClass={
            highChain
              ? 'text-[#FDE68A] [text-shadow:0_0_10px_rgba(253,230,138,0.38)]'
              : 'text-[#F1F5F9]'
          }
        />
      </div>

      <div className={compact ? 'w-1.5' : 'w-2'} />
      <MoveBadge move={state.displayMove} />
    </GlassDock>
  );
}

function TelemetryCell({
  label,
  value,
  minCh,
  padClass,
  last = false,
  valueClass = 'text-[#F1F5F9]',
}: {
  label: string;
  value: string;
  minCh: number;
  padClass: string;
  last?: boolean;
  valueClass?: string;
}) {
  return (
    <div className={`relative flex flex-col pt-2 ${padClass}`}>
      <span className="font-ui text-[11px] font-semibold leading-none tracking-[0.07em] text-[#94A3B8]">
        {label}
      </span>
      <span
        className={`font-mono-tab mt-[3px] block h-[18px] text-[16.5px] font-bold leading-[1.05] ${valueClass}`}
        style={{ minWidth: `${minCh}ch` }}
      >
        {value}
      </span>
      {!last && <div className="absolute top-[14px] right-0 h-6 w-px bg-[#94A3B8]/[0.12]" />}
    </div>
  );
}

function moveLabelFor(m: ParkourMove): string {
  switch (m) {
    case ParkourMove.pinBeacon:
      return 'IMPULSO';
    case ParkourMove.hoodBounce:
      return 'REBOTE';
    case ParkourMove.carDeflect:
    case ParkourMove.sideDeflect:
      return 'DESVÍO';
    default:
      return m;
  }
}

function MoveBadge({ move }: { move: ParkourMove }) {
  let cls = 'text-[#E2E8F0] bg-[#94A3B8]/[0.15]';
  switch (move) {
    case ParkourMove.railGrind:
    case ParkourMove.wallRun:
    case ParkourMove.pinBeacon:
      cls = 'text-[#FFB480] bg-[#FF4F00]/[0.22]';
      break;
    case ParkourMove.overcharge:
      cls = 'text-[#FFF3EC] bg-[#FF4F00]/[0.30] shadow-[0_0_12px_rgba(255,79,0,0.42)]';
      break;
    case ParkourMove.terereTurbo:
      cls = 'text-[#6EE7B7] bg-[#10B981]/[0.28] shadow-[0_0_12px_rgba(16,185,129,0.48)]';
      break;
    case ParkourMove.roofVault:
    case ParkourMove.surfColectivo:
      cls = 'text-[#7DD3FC] bg-[#38BDF8]/[0.22] shadow-[0_0_10px_rgba(56,189,248,0.28)]';
      break;
    case ParkourMove.lomada:
      cls = 'text-[#FDE68A] bg-[#F59E0B]/[0.25]';
      break;
    case ParkourMove.stumble:
    case ParkourMove.carDeflect:
    case ParkourMove.hoodBounce:
    case ParkourMove.sideDeflect:
      cls = 'text-[#FCA5A5] bg-[#EF4444]/[0.24]';
      break;
    case ParkourMove.finaleOrbit:
      cls = 'text-[#FDE68A] bg-[#FBBC05]/[0.20]';
      break;
    default:
      break;
  }

  return (
    <span
      className={`font-mono-tab inline-flex min-w-[104px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-2.5 py-[5px] text-[12px] font-semibold leading-none tracking-[0.04em] transition-colors duration-140 ${cls}`}
    >
      {moveLabelFor(move)}
    </span>
  );
}

function AsuncionStatusStrip({
  state,
  onActivateTerere,
}: {
  state: GameState;
  onActivateTerere?: () => void;
}) {
  const chargePct = Math.round(state.terereCharge * 100);
  const turboReady = state.terereCharge >= 0.5 && state.phase === AppPhase.playing;
  const turboActive = state.terereTurboTimer > 0;

  return (
    <GlassDock className="flex h-[34px] items-center gap-2.5 rounded-full px-3">
      <div className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full bg-[#F59E0B] shadow-[0_0_8px_rgba(245,158,11,0.75)]" />
        <span className="font-ui text-[10.5px] font-semibold tracking-[0.06em] text-[#94A3B8]">
          CHIPA
        </span>
        <span className="font-mono-tab text-[12.5px] font-bold text-[#FDE68A]">
          {state.chipas}
        </span>
      </div>

      <div className="h-3.5 w-px bg-[#94A3B8]/[0.16]" />

      <button
        type="button"
        disabled={!turboReady}
        onClick={onActivateTerere}
        className={`font-ui inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold transition-all ${
          turboActive
            ? 'bg-[#10B981]/[0.28] text-[#6EE7B7] shadow-[0_0_10px_rgba(16,185,129,0.45)]'
            : turboReady
              ? 'cursor-pointer bg-[#10B981]/[0.20] text-[#6EE7B7] hover:bg-[#10B981]/[0.32]'
              : 'text-[#94A3B8]'
        }`}
      >
        <span>{turboActive ? `TURBO ${state.terereTurboTimer.toFixed(1)}s` : `TERERÉ ${chargePct}%`}</span>
        {turboReady && !turboActive && <Kbd label="E" pill />}
      </button>

      {state.hasShield && (
        <>
          <div className="h-3.5 w-px bg-[#94A3B8]/[0.16]" />
          <span className="font-ui inline-flex items-center gap-1 text-[11px] font-bold tracking-[0.04em] text-[#7DD3FC]">
            <span className="h-2 w-2 rounded-full bg-[#38BDF8] shadow-[0_0_8px_rgba(56,189,248,0.85)]" />
            ESCUDO ÑANDUTÍ
          </span>
        </>
      )}

      {state.gameMode === 'infinito' && (
        <>
          <div className="h-3.5 w-px bg-[#94A3B8]/[0.16]" />
          <span className="font-mono-tab text-[11px] font-bold tracking-[0.05em] text-[#FFB480]">
            VUELTA {state.lap}
          </span>
        </>
      )}
    </GlassDock>
  );
}

function ActionsPill({
  state,
  compact,
  onToggleAutoPilot,
  onToggleMute,
  onTogglePhoto,
  onCycleWeather,
}: {
  state: GameState;
  compact: boolean;
  onToggleAutoPilot: () => void;
  onToggleMute: () => void;
  onTogglePhoto: () => void;
  onCycleWeather?: () => void;
}) {
  const auto = state.autoPilot;
  const pad = compact ? 'px-2.5' : 'px-3';

  return (
    <GlassDock className="flex h-[52px] items-center gap-1 rounded-full px-2 py-1.5">
      {onCycleWeather && (
        <>
          <button
            type="button"
            onClick={onCycleWeather}
            className={`font-ui inline-flex h-[34px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full ${pad} text-[12.5px] font-semibold leading-none text-[#7DD3FC] transition-all duration-150 hover:-translate-y-px hover:bg-[#38BDF8]/[0.14] active:scale-[0.97]`}
          >
            {WEATHER_PRESETS[state.weather].label}
          </button>
          <div className="mx-[2px] h-5 w-px bg-[#94A3B8]/[0.12]" />
        </>
      )}

      {state.demo && (
        <>
          <button
            type="button"
            onClick={onToggleAutoPilot}
            className={`font-ui inline-flex h-[34px] min-w-[88px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full ${pad} text-[13px] leading-none transition-all duration-150 hover:-translate-y-px active:scale-[0.97] ${
              auto
                ? 'bg-[#FF6B1A]/[0.22] font-semibold text-[#FFB480] hover:bg-[#FF6B1A]/[0.30] hover:text-[#FFD1B0]'
                : 'font-medium text-[#CBD5E1] hover:bg-white/[0.09] hover:text-[#F1F5F9]'
            }`}
          >
            Piloto Auto
          </button>

          <div className="mx-[3px] h-5 w-px bg-[#94A3B8]/[0.12]" />

          <button
            type="button"
            onClick={onTogglePhoto}
            className={`font-ui inline-flex h-[34px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full ${pad} text-[13px] font-medium leading-none transition-all duration-150 hover:-translate-y-px active:scale-[0.97] ${
              state.photoMode
                ? 'bg-[#FF6B1A]/[0.22] text-[#FFB480] hover:bg-[#FF6B1A]/[0.30] hover:text-[#FFD1B0]'
                : 'text-[#CBD5E1] hover:bg-white/[0.09] hover:text-[#F1F5F9]'
            }`}
          >
            <span className="opacity-92">
              <CameraIcon size={14} color="currentColor" />
            </span>
            <span>Foto</span>
            <Kbd label="P" pill />
          </button>
        </>
      )}

      <button
        type="button"
        onClick={onToggleMute}
        aria-label={state.muted ? 'Activar audio' : 'Silenciar audio'}
        className={`inline-flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-full transition-all duration-150 hover:-translate-y-px active:scale-[0.97] ${
          state.muted
            ? 'text-[#94A3B8] hover:text-[#CBD5E1]'
            : 'text-[#E2E8F0] hover:bg-white/[0.09] hover:text-[#F1F5F9]'
        }`}
      >
        <span className="opacity-92">
          <SpeakerIcon size={15} color="currentColor" muted={state.muted} />
        </span>
      </button>
    </GlassDock>
  );
}

function CalloutPill({ callout }: { callout: ActionCallout }) {
  let borderCls = 'border-[#FF6B1A]/[0.44] shadow-[0_12px_32px_rgba(2,5,12,0.56),0_10px_28px_rgba(2,5,12,0.62),0_0_22px_rgba(255,79,0,0.22)]';
  let bonusCls = 'text-[#FFB480]';
  let dotCls = 'bg-[#FF4F00] shadow-[0_0_10px_rgba(255,79,0,0.90)]';

  switch (callout.accent) {
    case CalloutAccent.neon:
      break;
    case CalloutAccent.gold:
      borderCls = 'border-[#FBBC05]/[0.52] shadow-[0_12px_32px_rgba(2,5,12,0.56),0_10px_28px_rgba(2,5,12,0.62),0_0_22px_rgba(251,188,5,0.22)]';
      bonusCls = 'text-[#FDE68A]';
      dotCls = 'bg-[#FBBC05] shadow-[0_0_10px_rgba(251,188,5,0.90)]';
      break;
    case CalloutAccent.danger:
      borderCls = 'border-[#EF4444]/[0.56] shadow-[0_12px_32px_rgba(2,5,12,0.56),0_10px_28px_rgba(2,5,12,0.62),0_0_22px_rgba(239,68,68,0.24)]';
      bonusCls = 'text-[#FCA5A5]';
      dotCls = 'bg-[#EF4444] shadow-[0_0_10px_rgba(239,68,68,0.90)]';
      break;
    case CalloutAccent.google:
      borderCls = 'border-[#4285F4]/[0.56] shadow-[0_12px_32px_rgba(2,5,12,0.56),0_10px_28px_rgba(2,5,12,0.62),0_0_24px_rgba(66,133,244,0.26)]';
      bonusCls = 'text-[#93C5FD]';
      dotCls = 'bg-[#4285F4] shadow-[0_0_10px_rgba(66,133,244,0.90)]';
      break;
    case CalloutAccent.vault:
      borderCls = 'border-[#38BDF8]/[0.62] shadow-[0_12px_32px_rgba(2,5,12,0.56),0_10px_28px_rgba(2,5,12,0.62),0_0_24px_rgba(56,189,248,0.26)]';
      bonusCls = 'text-[#FDE68A]';
      dotCls = 'bg-gradient-to-br from-[#38BDF8] to-[#FBBC05] shadow-[0_0_10px_rgba(56,189,248,0.92),0_0_4px_rgba(251,188,5,0.75)]';
      break;
    case CalloutAccent.neonSlide:
      borderCls = 'border-[#FF4F00]/[0.65] shadow-[0_12px_32px_rgba(2,5,12,0.56),0_10px_28px_rgba(2,5,12,0.64),0_0_24px_rgba(255,79,0,0.26),0_0_18px_rgba(56,189,248,0.24)]';
      bonusCls = 'text-[#7DD3FC]';
      dotCls = 'bg-gradient-to-br from-[#FF4F00] to-[#38BDF8] shadow-[0_0_10px_rgba(255,79,0,0.92),0_0_8px_rgba(56,189,248,0.80)]';
      break;
  }

  return (
    <div className="animate-callout-pop">
      <div
        className={`inline-flex items-center gap-[9px] rounded-full border bg-[#0B0F19]/[0.92] px-[18px] py-[9px] ${borderCls}`}
      >
        <span className={`h-2 w-2 shrink-0 rounded-full ${dotCls}`} />
        <span className="font-ui text-[14px] font-bold leading-none tracking-[0.05em] text-[#F1F5F9]">
          {callout.label}
        </span>
        {callout.bonus.length > 0 && (
          <>
            <span className="font-ui text-[14px] font-semibold leading-none text-[#94A3B8] opacity-75">
              ·
            </span>
            <span className={`font-mono-tab text-[13.5px] font-bold leading-none ${bonusCls}`}>
              {callout.bonus}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

const DOT_COLORS = [
  'bg-[#4285F4] shadow-[0_0_8px_rgba(66,133,244,0.9)]',
  'bg-[#EA4335] shadow-[0_0_8px_rgba(234,67,53,0.9)]',
  'bg-[#FBBC05] shadow-[0_0_8px_rgba(251,188,5,0.9)]',
  'bg-[#4285F4] shadow-[0_0_8px_rgba(66,133,244,0.9)]',
  'bg-[#34A853] shadow-[0_0_8px_rgba(52,168,83,0.9)]',
  'bg-[#EA4335] shadow-[0_0_8px_rgba(234,67,53,0.9)]',
];

function FinaleBanner({
  state,
  narrow,
  onPlayAgain,
  onPhoto,
}: {
  state: GameState;
  narrow: boolean;
  onPlayAgain: () => void;
  onPhoto: () => void;
}) {
  const over = state.phase === AppPhase.gameOver;
  const lifeBonus =
    state.finaleLifeBonus > 0 ? ` · +${GameState.formatInt(state.finaleLifeBonus)} vidas` : '';
  const meta = `${Math.round(state.maxSpeedKmh)} km/h · ${GameState.formatRunTime(
    state.runTimeSec,
  )}${lifeBonus}`;

  return (
    <GlassDock
      strong
      className={`flex items-center rounded-full ${
        narrow ? 'py-2.5 pl-[18px] pr-3.5' : 'py-3 pl-[22px] pr-4'
      }`}
    >
      <img
        src="/assets/images/arai_logo_light.png"
        alt="Arai"
        className={narrow ? 'h-[18px] w-auto shrink-0' : 'h-[22px] w-auto shrink-0'}
      />
      <div className={narrow ? 'w-3' : 'w-4'} />
      <VDivider />
      <div className={narrow ? 'w-3' : 'w-4'} />

      <div className="flex flex-col items-start">
        <div className="flex items-center">
          <span className="font-ui whitespace-nowrap text-[11.5px] font-semibold leading-[1.1] tracking-[0.08em] text-[#94A3B8]">
            {over ? 'FIN DEL RECORRIDO' : '¡ASUNCIÓN ILUMINADA!'}
          </span>
          {!over && (
            <div className="ml-2.5 flex items-center gap-[5px]">
              {state.googleLettersLit.map((lit, i) => (
                <span
                  key={i}
                  className={`inline-block h-[7.5px] w-[7.5px] rounded-full transition-all duration-200 ${
                    lit ? `scale-[1.12] ${DOT_COLORS[i]}` : 'bg-[#94A3B8]/[0.28]'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="mt-[3px] flex items-baseline gap-2">
          <span
            className={`font-mono-tab whitespace-nowrap font-bold leading-[1.1] tracking-[-0.01em] text-[#F1F5F9] ${
              narrow ? 'text-[18px]' : 'text-[19px]'
            }`}
          >
            {GameState.formatInt(state.score)} PTS
          </span>
          <span className="font-mono-tab text-[14px] leading-[1.1] text-[#94A3B8] opacity-72">
            ·
          </span>
          <span className="font-mono-tab whitespace-nowrap text-[13px] font-medium leading-[1.1] tracking-[0.01em] text-[#CBD5E1]">
            {meta}
          </span>
        </div>
      </div>

      <div className={narrow ? 'w-3.5' : 'w-5'} />

      <button
        type="button"
        onClick={onPlayAgain}
        className={`font-ui inline-flex h-9 shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full bg-gradient-to-br from-[#FF6B1A] to-[#FBBC04] font-bold leading-none text-[#07090E] transition-all duration-150 hover:-translate-y-px hover:from-[#FF823A] hover:to-[#FCD34D] active:scale-[0.97] ${
          narrow ? 'px-3 text-[13px]' : 'px-[15px] text-[13.5px]'
        }`}
      >
        Jugar de nuevo
      </button>

      {state.demo && (
        <>
          <div className="w-2" />
          <button
            type="button"
            onClick={onPhoto}
            className={`font-ui inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-white/[0.08] font-medium leading-none text-[#F1F5F9] transition-all duration-150 hover:-translate-y-px hover:bg-white/[0.15] active:scale-[0.97] ${
              narrow ? 'px-3 text-[13px]' : 'px-[15px] text-[13.5px]'
            }`}
          >
            <span className="opacity-92">
              <CameraIcon size={14} color="#F1F5F9" />
            </span>
            <span>Modo Foto</span>
            <Kbd label="P" pill />
          </button>
        </>
      )}
    </GlassDock>
  );
}

function PhotoModeBar({
  preset,
  compact,
  onPreset,
  onResume,
}: {
  preset: PhotoPreset;
  compact: boolean;
  onPreset: (p: PhotoPreset) => void;
  onResume: () => void;
}) {
  const presets: { p: PhotoPreset; key: string; label: string }[] = [
    { p: PhotoPreset.hero, key: '1', label: 'Tuku' },
    { p: PhotoPreset.scramble, key: '2', label: 'Panteón' },
    { p: PhotoPreset.skyline, key: '3', label: 'Oficina Arai' },
  ];

  return (
    <GlassDock strong className="flex h-12 items-center rounded-full pl-[18px] pr-2.5">
      <span className="h-2 w-2 shrink-0 rounded-full bg-[#FF6B1A] shadow-[0_0_10px_rgba(255,107,26,0.90)]" />
      <span className="font-ui ml-2 whitespace-nowrap text-[16.5px] font-bold leading-none tracking-[0.04em] text-[#F1F5F9]">
        MODO FOTO
      </span>
      <div className="w-2.5" />

      <div className="flex items-center gap-1">
        {presets.map(({ p, key, label }) => {
          const active = preset === p;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onPreset(p)}
              className={`font-ui inline-flex h-[34px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-[11px] text-[13px] leading-none transition-all duration-150 hover:-translate-y-px active:scale-[0.97] ${
                active
                  ? 'bg-[#FF6B1A]/[0.22] font-semibold text-[#FFB480] hover:bg-[#FF6B1A]/[0.30] hover:text-[#FFD1B0]'
                  : 'font-medium text-[#CBD5E1] hover:bg-white/[0.09] hover:text-[#F1F5F9]'
              }`}
            >
              <Kbd
                label={key}
                pill
                className={
                  active
                    ? 'border-[#FF6B1A]/[0.55] text-[#FFD1B0]'
                    : 'border-[#94A3B8]/[0.26] text-[#F1F5F9]'
                }
              />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {!compact && (
        <>
          <div className="mx-[13px] h-5 w-px bg-[#94A3B8]/[0.12]" />
          <span className="font-ui whitespace-nowrap text-[12.5px] font-medium text-[#94A3B8]">
            Arrastra para orbitar · Rueda para zoom
          </span>
        </>
      )}

      <div className="w-2.5" />

      <button
        type="button"
        onClick={onResume}
        className="font-ui inline-flex h-[34px] shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-br from-[#FF6B1A] to-[#FBBC04] px-3.5 text-[13px] font-bold leading-none text-[#07090E] transition-all duration-150 hover:-translate-y-px hover:from-[#FF823A] hover:to-[#FCD34D] active:scale-[0.97]"
      >
        <span>Reanudar</span>
        <Kbd
          label="P"
          pill
          className="border-[#07090E]/[0.34] bg-[#07090E]/[0.16] font-bold text-[#07090E]"
        />
      </button>
    </GlassDock>
  );
}
