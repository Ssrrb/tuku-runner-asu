import { GlassDock, PlasmaDot } from './UiTokens';

interface LoadingScreenProps {
  progress: number;
  label: string;
}

export function LoadingScreen({ progress, label }: LoadingScreenProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const pct = Math.round(clamped * 100);
  const barScale = Math.max(0.02, clamped);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#07090E] bg-[radial-gradient(circle_at_50%_42%,#2A130C_0%,#0B0F18_55%,#07090E_100%)]">
      <GlassDock
        strong
        className="w-[calc(100%-40px)] max-w-[400px] rounded-[22px] px-8 py-7"
      >
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-3">
            <PlasmaDot large />
            <h1 className="font-ui text-[32px] font-bold leading-[1.05] tracking-[0.06em] text-[#F1F5F9]">
              TUKU RUNNER
            </h1>
          </div>

          <p className="font-ui mt-2.5 text-center text-[13.5px] font-medium leading-[1.25] text-[#94A3B8]">
            Panteón de los Héroes → Palacio → Costanera → Mercado 4
          </p>

          <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-[#94A3B8]/[0.18]">
            <div
              className="h-full origin-left rounded-full bg-gradient-to-r from-[#FF4F00] to-[#FBBC04] shadow-[0_0_14px_rgba(255,107,26,0.72)] transition-transform duration-180 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: `scaleX(${barScale})` }}
            />
          </div>

          <div className="mt-3 flex w-full items-center justify-between gap-3">
            <span className="font-ui truncate text-[12.5px] font-medium text-[#CBD5E1]">
              {label}
            </span>
            <span className="font-mono-tab shrink-0 text-[13px] font-semibold text-[#FFB480]">
              {pct}%
            </span>
          </div>
        </div>
      </GlassDock>
    </div>
  );
}
