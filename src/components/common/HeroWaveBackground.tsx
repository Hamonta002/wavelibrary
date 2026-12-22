import { useEffect, useMemo, useRef } from "react";

interface WaveStrand {
  id: string;
  d: string;
  opacity: number;
  width: number;
}

const VIEW_W = 1440;
const VIEW_H = 620;
const SAMPLES = 48;

/**
 * Generates a silky bundle of phase-shifted sine ribbon curves matching the
 * luminous wireframe soundwave mesh aesthetic without heavy blur filters or WebGL.
 */
function buildRibbonGroup(
  count: number,
  baseY: number,
  ampPrimary: number,
  ampSecondary: number,
  freqPrimary: number,
  freqSecondary: number,
  phaseBase: number,
  spread: number,
  prefix: string
): WaveStrand[] {
  const strands: WaveStrand[] = [];
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0 : i / (count - 1); // 0..1
    const centered = t - 0.5;
    const phase = phaseBase + t * 1.45;
    const vOffset = centered * spread;
    const ampScale = 0.72 + Math.sin(t * Math.PI) * 0.45;

    let d = "";
    for (let s = 0; s <= SAMPLES; s++) {
      const u = s / SAMPLES;
      const x = u * VIEW_W;
      // Smooth envelope pinches slightly at far edges while flowing dramatically across both sides
      const envelope =
        0.55 + 0.45 * Math.sin(u * Math.PI * 1.15 - 0.15) * (0.85 + 0.15 * Math.cos(u * Math.PI * 2));
      const y =
        baseY +
        vOffset * (0.65 + 0.55 * Math.sin(u * Math.PI * 2.1 + phaseBase)) +
        Math.sin(u * Math.PI * 2 * freqPrimary + phase) * ampPrimary * ampScale * envelope +
        Math.cos(u * Math.PI * 2 * freqSecondary - phase * 0.7) * ampSecondary * ampScale;

      d += s === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    }

    const edgeFade = 1 - Math.abs(centered) * 1.15;
    strands.push({
      id: `${prefix}-${i}`,
      d,
      opacity: Math.max(0.12, Math.min(0.72, 0.24 + edgeFade * 0.46)),
      width: i % 4 === 0 ? 1.25 : 0.85,
    });
  }
  return strands;
}

const SPARKLES = [
  { left: "11%", top: "24%", delay: "0s", size: 3 },
  { left: "18%", top: "68%", delay: "1.4s", size: 2 },
  { left: "27%", top: "36%", delay: "0.7s", size: 2 },
  { left: "35%", top: "79%", delay: "2.2s", size: 3 },
  { left: "48%", top: "18%", delay: "1.1s", size: 2 },
  { left: "62%", top: "74%", delay: "0.4s", size: 2 },
  { left: "73%", top: "27%", delay: "1.8s", size: 3 },
  { left: "81%", top: "61%", delay: "2.6s", size: 2 },
  { left: "88%", top: "34%", delay: "0.9s", size: 2 },
  { left: "92%", top: "72%", delay: "1.6s", size: 3 },
] as const;

