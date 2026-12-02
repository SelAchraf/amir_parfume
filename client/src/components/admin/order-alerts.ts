import { useCallback, useEffect, useState } from "react";
import { orders } from "~/services/admin";

const POLL_MS = 30_000;
const SEEN_KEY = "amir-admin:last-order";
const MUTE_KEY = "amir-admin:mute";

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode: alerts still work for this tab */
  }
};

/** Two soft notes (synthesised, no audio file to download). Browsers allow it after any click on the page. */
function chime() {
  try {
    const ctx = new AudioContext();
    const now = ctx.currentTime;
    [880, 1318.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.25, now + i * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.65);
    });
    setTimeout(() => void ctx.close(), 1200);
  } catch {
    /* no audio device */
  }
}

/**
 * New-order alerts (D-016): polls every 30 s while the tab is visible, keeps the « à confirmer »
 * count for the badge and the tab title, and chimes once when a newer web order appears.
 * The last order seen is shared between tabs through localStorage, so two open tabs chime once.
 */
export function useOrderAlerts(enabled: boolean) {
  const [toConfirm, setToConfirm] = useState<number | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => read(MUTE_KEY) === "1");

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const p = await orders.pulse();
      setToConfirm(p.toConfirm);
      const latest = p.latest?.createdAt ?? null;
      const seen = read(SEEN_KEY);
      if (latest && seen && latest > seen) {
        setFresh(p.latest?.number ?? null);
        if (read(MUTE_KEY) !== "1") chime();
      }
      if (latest && latest !== seen) write(SEEN_KEY, latest);
    } catch {
      /* offline or signed out: the next poll retries */
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void poll(), 0);
    const t = setInterval(() => void poll(), POLL_MS);
    const onVisible = () => void poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, poll]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    write(MUTE_KEY, next ? "1" : "0");
    if (!next) chime(); // lets the owner hear it (and unlocks audio for this tab)
  };
  return { toConfirm, fresh, dismiss: () => setFresh(null), muted, toggleMute, refresh: poll };
}
