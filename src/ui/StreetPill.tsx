import { StreetPill } from '../game/gameState';

export function MlitShield({ shield }: { shield: string }) {
  const loop = shield === 'LOOP';
  const hex = shield === '305';

  if (hex) {
    return (
      <span
        className="font-mono-tab inline-flex items-center justify-center bg-[#F59E0B] px-2 py-0.5 text-[11px] font-bold leading-[1.15] tracking-[0.02em] text-[#07090E]"
        style={{ clipPath: 'polygon(16% 0%, 84% 0%, 100% 50%, 84% 100%, 16% 100%, 0% 50%)' }}
      >
        {shield}
      </span>
    );
  }

  if (loop) {
    return (
      <span className="font-ui inline-flex items-center justify-center rounded-full border border-[#A7F3D0]/[0.45] bg-[#00662E] px-[7px] py-[1px] text-[11px] font-bold leading-[1.15] tracking-[0.05em] text-white">
        {shield}
      </span>
    );
  }

  const is246 = shield === '246';
  return (
    <span
      className={`font-mono-tab inline-flex items-center justify-center border bg-[#0052A5] text-[11px] font-bold leading-[1.15] tracking-[0.02em] text-white ${
        is246
          ? 'rounded-t-[4px] rounded-b-[10px] border-white/[0.48] px-1.5 pt-[1px] pb-[2px]'
          : 'rounded-[4px] border-white/[0.38] px-1.5 py-[1px]'
      }`}
    >
      {shield}
    </span>
  );
}

export function StreetEntryPill({ pill, compact = false }: { pill: StreetPill; compact?: boolean }) {
  const rail = pill.isRail;
  return (
    <div
      key={pill.id}
      className={`animate-street-slide inline-flex h-6 items-center rounded-full border bg-[#091529]/90 ${
        compact ? 'max-w-[248px] px-2' : 'max-w-[264px] px-[9px]'
      } ${
        rail
          ? 'border-[#008C45]/[0.85] shadow-[0_6px_18px_rgba(2,5,12,0.56),0_0_14px_rgba(0,102,46,0.32)]'
          : 'border-[#0066CC]/[0.88] shadow-[0_6px_18px_rgba(2,5,12,0.56),0_0_14px_rgba(0,82,165,0.34)]'
      }`}
    >
      {pill.shield && pill.shield.length > 0 && (
        <>
          <MlitShield shield={pill.shield} />
          <span className="w-1.5 shrink-0" />
        </>
      )}
      <span className="font-ui shrink-0 text-[11.5px] font-bold leading-none text-[#F1F5F9]">
        {pill.ja}
      </span>
      {pill.en.length > 0 && (
        <>
          <span className="w-1.5 shrink-0" />
          <span
            className={`font-ui shrink-0 text-[11px] font-semibold leading-none opacity-85 ${
              rail ? 'text-[#86EFAC]' : 'text-[#93C5FD]'
            }`}
          >
            ·
          </span>
          <span className="w-1.5 shrink-0" />
          <span
            className={`font-ui truncate text-[11px] font-semibold leading-none tracking-[0.04em] ${
              rail ? 'text-[#BBF7D0]' : 'text-[#BFDBFE]'
            }`}
          >
            {pill.en}
          </span>
        </>
      )}
    </div>
  );
}
