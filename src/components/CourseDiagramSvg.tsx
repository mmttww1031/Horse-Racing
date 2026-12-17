import React, { useMemo } from 'react';
import { RacecourseSpec } from '../types/game';
import { getCourseProfile } from '../engine/courseProfile';

interface CourseDiagramSvgProps {
  course: RacecourseSpec;
  raceDistanceM?: number;
  variant?: 'dark' | 'light';
  compact?: boolean;
}

/**
 * 依據 3D 物理同一套數學模型繪製場地俯視平面形狀（含轉向、內外雙圈、假直路、急彎）及實時高低起伏剖面圖。
 */
export const CourseDiagramSvg: React.FC<CourseDiagramSvgProps> = ({
  course,
  raceDistanceM,
  variant = 'dark',
  compact = false,
}) => {
  const diagram = useMemo(() => {
    const profile = getCourseProfile(course);
    const pts = profile.points;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i < pts.length; i += 4) {
      if (pts[i].x < minX) minX = pts[i].x;
      if (pts[i].x > maxX) maxX = pts[i].x;
      if (pts[i].z < minZ) minZ = pts[i].z;
      if (pts[i].z > maxZ) maxZ = pts[i].z;
    }

    const pad = 42;
    const vbMinX = minX - pad;
    const vbMinZ = minZ - pad;
    const vbW = Math.max(10, maxX - minX + pad * 2);
    const vbH = Math.max(10, maxZ - minZ + pad * 2);

    const loopCoords: string[] = [];
    const companionCoords: string[] = [];
    const slopeSegments: { d: string; color: string }[] = [];

    const hasInnerCompanion = course.id === 'shatin_turf';
    const hasOuterCompanion = course.id === 'shatin_awt';
    const compOffset = hasInnerCompanion ? -24 : hasOuterCompanion ? 28 : 0;

    for (let i = 0; i < pts.length; i += 6) {
      const p = pts[i];
      loopCoords.push(`${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`);
      if (compOffset !== 0) {
        const cx = p.x + p.rx * compOffset;
        const cz = p.z + p.rz * compOffset;
        companionCoords.push(`${i === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${cz.toFixed(1)}`);
      }
      if (Math.abs(p.slope) > 0.014 || p.curvature > 0.0062) {
        const pNext = pts[(i + 6) % pts.length];
        const segColor =
          p.slope > 0.014
            ? '#E05A47'
            : p.slope < -0.014
            ? '#4BB584'
            : '#E5B24C';
        slopeSegments.push({
          d: `M ${p.x.toFixed(1)} ${p.z.toFixed(1)} L ${pNext.x.toFixed(1)} ${pNext.z.toFixed(1)}`,
          color: segColor,
        });
      }
    }

    const finSample = profile.sampleAtU(profile.finishU);
    const startU = raceDistanceM
      ? (((profile.finishU - raceDistanceM / course.circumferenceM) % 1) + 1) % 1
      : null;
    const startSample = startU !== null ? profile.sampleAtU(startU) : null;

    // Arrowhead halfway down home straight showing Left vs Right direction
    const arrowSample = profile.sampleAtU(profile.finishU * 0.48);
    const arrowAngle = (Math.atan2(arrowSample.fz, arrowSample.fx) * 180) / Math.PI;

    // Compute active route highlight & first corner distance if raceDistanceM is supplied
    let activeRoutePath = '';
    let firstCornerM: number | null = null;
    const elevPoints: { frac: number; y: number; slope: number }[] = [];

    if (raceDistanceM && startU !== null) {
      const steps = 64;
      const routeParts: string[] = [];
      for (let s = 0; s <= steps; s++) {
        const dM = (s / steps) * raceDistanceM;
        const u = profile.finishU - (raceDistanceM - dM) / course.circumferenceM;
        const sp = profile.sampleAtU(u);
        routeParts.push(`${s === 0 ? 'M' : 'L'} ${sp.x.toFixed(1)} ${sp.z.toFixed(1)}`);
        elevPoints.push({ frac: s / steps, y: sp.y, slope: sp.slope });
        if (firstCornerM === null && dM >= 25 && sp.curvature > 0.0044) {
          firstCornerM = Math.round(dM / 5) * 5;
        }
      }
      activeRoutePath = routeParts.join(' ');
    } else {
      // Full-loop elevation profile starting from home straight head (u=0 -> 1)
      const steps = 72;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const sp = profile.sampleAtU(u);
        elevPoints.push({ frac: u, y: sp.y, slope: sp.slope });
      }
    }

    // Build elevation sparkline SVG coordinates (viewBox 0 0 240 48)
    const eMin = Math.min(-0.8, profile.minElevM);
    const eMax = Math.max(1.2, profile.maxElevM);
    const eSpan = Math.max(2.0, eMax - eMin);
    const eCoords = elevPoints.map((pt) => {
      const sx = pt.frac * 240;
      const sy = 40 - ((pt.y - eMin) / eSpan) * 32;
      return { x: sx, y: sy, rawY: pt.y };
    });
    const elevLinePath = eCoords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const elevFillPath = `${elevLinePath} L 240 46 L 0 46 Z`;

    const elevRangeM = Number((profile.maxElevM - profile.minElevM).toFixed(1));
    const finFrac = raceDistanceM ? 1.0 : profile.finishU;
    const finSparkX = finFrac * 240;
    const finSparkY = 40 - ((finSample.y - eMin) / eSpan) * 32;

    return {
      viewBox: `${vbMinX.toFixed(1)} ${vbMinZ.toFixed(1)} ${vbW.toFixed(1)} ${vbH.toFixed(1)}`,
      strokeScale: vbW / 320,
      loopPath: loopCoords.join(' ') + ' Z',
      companionPath: companionCoords.length > 0 ? companionCoords.join(' ') + ' Z' : null,
      hasInnerCompanion,
      slopeSegments,
      activeRoutePath,
      finSample,
      startSample,
      arrowSample,
      arrowAngle,
      elevLinePath,
      elevFillPath,
      elevRangeM,
      minElevM: profile.minElevM,
      maxElevM: profile.maxElevM,
      finSparkX,
      finSparkY,
      firstCornerM,
      annotations: profile.annotations,
    };
  }, [course, raceDistanceM]);

  const isLight = variant === 'light';
  const trackBaseStroke = isLight
    ? course.surface === 'dirt'
      ? '#9E7347'
      : '#2A6B3B'
    : course.surface === 'dirt'
    ? '#B58350'
    : '#2F8A49';

  return (
    <div
      className={`rounded-md border ${
        isLight
          ? 'bg-[#E3DDD0] border-[#13251E]/15 text-[#13251E]'
          : 'bg-[#081C15]/80 border-[#C9A24B]/25 text-[#F5F2EA]'
      } p-2.5 space-y-2`}
    >
      {/* Top Row: Top-Down True Course Shape & Direction + Badges */}
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono-num">
        <span className={isLight ? 'text-[#2B4036] font-semibold' : 'text-[#DFBE72] font-semibold'}>
          {course.direction === 1 ? '右轉賽道 ↻' : '左轉賽道 ↺'} · 直路 {course.straightLengthM}m
        </span>
        <span className={isLight ? 'text-[#5A3A1E]' : 'text-[#B8C7BE]'}>
          {diagram.firstCornerM !== null && diagram.firstCornerM <= 260 ? (
            <span className="text-[#E05A47] font-bold">出閘 {diagram.firstCornerM}m 早入彎</span>
          ) : (
            <span>高低落差 {diagram.elevRangeM}m</span>
          )}
        </span>
      </div>

      <div className={compact ? 'h-24' : 'h-28'}>
        <svg viewBox={diagram.viewBox} className="w-full h-full overflow-visible">
          {/* Companion Track (Sha Tin Outer Turf or Inner Dirt) */}
          {diagram.companionPath && (
            <path
              d={diagram.companionPath}
              fill="none"
              stroke={diagram.hasInnerCompanion ? 'rgba(181,131,80,0.45)' : 'rgba(50,140,75,0.42)'}
              strokeWidth={9 * diagram.strokeScale}
            />
          )}

          {/* Main Course Outline */}
          <path
            d={diagram.loopPath}
            fill="none"
            stroke={trackBaseStroke}
            strokeOpacity={raceDistanceM ? 0.32 : 0.72}
            strokeWidth={13 * diagram.strokeScale}
            strokeLinejoin="round"
          />

          {/* Active Race Segment Highlight */}
          {diagram.activeRoutePath && (
            <path
              d={diagram.activeRoutePath}
              fill="none"
              stroke="#DFBE72"
              strokeWidth={11 * diagram.strokeScale}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Uphill / Downhill / Sharp-Bend Highlights */}
          {diagram.slopeSegments.map((seg, i) => (
            <path
              key={i}
              d={seg.d}
              fill="none"
              stroke={seg.color}
              strokeWidth={5.5 * diagram.strokeScale}
              strokeLinecap="round"
            />
          ))}

          {/* Running Direction Arrowhead */}
          <g
            transform={`translate(${diagram.arrowSample.x.toFixed(1)}, ${diagram.arrowSample.z.toFixed(1)}) rotate(${diagram.arrowAngle.toFixed(1)}) scale(${diagram.strokeScale})`}
          >
            <polygon points="14,0 -8,-8 -4,0 -8,8" fill="#FFFFFF" />
          </g>

          {/* Start Gate Marker (when distance specified) */}
          {diagram.startSample && (
            <g transform={`translate(${diagram.startSample.x.toFixed(1)}, ${diagram.startSample.z.toFixed(1)}) scale(${diagram.strokeScale})`}>
              <circle r="10" fill="#2E8B57" stroke="#FFFFFF" strokeWidth="3" />
            </g>
          )}

          {/* Finish Line Marker */}
          <g transform={`translate(${diagram.finSample.x.toFixed(1)}, ${diagram.finSample.z.toFixed(1)}) scale(${diagram.strokeScale})`}>
            <circle r="10" fill="#B8332A" stroke="#FFFFFF" strokeWidth="3" />
          </g>
        </svg>
      </div>

      {/* Bottom Row: Real-Time Elevation Profile Sparkline */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[9px] font-mono-num opacity-85">
          <span>
            {raceDistanceM ? '起點 → 終點高低剖面' : '全場一圈高低起伏'}
          </span>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-1.5 rounded-xs bg-[#E05A47] inline-block" /> 上斜
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-1.5 rounded-xs bg-[#4BB584] inline-block" /> 落斜
            </span>
          </div>
        </div>
        <svg viewBox="0 0 240 48" className="w-full h-9 rounded bg-black/15 overflow-hidden">
          <defs>
            <linearGradient id={`elevGrad-${course.id}-${raceDistanceM ?? 'loop'}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#DFBE72" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#2E8B57" stopOpacity="0.08" />
            </linearGradient>
          </defs>
          <path d={diagram.elevFillPath} fill={`url(#elevGrad-${course.id}-${raceDistanceM ?? 'loop'})`} />
          <path d={diagram.elevLinePath} fill="none" stroke="#DFBE72" strokeWidth="2.2" />
          <circle cx={diagram.finSparkX} cy={diagram.finSparkY} r="3.4" fill="#B8332A" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
        <div className="flex flex-wrap gap-1">
          {diagram.annotations.slice(0, 3).map((ann, idx) => (
            <span
              key={idx}
              className={`px-1.5 py-0.5 rounded text-[9px] font-medium ${
                ann.kind === 'uphill'
                  ? isLight
                    ? 'bg-[#B8332A]/15 text-[#8F1D2C]'
                    : 'bg-[#B8332A]/30 text-[#FF9B90]'
                  : ann.kind === 'downhill'
                  ? isLight
                    ? 'bg-[#0F5C3F]/15 text-[#0F5C3F]'
                    : 'bg-[#1F6B4E]/35 text-[#8CE3B3]'
                  : isLight
                  ? 'bg-[#996A12]/15 text-[#7A5209]'
                  : 'bg-[#C9A24B]/20 text-[#DFBE72]'
              }`}
            >
              {ann.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
