import React, { useState } from 'react';
import Lottie from 'react-lottie';
import { Globe } from 'lucide-react';
import animationData from '../assets/udoo-neo-shm.json';

const TOTAL_FRAMES = 160;
const RX_TIMES = [
  [8, 34], [18, 62], [28, 84], [38, 98], [48, 110], [58, 122], [68, 134], [113, 146],
];
const TX_TIMES = [
  [30, 56], [40, 78], [50, 96], [60, 112], [70, 124], [80, 136], [90, 146], [128, 152],
];

function countQueued(sched, frame) {
  const f = ((frame % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
  return sched.filter(([tl, td]) => f >= tl && f < td).length;
}

const STEPPER_KEYFRAMES = [
  [[0, 0], [28, 285], [60, 95], [96, 340], [130, 140], [160, 0]],
  [[0, 0], [32, 190], [68, 320], [100, 65], [134, 260], [160, 0]],
  [[0, 0], [24, 130], [58, 40], [92, 290], [128, 110], [160, 0]],
];

function interpAngle(pts, frame) {
  const f = ((frame % TOTAL_FRAMES) + TOTAL_FRAMES) % TOTAL_FRAMES;
  for (let i = 0; i < pts.length - 1; i++) {
    const [t0, a0] = pts[i];
    const [t1, a1] = pts[i + 1];
    if (f >= t0 && f <= t1) {
      const u = (f - t0) / (t1 - t0 || 1);
      return Math.round(a0 + (a1 - a0) * u);
    }
  }
  return 0;
}

export default function UdooNeoShmLottie() {
  const [angles, setAngles] = useState([0, 0, 0]);
  const [queued, setQueued] = useState([0, 0]);

  return (
    <div className="my-8 rounded-xl border border-slate-700/80 bg-slate-950 p-4 shadow-lg">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-300">
        <span className="rounded bg-blue-950/80 px-2 py-1 text-blue-300 border border-blue-700/50">
          Cortex-A9 · CNCjs Web UI (:8080) + grbl_bridge
        </span>
        <span className="rounded bg-emerald-950/80 px-2 py-1 text-emerald-300 border border-emerald-700/50">
          Uncached DDR @ 0x84700000 · 8 KB mmap (6,164 B struct)
        </span>
        <span className="rounded bg-orange-950/80 px-2 py-1 text-orange-300 border border-orange-700/50">
          Cortex-M4 · grblHAL → X/Y/Z Steppers
        </span>
      </div>

      <div className="relative mx-auto w-full max-w-[800px] overflow-hidden rounded-lg bg-slate-900/60">
        <Lottie
          options={{
            loop: true,
            autoplay: true,
            animationData,
            rendererSettings: {
              preserveAspectRatio: 'xMidYMid meet',
            },
          }}
          eventListeners={[
            {
              eventName: 'enterFrame',
              callback: (e) => {
                const f = e?.currentTime ?? 0;
                setAngles(STEPPER_KEYFRAMES.map((pts) => interpAngle(pts, f)));
                setQueued([countQueued(RX_TIMES, f), countQueued(TX_TIMES, f)]);
              },
            },
          ]}
        />
        <div className="pointer-events-none absolute inset-0 font-mono">
          {/* Top-left: CNCjs Browser URL bar with Globe icon */}
          <div className="absolute left-[16.75%] top-[2.8%] -translate-x-1/2 flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-sky-100 whitespace-nowrap">
            <Globe className="h-3.5 w-3.5 text-sky-400" />
            <span>cncjs</span>
          </div>
          {/* A9 Host label BELOW the A9 chip */}
          <div className="absolute left-[14.25%] top-[78%] -translate-x-1/2 text-center text-blue-200">
            <div className="text-xs sm:text-sm font-bold">Cortex-A9</div>
            <div className="text-[11px] sm:text-xs text-blue-300/90 whitespace-nowrap">Node.js → grbl_bridge</div>
            <div className="text-[10px] sm:text-[11px] text-sky-400/90">__sync_synchronize()</div>
          </div>

          {/* Center: Shared Memory Window */}
          <div className="absolute left-1/2 top-[13.5%] -translate-x-1/2 text-[11px] sm:text-xs font-bold tracking-wide text-emerald-300 whitespace-nowrap">
            MAGIC: 0x4752424C (&quot;GRBL&quot;)
          </div>
          <div className="absolute left-1/2 top-[45%] -translate-x-1/2 text-[11px] sm:text-xs font-semibold text-blue-300 whitespace-nowrap">
            rx_buf[2048] · {queued[0]}/8 ({queued[0] * 256} / 2,048 B) →
          </div>
          <div className="absolute left-1/2 top-[72.5%] -translate-x-1/2 text-[11px] sm:text-xs font-semibold text-orange-300 whitespace-nowrap">
            ← tx_buf[4096] · {queued[1]}/8 ({queued[1] * 512} / 4,096 B)
          </div>
          <div className="absolute left-1/2 top-[91%] -translate-x-1/2 text-[10px] sm:text-xs text-emerald-400/90 whitespace-nowrap">
            20 B Header + 2,048 B RX + 4,096 B TX = 6,164 B
          </div>

          {/* Right: M4 Real-Time label ABOVE the M4 chip */}
          <div className="absolute left-[85.75%] top-[12%] -translate-x-1/2 text-center text-orange-200">
            <div className="text-xs sm:text-sm font-bold">Cortex-M4</div>
            <div className="text-[11px] sm:text-xs text-orange-300/90 whitespace-nowrap">Bare-Metal grblHAL</div>
            <div className="text-[10px] sm:text-[11px] text-amber-400/90">__DMB() + EPIT1/2</div>
          </div>

          {/* 3 Motor Angle Labels directly under X (628), Y (686), Z (744) */}
          <div className="absolute left-[78.5%] top-[91.5%] -translate-x-1/2 text-[11px] sm:text-xs font-bold text-amber-200 whitespace-nowrap">
            X {angles[0]}°
          </div>
          <div className="absolute left-[85.75%] top-[91.5%] -translate-x-1/2 text-[11px] sm:text-xs font-bold text-amber-200 whitespace-nowrap">
            Y {angles[1]}°
          </div>
          <div className="absolute left-[93%] top-[91.5%] -translate-x-1/2 text-[11px] sm:text-xs font-bold text-amber-200 whitespace-nowrap">
            Z {angles[2]}°
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-400">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-blue-400" />
          CNCjs 3D Web UI → A9 → M4 (<code>?</code>, <code>$LED=1</code>, G-code)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full bg-orange-400" />
          M4 → A9 replies &amp; X/Y/Z STEP pulses
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-400" />
          Consumer RD pointer &amp; barrier gates
        </span>
      </div>
    </div>
  );
}
