import React, { useEffect, useState } from 'react';
import { EphemeralReaction } from '@/src/types/room';

interface ReactionOverlayProps {
  recentReaction?: EphemeralReaction | null;
}

interface ActiveReaction {
  id: string;
  emoji: string;
  senderName: string;
  xOffset: number;
}

export const ReactionOverlay: React.FC<ReactionOverlayProps> = ({ recentReaction }) => {
  const [activeReactions, setActiveReactions] = useState<ActiveReaction[]>([]);

  useEffect(() => {
    if (!recentReaction || !recentReaction.timestamp) return;

    // Ignore reactions older than 3 seconds
    if (Date.now() - recentReaction.timestamp > 3000) return;

    const id = `rx_${recentReaction.timestamp}_${Math.random()}`;
    const xOffset = Math.floor(Math.random() * 60) + 20; // 20% to 80% horizontal

    const newRx: ActiveReaction = {
      id,
      emoji: recentReaction.emoji,
      senderName: recentReaction.senderName,
      xOffset,
    };

    setActiveReactions((prev) => [...prev.slice(-5), newRx]);

    const timer = setTimeout(() => {
      setActiveReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2400);

    return () => clearTimeout(timer);
  }, [recentReaction?.timestamp, recentReaction?.emoji]);

  if (activeReactions.length === 0) return null;

  return (
    <div 
      className="absolute inset-0 pointer-events-none overflow-hidden z-30" 
      aria-live="polite" 
      aria-atomic="true"
    >
      {activeReactions.map((rx) => (
        <div
          key={rx.id}
          className="absolute bottom-6 flex flex-col items-center animate-float-fade"
          style={{ left: `${rx.xOffset}%` }}
        >
          <span className="text-3xl sm:text-4xl filter drop-shadow-lg select-none">
            {rx.emoji}
          </span>
          <span className="text-[10px] font-semibold text-white/90 bg-slate-950/70 backdrop-blur-sm px-1.5 py-0.5 rounded-full mt-0.5 shadow-sm border border-white/10">
            {rx.senderName}
          </span>
        </div>
      ))}
    </div>
  );
};
