import type { Candle } from '../lib/pricing';

interface Props {
  candles: Candle[];
}

export default function CandleChart({ candles }: Props) {
  if (candles.length === 0) return null;

  const high = Math.max(...candles.map((c) => c.high));
  const low = Math.min(...candles.map((c) => c.low));
  const range = high - low || 1;
  const padding = range * 0.05;
  const top = high + padding;
  const bottom = low - padding;
  const span = top - bottom;

  const W = 100;
  const H = 100;
  const slot = W / candles.length;
  const bodyWidth = slot * 0.55;
  const y = (p: number) => ((top - p) / span) * H;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-56 sm:h-72">
      {[0.25, 0.5, 0.75].map((f) => (
        <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="#1a2332" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
      ))}
      {candles.map((c, i) => {
        const up = c.close >= c.open;
        const color = up ? '#34d399' : '#f87171';
        const cx = i * slot + slot / 2;
        const bodyTop = y(Math.max(c.open, c.close));
        const bodyBottom = y(Math.min(c.open, c.close));
        const bodyH = Math.max(bodyBottom - bodyTop, 0.8);
        return (
          <g key={i}>
            <line
              x1={cx}
              x2={cx}
              y1={y(c.high)}
              y2={y(c.low)}
              stroke={color}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
            <rect
              x={cx - bodyWidth / 2}
              y={bodyTop}
              width={bodyWidth}
              height={bodyH}
              fill={color}
            />
          </g>
        );
      })}
    </svg>
  );
}
