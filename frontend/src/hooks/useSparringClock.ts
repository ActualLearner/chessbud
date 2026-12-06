import { useCallback, useEffect, useRef, useState } from "react";
import {
  clearClock, isFlagged, loadClock, pauseClock, pressClock, saveClock, startClock,
  type ClockSide, type ClockState,
} from "../utils/clock";

/** The session view is keyed by sessionId, so a rematch gets a fresh clock. */
export function useSparringClock(
  sessionId: string | undefined,
  playerColor: ClockSide | null,
  onTimeout: () => void,
) {
  const [stored, setStored] = useState(() => sessionId ? loadClock(sessionId) : null);
  const [now, setNow] = useState(Date.now);
  // Events in an HTTP response may be batched into one render. Bank each turn
  // immediately so none of its clock presses or increments are lost.
  const storedRef = useRef(stored);
  const readyRef = useRef(false);
  const endedRef = useRef(false);
  const timeoutSentRef = useRef(false);
  const timeoutRef = useRef(onTimeout);
  timeoutRef.current = onTimeout;

  const updateClock = useCallback((state: ClockState, at: number) => {
    if (!storedRef.current) return;
    const next = { ...storedRef.current, state };
    storedRef.current = next;
    setStored(next);
    setNow(at);
    if (sessionId && !endedRef.current) saveClock(sessionId, next);
  }, [sessionId]);

  const checkFlag = useCallback((at = Date.now()): boolean => {
    if (timeoutSentRef.current) return true;
    const current = storedRef.current;
    if (!current || !readyRef.current || endedRef.current || !playerColor) return false;
    if (!isFlagged(current.state, playerColor, at)) return false;
    timeoutSentRef.current = true;
    updateClock(pauseClock(current.state, at), at);
    timeoutRef.current();
    return true;
  }, [playerColor, updateClock]);

  const updateTurn = (side: ClockSide) => {
    readyRef.current = true;
    const current = storedRef.current;
    if (!current || endedRef.current) return;
    const at = Date.now();
    if (checkFlag(at) || current.state.running === side) return;
    const state = current.state.running
      ? pressClock(current.state, current.state.running, at)
      : startClock(current.state, side, at);
    updateClock(state, at);
  };

  const finish = () => {
    endedRef.current = true;
    const at = Date.now();
    if (storedRef.current) updateClock(pauseClock(storedRef.current.state, at), at);
    if (sessionId) clearClock(sessionId);
  };

  const running = stored?.state.running;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const at = Date.now();
      setNow(at);
      checkFlag(at);
    }, 200);
    return () => { window.clearInterval(timer); };
  }, [running, checkFlag]);

  return { state: stored?.state ?? null, now, updateTurn, finish, checkFlag, flagged: timeoutSentRef.current };
}
