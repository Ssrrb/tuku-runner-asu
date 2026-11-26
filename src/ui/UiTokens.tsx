import React from 'react';

export const Ui = {
  bgAbyssal: '#07090E',
  surfaceGlass: 'rgba(11, 15, 25, 0.80)',
  surfaceGlassStrong: 'rgba(11, 15, 25, 0.92)',
  surfaceMaps: '#1B222D',
  borderGlass: 'rgba(148, 163, 184, 0.17)',
  borderSubtle: 'rgba(148, 163, 184, 0.12)',

  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textStrongSub: '#CBD5E1',

  accentPrimary: '#FF6B1A',
  accentPrimaryHi: '#FBBC04',
  accentPrimaryHover: '#FF823A',
  accentPrimarySoft: 'rgba(255, 107, 26, 0.22)',
  accentPrimaryText: '#FFB480',

  semanticNeon: '#FF4F00',
  semanticNeonBright: '#FF8E53',
  semanticNeonCore: '#FFF3EC',
  semanticCyan: '#38BDF8',
  semanticCyanText: '#7DD3FC',
  semanticDanger: '#EF4444',
  semanticDangerText: '#FCA5A5',
  semanticGold: '#FDE68A',

  gBlue: '#4285F4',
  gRed: '#EA4335',
  gYellow: '#FBBC05',
  gGreen: '#34A853',
} as const;

interface GlassDockProps {
  children: React.ReactNode;
  className?: string;
  strong?: boolean;
  style?: React.CSSProperties;
}

/**
 * Translucent navy glass panel without CSS backdrop-blur over the WebGL canvas
 * to avoid compositor readback stalls.
 */
export function GlassDock({ children, className = '', strong = false, style }: GlassDockProps) {
  return (
    <div
      className={`relative border shadow-[0_12px_32px_rgba(2,5,12,0.56),inset_0_1px_rgba(255,255,255,0.06)] ${
        strong ? 'bg-[#0B0F19]/[0.92]' : 'bg-[#0B0F19]/80'
      } border-[#94A3B8]/[0.17] ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}

export function PlasmaDot({ large = false }: { large?: boolean }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full bg-[#FF4F00] ${
        large
          ? 'h-[11px] w-[11px] shadow-[0_0_16px_rgba(255,79,0,0.95),0_0_4px_#FFF3EC]'
          : 'h-2 w-2 shadow-[0_0_10px_rgba(255,79,0,0.95),0_0_3px_#FFF3EC]'
      }`}
    />
  );
}

interface KbdProps {
  label: string;
  pill?: boolean;
  className?: string;
}

export function Kbd({ label, pill = false, className = '' }: KbdProps) {
  if (pill) {
    return (
      <kbd
        className={`font-mono-tab inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-[#94A3B8]/[0.26] bg-white/[0.09] px-1 text-[11px] font-semibold leading-none text-[#F1F5F9] ${className}`}
      >
        {label}
      </kbd>
    );
  }
  return (
    <kbd
      className={`font-mono-tab inline-flex h-5 min-w-[20px] items-center justify-center rounded-[5px] border border-[#94A3B8]/[0.26] bg-white/[0.08] px-1.5 text-[11px] font-semibold leading-none text-[#F1F5F9] ${className}`}
    >
      {label}
    </kbd>
  );
}
