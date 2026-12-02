import { useEffect, useRef, useState } from "react";

const NOTES = [220, 261.63, 293.66, 329.63, 392, 329.63, 293.66, 246.94];

export function GalleryScore() {
  const [on, setOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.55);
  const [blocked, setBlocked] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const filterRef = useRef<BiquadFilterNode | null>(null);
  const timer = useRef<number | null>(null);
  const step = useRef(0);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("tf-score");
      if (!raw) return;
      const saved = JSON.parse(raw) as { volume?: number; muted?: boolean };
      if (typeof saved.volume === "number") setVolume(Math.min(1, Math.max(0, saved.volume)));
      if (saved.muted) setMuted(true);
    } catch {
      /* ignore broken preference */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("tf-score", JSON.stringify({ volume, muted }));
    } catch {
      /* ignore */
    }
    if (gainRef.current) gainRef.current.gain.value = muted ? 0 : volume * 0.07;
  }, [volume, muted]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearInterval(timer.current);
      void ctxRef.current?.close();
    };
  }, []);

  function tone(freq: number) {
    const ctx = ctxRef.current;
    const filter = filterRef.current;
    if (!ctx || !filter) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = step.current % 4 === 0 ? "triangle" : "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.9, ctx.currentTime + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.5);
    osc.connect(gain);
    gain.connect(filter);
    osc.start();
    osc.stop(ctx.currentTime + 1.6);
  }

  async function play() {
    const Ctx = window.AudioContext;
    if (!Ctx) {
      setBlocked(true);
      return;
    }
    try {
      if (!ctxRef.current) {
        const ctx = new Ctx();
        const gain = ctx.createGain();
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 880;
        gain.gain.value = muted ? 0 : volume * 0.07;
        filter.connect(gain);
        gain.connect(ctx.destination);
        const drone = ctx.createOscillator();
        const droneGain = ctx.createGain();
        drone.type = "sine";
        drone.frequency.value = 110;
        droneGain.gain.value = 0.04;
        drone.connect(droneGain);
        droneGain.connect(filter);
        drone.start();
        ctxRef.current = ctx;
        gainRef.current = gain;
        filterRef.current = filter;
      }
      await ctxRef.current.resume();
      if (timer.current) window.clearInterval(timer.current);
      tone(NOTES[0]);
      timer.current = window.setInterval(() => {
        step.current = (step.current + 1) % NOTES.length;
        tone(NOTES[step.current]);
      }, 980);
      setOn(true);
      setBlocked(false);
    } catch {
      setBlocked(true);
      setOn(false);
    }
  }

  function pause() {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    void ctxRef.current?.suspend();
    setOn(false);
  }

  return (
    <div
      role="region"
      aria-label="Gallery music"
      className="fixed bottom-4 left-4 z-40 flex max-w-sm flex-wrap items-center gap-2 rounded-full border border-line bg-card px-3 py-2 text-sm text-ink"
    >
      <button type="button" className="btn btn-ink min-h-10 px-3 py-1" aria-pressed={on} onClick={() => (on ? pause() : void play())}>
        {on ? "Pause" : "Play"}
      </button>
      <button type="button" className="btn btn-ghost min-h-10 px-3 py-1" aria-pressed={muted} onClick={() => setMuted((value) => !value)}>
        {muted ? "Unmute" : "Mute"}
      </button>
      <label className="flex items-center gap-2 text-muted">
        <span className="sr-only">Volume</span>
        <input
          aria-label="Music volume"
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          onChange={(event) => setVolume(Number(event.target.value) / 100)}
        />
      </label>
      {blocked ? <span className="text-clay-deep">Sound is unavailable.</span> : null}
    </div>
  );
}
