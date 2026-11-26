import { useEffect, useState } from 'react';
import { GameState } from '../game/gameState';
import { ArcadeBackend, Board } from '../services/arcadeBackend';
import { GlassDock } from './UiTokens';

interface LeaderboardPanelProps {
  score: number;
  boardPromise?: Promise<Board>;
}

export function LeaderboardPanel({ score, boardPromise }: LeaderboardPanelProps) {
  const [board, setBoard] = useState<Board | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let alive = true;
    const p = boardPromise ?? ArcadeBackend.instance.finishRun(score);
    p.then((b) => {
      if (alive) setBoard(b);
    }).catch(() => {
      if (alive) setErr(true);
    });
    return () => {
      alive = false;
    };
  }, [score, boardPromise]);

  const me = ArcadeBackend.instance;

  return (
    <GlassDock strong className="w-[252px] rounded-[18px] px-3 pt-3.5 pb-2.5">
      <div className="flex flex-col items-stretch">
        <div className="px-2 pb-2">
          <span className="font-ui block text-[11.5px] font-semibold leading-[1.1] tracking-[0.08em] text-[#94A3B8]">
            CLASIFICACIÓN
          </span>
        </div>

        {err ? (
          <div className="px-2 py-1">
            <span className="font-ui text-[12.5px] leading-[1.2] text-[#FCA5A5]">
              Clasificación no disponible
            </span>
          </div>
        ) : board == null ? (
          <div className="px-2 py-1">
            <span className="font-ui text-[12.5px] leading-[1.2] text-[#94A3B8]">
              Cargando…
            </span>
          </div>
        ) : (
          <>
            {board.top.map((entry, idx) => (
              <LeaderboardRow
                key={`${entry.uid}-${idx}`}
                rank={idx + 1}
                name={entry.name}
                score={entry.score}
                me={entry.uid === me.user?.uid}
              />
            ))}
            {board.rank > board.top.length && (
              <>
                <div className="px-2 py-1">
                  <span className="font-ui text-[12.5px] leading-[1.2] text-[#94A3B8]">⋯</span>
                </div>
                <LeaderboardRow
                  rank={board.rank}
                  name={me.name ?? ''}
                  score={board.best}
                  me
                />
              </>
            )}
          </>
        )}
      </div>
    </GlassDock>
  );
}

function LeaderboardRow({
  rank,
  name,
  score,
  me = false,
}: {
  rank: number;
  name: string;
  score: number;
  me?: boolean;
}) {
  const fg = me ? 'text-[#FFB480]' : 'text-[#CBD5E1]';
  return (
    <div
      className={`flex h-[26px] items-center rounded-lg px-2 ${
        me ? 'bg-[#FF6B1A]/[0.22]' : ''
      }`}
    >
      <span
        className={`font-mono-tab w-[30px] shrink-0 text-[12.5px] font-semibold ${
          me ? fg : 'text-[#94A3B8]'
        }`}
      >
        {rank}
      </span>
      <span className={`font-ui flex-1 truncate text-[13px] font-medium ${fg}`}>
        {name}
      </span>
      <span className={`font-mono-tab ml-2 shrink-0 text-[12.5px] font-semibold ${fg}`}>
        {GameState.formatInt(score)}
      </span>
    </div>
  );
}
