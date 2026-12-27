"use client";

import { createContext, useContext, useMemo, useState } from "react";

type Pick = { gameId: string | null; setGameId: (id: string | null) => void };

const PickContext = createContext<Pick>({ gameId: null, setGameId: () => {} });

/** Shares the game chosen on the shelf with the booking panel in the hero. */
export function PickProvider({ children }: { children: React.ReactNode }) {
  const [gameId, setGameId] = useState<string | null>(null);
  const value = useMemo(() => ({ gameId, setGameId }), [gameId]);
  return <PickContext.Provider value={value}>{children}</PickContext.Provider>;
}

export const usePick = () => useContext(PickContext);
