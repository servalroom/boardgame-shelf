import { useEffect, useRef, useState } from "react";
import type { Match } from "../../shared/scoreboard";

type Publication = Pick<Match, "matchId" | "endedAt">;
export function useCelebration(room?: Publication) {
  const [celebrate, setCelebrate] = useState("");
  const previous = useRef<Publication | undefined>(undefined);
  useEffect(() => {
    if (room?.endedAt && previous.current?.matchId === room.matchId && !previous.current.endedAt)
      setCelebrate(room.matchId);
    previous.current = room;
  }, [room]);
  return celebrate === room?.matchId;
}

const pieces = Array.from({ length: 64 }, (_, i) => i);
export function Confetti() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animations = Array.from(ref.current?.children ?? [], (piece, i) => {
      const dx = (i % 2 === 0 ? 1 : -1) * (15 + (i % 17) * 2.5);
      return piece.animate(
        [
          { transform: "translate(0,0)", opacity: 1 },
          { transform: `translate(${dx * 0.6}vw,-${15 + (i % 23)}vh) rotate(180deg)`, opacity: 1, offset: 0.38 },
          { transform: `translate(${dx}vw,48vh) rotate(540deg)`, opacity: 0 },
        ],
        { duration: 1700 + (i % 10) * 90, delay: (i % 8) * 25, easing: "ease-out" },
      );
    });
    return () => {
      for (const a of animations) a.cancel();
    };
  }, []);
  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      {pieces.map((i) => (
        <span
          key={`piece-${i}`}
          className="absolute top-1/2 left-1/2 h-4 w-2 opacity-0"
          style={{ backgroundColor: ["#f59e0b", "#a78bfa", "#34d399", "#fb7185", "#38bdf8"][i % 5] }}
        />
      ))}
    </div>
  );
}
