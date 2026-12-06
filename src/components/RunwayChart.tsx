import { useId, useState } from 'react';
import type { RunwayPoint } from '../types';
import { dateLabel, money, signedMoney } from '../utils';

interface RunwayChartProps {
  points: RunwayPoint[];
  comparePoints?: RunwayPoint[];
  today: string;
  label?: string;
}

export default function RunwayChart({
  points,
  comparePoints,
  today,
  label = 'Cashflow runway until payday',
}: RunwayChartProps) {
  const id = useId().replace(/:/g, '');
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (!points.length) return null;

  const width = 680;
  const height = 216;
  const pad = { top: 18, right: 16, bottom: 30, left: 12 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allValues = [
    0,
    ...points.map((p) => p.paise),
    ...(comparePoints ? comparePoints.map((p) => p.paise) : []),
  ];
  const minVal = Math.min(0, ...allValues);
  const maxVal = Math.max(100_00, ...allValues);
  const spanVal = Math.max(1, maxVal - minVal);

  const xAt = (idx: number, total: number) =>
    total <= 1 ? pad.left + plotW / 2 : pad.left + (idx / (total - 1)) * plotW;
  const yAt = (paise: number) => pad.top + ((maxVal - paise) / spanVal) * plotH;
  const zeroY = yAt(0);

  const buildPath = (series: RunwayPoint[]) =>
    series
      .map((pt, i) => `${i === 0 ? 'M' : 'L'}${xAt(i, series.length).toFixed(1)},${yAt(pt.paise).toFixed(1)}`)
      .join(' ');

  const actualPoints = points.filter((p) => !p.projected);
  const todayIdx = Math.max(0, points.findIndex((p) => p.date === today));
  const projectedSlice = points.slice(todayIdx);

  const fullPath = buildPath(points);
  const actualPath = actualPoints.length > 1 ? buildPath(actualPoints) : '';
  const projectedPath = projectedSlice.length > 1 ? buildPath(projectedSlice) : '';
  const comparePath = comparePoints && comparePoints.length > 1 ? buildPath(comparePoints) : '';

  const areaPath =
    points.length > 1
      ? `${fullPath} L${xAt(points.length - 1, points.length).toFixed(1)},${zeroY.toFixed(1)} L${xAt(0, points.length).toFixed(1)},${zeroY.toFixed(1)} Z`
      : '';

  const shownIdx = activeIndex ?? todayIdx;
  const shown = points[Math.min(shownIdx, points.length - 1)];
  const compareShown = comparePoints?.[Math.min(shownIdx, (comparePoints?.length ?? 1) - 1)];
  const deficit = shown.paise < 0;

  return (
    <div className="runway-chart-card">
      <div className="runway-chart-head">
        <div>
          <span className="runway-chart-date">
            {shown.date === today ? 'Today · ' : shown.projected ? 'Projected · ' : 'Actual · '}
            {dateLabel(shown.date, { day: 'numeric', month: 'short' })}
          </span>
          <strong className={deficit ? 'runway-chart-val deficit' : 'runway-chart-val'}>
            {signedMoney(shown.paise)}
            <span> flexible</span>
          </strong>
        </div>
        {compareShown && (
          <div className="runway-compare-readout">
            <span>If you go</span>
            <strong className={compareShown.paise < 0 ? 'deficit' : ''}>
              {signedMoney(compareShown.paise)}
            </strong>
          </div>
        )}
      </div>

      <svg
        className="runway-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        onMouseLeave={() => setActiveIndex(null)}
      >
        <defs>
          <linearGradient id={`fill-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--mint-bright)" stopOpacity="0.2" />
            <stop offset="100%" stopColor="var(--mint-bright)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Subtle horizontal reference lines */}
        <line x1={pad.left} y1={pad.top} x2={width - pad.right} y2={pad.top} className="runway-grid" />
        <line
          x1={pad.left}
          y1={pad.top + plotH / 2}
          x2={width - pad.right}
          y2={pad.top + plotH / 2}
          className="runway-grid"
        />
        <line x1={pad.left} y1={zeroY} x2={width - pad.right} y2={zeroY} className="runway-zero" />

        {areaPath && <path d={areaPath} fill={`url(#fill-${id})`} />}

        {/* Main runway curves */}
        {actualPath && (
          <path
            d={actualPath}
            fill="none"
            className={comparePoints ? 'runway-line baseline' : 'runway-line actual'}
          />
        )}
        {projectedPath && (
          <path
            d={projectedPath}
            fill="none"
            className={comparePoints ? 'runway-line baseline projected' : 'runway-line projected'}
          />
        )}
        {!actualPath && !projectedPath && points.length === 1 && (
          <circle cx={xAt(0, 1)} cy={yAt(points[0].paise)} r={5} className="runway-dot" />
        )}

        {/* Comparison curve ("If you buy") */}
        {comparePath && <path d={comparePath} fill="none" className="runway-line compare" />}

        {/* Active / Today vertical indicator */}
        <line
          x1={xAt(shownIdx, points.length)}
          y1={pad.top}
          x2={xAt(shownIdx, points.length)}
          y2={height - pad.bottom}
          className="runway-cursor"
        />
        <circle
          cx={xAt(shownIdx, points.length)}
          cy={yAt(shown.paise)}
          r={4.5}
          className={comparePoints ? 'runway-dot baseline' : 'runway-dot'}
        />
        {compareShown && (
          <circle
            cx={xAt(shownIdx, points.length)}
            cy={yAt(compareShown.paise)}
            r={4.5}
            className="runway-dot compare"
          />
        )}

        {/* Axis endpoints */}
        <text x={pad.left} y={height - 8} className="runway-axis">
          {dateLabel(points[0].date)}
        </text>
        <text x={width - pad.right} y={height - 8} textAnchor="end" className="runway-axis">
          {dateLabel(points[points.length - 1].date)}
        </text>
        <text x={pad.left} y={Math.max(pad.top + 12, zeroY - 6)} className="runway-axis-zero">
          {money(0)} floor
        </text>

        {/* Pointer scrubber columns */}
        {points.map((pt, idx) => {
          const stepW = plotW / Math.max(1, points.length);
          const cx = xAt(idx, points.length);
          return (
            <rect
              key={pt.date}
              x={Math.max(pad.left, cx - stepW / 2)}
              y={pad.top}
              width={Math.max(8, stepW)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setActiveIndex(idx)}
              onClick={() => setActiveIndex(idx)}
            />
          );
        })}
      </svg>
    </div>
  );
}
