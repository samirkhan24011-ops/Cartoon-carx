import type { CityLayout } from '../game/types';

interface MinimapProps {
  layout: CityLayout | null;
  x: number;
  z: number;
  headingRad: number;
}

export function Minimap({ layout, x, z, headingRad }: MinimapProps) {
  if (!layout) return null;

  const size = 124;
  const bound = layout.worldBound;
  const toMap = (val: number) => ((val + bound) / (bound * 2)) * size;
  const scaleLen = (len: number) => (len / (bound * 2)) * size;

  const px = toMap(x);
  const pz = toMap(z);
  const rotDeg = (-headingRad * 180) / Math.PI;

  const roadW = Math.max(2.5, scaleLen(layout.roadWidth));
  const ringW = Math.max(2, scaleLen(layout.ringWidth));
  const ringMin = toMap(-layout.ringOffset);
  const ringMax = toMap(layout.ringOffset);

  const outerW = Math.max(2.2, scaleLen(layout.outerRingWidth));
  const outerMin = toMap(-layout.outerRingOffset);
  const outerMax = toMap(layout.outerRingOffset);

  return (
    <div
      className="relative overflow-hidden rounded-lg border border-white/15"
      style={{
        width: size,
        height: size,
        backgroundColor: 'rgba(10, 18, 26, 0.84)',
      }}
      aria-label="City radar minimap"
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        {/* City blocks across downtown, midtown, and outer sectors */}
        <g fill="rgba(148, 163, 184, 0.25)">
          {layout.minimapBuildings.map((b, i) => (
            <rect
              key={i}
              x={toMap(b.x - b.w / 2)}
              y={toMap(b.z - b.d / 2)}
              width={scaleLen(b.w)}
              height={scaleLen(b.d)}
              rx={0.4}
            />
          ))}
        </g>

        {/* Outer expressway ring loop */}
        <rect
          x={outerMin - outerW / 2}
          y={outerMin - outerW / 2}
          width={outerW}
          height={outerMax - outerMin + outerW}
          fill="rgba(226, 232, 240, 0.17)"
        />
        <rect
          x={outerMax - outerW / 2}
          y={outerMin - outerW / 2}
          width={outerW}
          height={outerMax - outerMin + outerW}
          fill="rgba(226, 232, 240, 0.17)"
        />
        <rect
          x={outerMin - outerW / 2}
          y={outerMin - outerW / 2}
          width={outerMax - outerMin + outerW}
          height={outerW}
          fill="rgba(226, 232, 240, 0.17)"
        />
        <rect
          x={outerMin - outerW / 2}
          y={outerMax - outerW / 2}
          width={outerMax - outerMin + outerW}
          height={outerW}
          fill="rgba(226, 232, 240, 0.17)"
        />

        {/* Inner downtown ring loop */}
        <rect
          x={ringMin - ringW / 2}
          y={ringMin - ringW / 2}
          width={ringW}
          height={ringMax - ringMin + ringW}
          fill="rgba(226, 232, 240, 0.2)"
        />
        <rect
          x={ringMax - ringW / 2}
          y={ringMin - ringW / 2}
          width={ringW}
          height={ringMax - ringMin + ringW}
          fill="rgba(226, 232, 240, 0.2)"
        />
        <rect
          x={ringMin - ringW / 2}
          y={ringMin - ringW / 2}
          width={ringMax - ringMin + ringW}
          height={ringW}
          fill="rgba(226, 232, 240, 0.2)"
        />
        <rect
          x={ringMin - ringW / 2}
          y={ringMax - ringW / 2}
          width={ringMax - ringMin + ringW}
          height={ringW}
          fill="rgba(226, 232, 240, 0.2)"
        />

        {/* Main crossing grand boulevards */}
        <rect x={size / 2 - roadW / 2} y={0} width={roadW} height={size} fill="rgba(226, 232, 240, 0.26)" />
        <rect x={0} y={size / 2 - roadW / 2} width={size} height={roadW} fill="rgba(226, 232, 240, 0.26)" />

        {/* Player heading chevron */}
        <g transform={`translate(${px}, ${pz}) rotate(${rotDeg})`}>
          <polygon points="0,-6 4.5,4.5 0,2.2 -4.5,4.5" fill="#38bdf8" stroke="#0b1520" strokeWidth="1" />
        </g>
      </svg>
      <span className="pointer-events-none absolute top-1 left-1.5 font-display text-[9px] font-semibold tracking-wider text-slate-300/80">
        N
      </span>
    </div>
  );
}