export function HeroWaveBackground() {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const ribbons = useMemo(
    () => ({
      primary: buildRibbonGroup(16, 315, 118, 42, 1.35, 2.4, 0.4, 150, "p"),
      secondary: buildRibbonGroup(14, 330, 102, 54, 1.7, 2.9, 2.15, 130, "s"),
      accent: buildRibbonGroup(10, 300, 135, 36, 1.15, 2.1, 4.1, 115, "a"),
    }),
    []
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const finePointer = window.matchMedia("(pointer: fine)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!finePointer || reduced) return;

    const onMove = (e: PointerEvent) => {
      const el = layerRef.current;
      if (!el) return;
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        el.style.setProperty("--wl-px", `${(nx * 20).toFixed(1)}px`);
        el.style.setProperty("--wl-py", `${(ny * 10).toFixed(1)}px`);
      });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#070b14]"
    >
      {/* Pure CSS radial ambient glows (zero filter: blur() cost) */}
      <div
        className="wl-orb-a absolute -left-24 top-0 h-[440px] w-[560px] rounded-full opacity-55"
        style={{
          background:
            "radial-gradient(circle, color-mix(in oklab, var(--primary-glow) 42%, transparent) 0%, transparent 68%)",
        }}
      />
      <div
        className="wl-orb-b absolute -right-24 top-8 h-[460px] w-[620px] rounded-full opacity-50"
        style={{
          background:
            "radial-gradient(circle, oklch(0.72 0.16 215 / 38%) 0%, color-mix(in oklab, var(--primary) 18%, transparent) 42%, transparent 72%)",
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-64 opacity-45"
        style={{
          background:
            "radial-gradient(ellipse 65% 100% at 50% 100%, color-mix(in oklab, var(--primary) 26%, transparent), transparent 72%)",
        }}
      />

      {/* Lightweight GPU-composited flowing ribbon mesh */}
      <div
        ref={layerRef}
        className="absolute inset-0 transition-transform duration-300 ease-out"
        style={{
          transform: "translate3d(var(--wl-px, 0px), var(--wl-py, 0px), 0)",
        }}
      >
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="wl-ribbon-1" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.1" />
              <stop offset="18%" stopColor="#6366f1" stopOpacity="0.95" />
              <stop offset="42%" stopColor="#a855f7" stopOpacity="0.7" />
              <stop offset="68%" stopColor="#38bdf8" stopOpacity="0.9" />
              <stop offset="88%" stopColor="#2dd4bf" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.15" />
            </linearGradient>

            <linearGradient id="wl-ribbon-2" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#7c3aed" stopOpacity="0.15" />
              <stop offset="22%" stopColor="#c084fc" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.55" />
              <stop offset="78%" stopColor="#22d3ee" stopOpacity="0.92" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.15" />
            </linearGradient>

            <linearGradient id="wl-ribbon-3" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.1" />
              <stop offset="28%" stopColor="#38bdf8" stopOpacity="0.8" />
              <stop offset="56%" stopColor="#818cf8" stopOpacity="0.5" />
              <stop offset="84%" stopColor="#a855f7" stopOpacity="0.85" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.1" />
            </linearGradient>
          </defs>

          <g className="wl-wave-a" fill="none" stroke="url(#wl-ribbon-1)">
            {ribbons.primary.map((s) => (
              <path
                key={s.id}
                d={s.d}
                strokeWidth={s.width}
                strokeOpacity={s.opacity}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>

          <g className="wl-wave-b" fill="none" stroke="url(#wl-ribbon-2)">
            {ribbons.secondary.map((s) => (
              <path
                key={s.id}
                d={s.d}
                strokeWidth={s.width}
                strokeOpacity={s.opacity * 0.88}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>

          <g className="wl-wave-c" fill="none" stroke="url(#wl-ribbon-3)">
            {ribbons.accent.map((s) => (
              <path
                key={s.id}
                d={s.d}
                strokeWidth={s.width}
                strokeOpacity={s.opacity * 0.72}
                vectorEffect="non-scaling-stroke"
              />
            ))}
          </g>
        </svg>
      </div>

      {/* Subtle twinkling audio-dust points */}
      {SPARKLES.map((p, idx) => (
        <span
          key={idx}
          className="wl-sparkle absolute rounded-full bg-sky-200/80"
          style={{
            left: p.left,
            top: p.top,
            width: p.size,
            height: p.size,
            animationDelay: p.delay,
          }}
        />
      ))}

      {/* Subtle center vignette so white headline text stays effortlessly crisp */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 52% 58% at 50% 48%, rgba(7, 11, 20, 0.42) 0%, rgba(7, 11, 20, 0.14) 70%, transparent 100%)",
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-28 bg-linear-to-t from-background to-transparent" />
    </div>
  );
}
