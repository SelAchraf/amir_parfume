import { useCallback, useEffect, useState } from "react";
import { orders } from "~/services/admin";

const POLL_MS = 30_000;
/** After this many polls in a row without an answer, the shell says new orders may be missed (audit E7). */
const FAILS_BEFORE_NOTICE = 3;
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

/**
 * Two soft notes (synthesised, no audio file to download). Browsers allow it after any click on the page.
 * Returns false when the browser kept it silent (no click on the page yet since it opened), so the shell can say so.
 */
function chime(): boolean {
  try {
    const ctx = new AudioContext();
    if (ctx.state === "suspended") {
      void ctx.close();
      return false;
    }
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
    return true;
  } catch {
    return true; // no audio device: nothing a click would change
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
  /** Polls in a row that got no answer. */
  const [failures, setFailures] = useState(0);
  /** A chime the browser kept silent: one click on the page allows sound again. */
  const [silenced, setSilenced] = useState(false);

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      const p = await orders.pulse();
      setFailures(0);
      setToConfirm(p.toConfirm);
      const latest = p.latest?.createdAt ?? null;
      const seen = read(SEEN_KEY);
      if (latest && seen && latest > seen) {
        setFresh(p.latest?.number ?? null);
        if (read(MUTE_KEY) !== "1" && !chime()) setSilenced(true);
      }
      if (latest && latest !== seen) write(SEEN_KEY, latest);
    } catch {
      // Offline, signed out or the api restarting: the next poll retries; after a few, the shell says so.
      setFailures((n) => n + 1);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void poll(), 0);
    const t = setInterval(() => void poll(), POLL_MS);
    const onVisible = () => void poll();
    document.addEventListener("visibilitychange", onVisible);
    // The browser allows sound again after a click: the notice about a silent chime can go.
    const onClick = () => setSilenced(false);
    window.addEventListener("pointerdown", onClick, { once: true });
    return () => {
      window.removeEventListener("pointerdown", onClick);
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
  return {
    toConfirm, fresh, dismiss: () => setFresh(null), muted, toggleMute, refresh: poll,
    unreachable: failures >= FAILS_BEFORE_NOTICE, silenced,
  };
}
