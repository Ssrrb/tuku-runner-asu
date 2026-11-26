import { StreetPill } from '../game/gameState';

export function MlitShield({ shield }: { shield: string }) {
  const s = shield.trim().toUpperCase();
  const loop = s === 'LOOP' || s === 'COST';
  const hex = s === '305' || s === 'M4';

  if (hex) {
    return (
      <span
        className="font-mono-tab inline-flex shrink-0 items-center justify-center whitespace-nowrap bg-[#F59E0B] px-2 py-0.5 text-[11px] font-bold leading-[1.15] tracking-[0.02em] text-[#07090E]"
        style={{ clipPath: 'polygon(14% 0%, 86% 0%, 100% 50%, 86% 100%, 14% 100%, 0% 50%)' }}
      >
        {s}
      </span>
    );
  }

  if (loop) {
    const isCost = s === 'COST';
    return (
      <span
        className={`font-ui inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border px-[7px] py-[1px] text-[10.5px] font-bold leading-[1.15] tracking-[0.05em] text-white ${
          isCost
            ? 'border-[#7DD3FC]/[0.5] bg-[#0284C7]'
            : 'border-[#A7F3D0]/[0.45] bg-[#00662E]'
        }`}
      >
        {s}
      </span>
    );
  }

  const isPy = s.startsWith('PY') || s === '246';
  const isCentro = s === 'CENTRO';
  return (
    <span
      className={`font-mono-tab inline-flex shrink-0 items-center justify-center whitespace-nowrap border text-[10.5px] font-bold leading-[1.15] tracking-[0.02em] text-white ${
        isPy
          ? 'rounded-t-[4px] rounded-b-[10px] border-white/[0.48] bg-[#0052A5] px-1.5 pt-[1px] pb-[2px]'
          : isCentro
            ? 'rounded-[4px] border-[#6EE7B7]/[0.42] bg-[#047857] px-1.5 py-[1px]'
            : 'rounded-[4px] border-white/[0.38] bg-[#0052A5] px-1.5 py-[1px]'
      }`}
    >
      {s}
    </span>
  );
}

export function StreetEntryPill({ pill, compact = false }: { pill: StreetPill; compact?: boolean }) {
  const rail = pill.isRail;
  return (
    <div
      key={pill.id}
      className={`animate-street-slide inline-flex h-6 items-center rounded-full border bg-[#091529]/90 ${
        compact ? 'max-w-[268px] px-2' : 'max-w-[296px] px-[9px]'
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
      <span className="font-ui shrink-0 whitespace-nowrap text-[11.5px] font-bold leading-none text-[#F1F5F9]">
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
