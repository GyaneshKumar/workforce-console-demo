import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Cog, Globe, Maximize2, User, ZoomIn, ZoomOut } from 'lucide-react';
import {
  isS2POngoingStep,
  S2P_ONGOING_HEADING,
  S2PStage,
  S2PStep,
  s2pWholeMapEdges,
  StepRunPhase,
} from '../../data/s2pFlowData';
import { StepBoxCard } from './StepBoxCard';
import { pluralize } from '../../utils/format';

interface WholeMapCanvasProps {
  stages: S2PStage[];
  showWorkings: boolean;
  stepPhases: Record<string, StepRunPhase>;
  selectedStepId: string | null;
  inactiveLabel?: string;
  markAllNonLiveInactive?: boolean;
  onSelectStep: (step: S2PStep) => void;
}

interface NodePos {
  step: S2PStep;
  x: number;
  y: number;
}

interface BandRect {
  stageIndex: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  bg: string;
}

interface OngoingHeading {
  stageIndex: number;
  x: number;
  y: number;
  w: number;
}

/** Lowest zoom, low enough that Fit shows all six stages at 1024 wide (R4 QA). */
const MIN_SCALE = 0.2;
const MAX_SCALE = 1.5;

/** Rows a stage needs: its path steps in rows of four, then its ongoing steps on rows of their own. */
function stageRows(st: S2PStage): number {
  const path = st.steps.filter((s) => !isS2POngoingStep(s.id)).length;
  const ongoing = st.steps.length - path;
  return Math.max(1, Math.ceil(path / 4)) + Math.ceil(ongoing / 4);
}

export const WholeMapCanvas: React.FC<WholeMapCanvasProps> = ({
  stages,
  showWorkings,
  stepPhases,
  selectedStepId,
  inactiveLabel = 'Not onboarded',
  markAllNonLiveInactive = false,
  onSelectStep,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredStepId, setHoveredStepId] = useState<string | null>(null);
  const [scale, setScale] = useState<number>(0.56);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 18, y: 18 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const BOX_W = 204;
  const BOX_H = showWorkings ? 228 : 206;
  const GAP_X = 68;
  const ROW_GAP = 68;
  const BAND_PAD_X = 20;
  // Room between the stage title and the boxes for the labels of side-by-side arrows.
  const BAND_PAD_TOP = 66;
  /** Side-by-side arrows run this far below the box tops; their labels sit just above the boxes. */
  const SIDE_EDGE_Y = 28;
  const BAND_PAD_BOTTOM = 24;
  const BAND_GAP = 28;

  // Dynamic two-tier placement from `stages` so builder edits appear automatically
  const layout = useMemo(() => {
    const stepPositions: Record<string, { x: number; y: number }> = {};
    const bands: BandRect[] = [];
    const nodes: NodePos[] = [];
    const ongoingHeadings: OngoingHeading[] = [];

    // Path steps in rows of four; ongoing steps (13.1) on a row of their own under a heading.
    const placeSteps = (st: S2PStage, bandX: number, bandY: number, bandW: number) => {
      const path = st.steps.filter((s) => !isS2POngoingStep(s.id));
      const ongoing = st.steps.filter((s) => isS2POngoingStep(s.id));
      const place = (step: S2PStep, idx: number, rowOffset: number) => {
        const r = rowOffset + Math.floor(idx / 4);
        const c = idx % 4;
        const x = bandX + BAND_PAD_X + c * (BOX_W + GAP_X);
        const y = bandY + BAND_PAD_TOP + r * (BOX_H + ROW_GAP);
        stepPositions[step.id] = { x, y };
        nodes.push({ step, x, y });
      };
      path.forEach((step, idx) => place(step, idx, 0));
      if (ongoing.length > 0) {
        const rowOffset = path.length > 0 ? Math.ceil(path.length / 4) : 0;
        ongoing.forEach((step, idx) => place(step, idx, rowOffset));
        ongoingHeadings.push({
          stageIndex: st.index,
          x: bandX + BAND_PAD_X,
          y: bandY + BAND_PAD_TOP + rowOffset * (BOX_H + ROW_GAP) - 34,
          w: bandW - BAND_PAD_X * 2,
        });
      }
    };

    const maxColsPerStage = (st: S2PStage) =>
      st.steps.length > 4 ? 4 : Math.max(1, st.steps.length);

    // Tier 1: Stages 1 & 2
    let cursorX = 24;
    let tier1MaxRows = 1;
    stages.slice(0, 2).forEach((st) => {
      tier1MaxRows = Math.max(tier1MaxRows, stageRows(st));
    });
    const tier1H =
      BAND_PAD_TOP + tier1MaxRows * BOX_H + Math.max(0, tier1MaxRows - 1) * ROW_GAP + BAND_PAD_BOTTOM;

    stages.slice(0, 2).forEach((st) => {
      const cols = maxColsPerStage(st);
      const bandW = cols * BOX_W + Math.max(0, cols - 1) * GAP_X + BAND_PAD_X * 2;
      bands.push({
        stageIndex: st.index,
        name: st.name,
        x: cursorX,
        y: 24,
        w: bandW,
        h: tier1H,
        bg: st.index % 2 === 1 ? 'var(--wc-band-white)' : 'var(--wc-band-grey)',
      });
      placeSteps(st, cursorX, 24, bandW);
      cursorX += bandW + BAND_GAP;
    });

    const tier1Right = cursorX;
    const tier2Y = 24 + tier1H + 58;
    let tier2MaxRows = 1;
    stages.slice(2).forEach((st) => {
      tier2MaxRows = Math.max(tier2MaxRows, stageRows(st));
    });
    const tier2H =
      BAND_PAD_TOP + tier2MaxRows * BOX_H + Math.max(0, tier2MaxRows - 1) * ROW_GAP + BAND_PAD_BOTTOM + 24;

    cursorX = 24;
    stages.slice(2).forEach((st) => {
      const cols = maxColsPerStage(st);
      const bandW = cols * BOX_W + Math.max(0, cols - 1) * GAP_X + BAND_PAD_X * 2;
      bands.push({
        stageIndex: st.index,
        name: st.name,
        x: cursorX,
        y: tier2Y,
        w: bandW,
        h: tier2H,
        bg: st.index % 2 === 1 ? 'var(--wc-band-white)' : 'var(--wc-band-grey)',
      });
      placeSteps(st, cursorX, tier2Y, bandW);
      cursorX += bandW + BAND_GAP;
    });

    const worldW = Math.max(tier1Right, cursorX) + 24;
    const worldH = tier2Y + tier2H + 40;

    // Arrows from the data (analyst answers 13.1): main path, stage 2 branch, back arrows.
    const edges = s2pWholeMapEdges(stages).map((e) => ({ ...e, dashed: e.kind === 'back' }));

    return { stepPositions, bands, nodes, ongoingHeadings, edges, worldW, worldH, tier2Y };
  }, [stages, BOX_H]);

  const computeFit = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const fitScaleX = (rect.width - 32) / layout.worldW;
    const fitScaleY = (rect.height - 32) / layout.worldH;
    const nextScale = Math.max(MIN_SCALE, Math.min(1.0, Math.min(fitScaleX, fitScaleY)));
    const scaledW = layout.worldW * nextScale;
    const scaledH = layout.worldH * nextScale;
    setScale(Number(nextScale.toFixed(2)));
    setPan({
      x: Math.max(12, Math.round((rect.width - scaledW) / 2)),
      y: Math.max(12, Math.round((rect.height - scaledH) / 2)),
    });
  }, [layout.worldW, layout.worldH]);

  useEffect(() => {
    computeFit();
    window.addEventListener('resize', computeFit);
    return () => window.removeEventListener('resize', computeFit);
  }, [computeFit]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.07 : 0.07;
    setScale((prev) => Number(Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev + delta)).toFixed(2)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setPan({
      x: dragStartRef.current.panX + dx,
      y: dragStartRef.current.panY + dy,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
  };

  return (
    <section className="wc-card p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[15px] font-medium">
          Whole map: all {pluralize(stages.length, 'stage')} and {pluralize(layout.nodes.length, 'step')} (drag to pan, scroll to zoom)
        </div>
        <div className="flex flex-wrap items-center gap-4 text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3.5 h-3.5 rounded-[4px]"
              style={{ backgroundColor: 'var(--wc-card)', border: '2px solid var(--wc-navy)' }}
            />
            <Bot size={15} />
            <span>Digital employee</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3.5 h-3.5 rounded-[4px]"
              style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-navy)' }}
            />
            <User size={15} />
            <span>Person</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3.5 h-3.5 rounded-[4px]"
              style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-border-strong)' }}
            />
            <Cog size={15} />
            <span>System job</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3.5 h-3.5 rounded-[4px]"
              style={{ backgroundColor: 'var(--wc-card)', border: '1.5px dashed var(--wc-border-dashed)' }}
            />
            <Globe size={15} />
            <span>External</span>
          </span>
        </div>
      </div>

      {/* Interactive Pan & Zoom Viewport */}
      <div
        ref={containerRef}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className={`relative w-full h-[580px] overflow-hidden wc-control ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
        style={{
          backgroundColor: 'var(--wc-card)',
          border: '1px solid var(--wc-border)',
          touchAction: 'none',
        }}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
            transformOrigin: '0 0',
            width: `${layout.worldW}px`,
            height: `${layout.worldH}px`,
            position: 'relative',
          }}
        >
          {/* Alternating Stage Bands at 40% strength */}
          {layout.bands.map((b) => (
            <div
              key={b.stageIndex}
              style={{
                position: 'absolute',
                left: `${b.x}px`,
                top: `${b.y}px`,
                width: `${b.w}px`,
                height: `${b.h}px`,
                backgroundColor: b.bg,
                border: '1px solid var(--wc-border)',
                borderRadius: '18px',
              }}
            >
              <div
                className="px-4 pt-2.5 font-display text-[20px] font-medium"
                style={{ color: 'var(--wc-navy)' }}
              >
                Stage {b.stageIndex} · {b.name}
              </div>
            </div>
          ))}

          {/* Ongoing upkeep steps (13.1): a separate pair, no arrows in or out */}
          {layout.ongoingHeadings.map((h) => (
            <div
              key={`ongoing-${h.stageIndex}`}
              className="text-[15px] font-medium pt-1.5"
              style={{
                position: 'absolute',
                left: `${h.x}px`,
                top: `${h.y}px`,
                width: `${h.w}px`,
                color: 'var(--wc-navy-muted)',
                borderTop: '1px solid var(--wc-border)',
              }}
            >
              {S2P_ONGOING_HEADING}
            </div>
          ))}

          {/* Orthogonal Connectors SVG */}
          <svg
            width={layout.worldW}
            height={layout.worldH}
            viewBox={`0 0 ${layout.worldW} ${layout.worldH}`}
            className="absolute inset-0 pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <marker
                id="wm-arrow-def"
                markerWidth="8"
                markerHeight="8"
                refX="7"
                refY="4"
                orient="auto"
              >
                <path d="M0,1 L7,4 L0,7 Z" fill="var(--wc-edge)" />
              </marker>
              <marker
                id="wm-arrow-hi"
                markerWidth="9"
                markerHeight="9"
                refX="8"
                refY="4.5"
                orient="auto"
              >
                <path d="M0,1 L8,4.5 L0,8 Z" fill="var(--wc-ink)" />
              </marker>
            </defs>

            {layout.edges.map((edge, idx) => {
              const pFrom = layout.stepPositions[edge.from];
              const pTo = layout.stepPositions[edge.to];
              if (!pFrom || !pTo) return null;

              const highlighted =
                hoveredStepId !== null &&
                (hoveredStepId === edge.from || hoveredStepId === edge.to);

              let pathD = '';
              let labelX = 0;
              let labelY = 0;

              if (edge.dashed) {
                const sx = pFrom.x + BOX_W * 0.62;
                const sy = pFrom.y + BOX_H;
                const tx = pTo.x + BOX_W * 0.38;
                const ty = pTo.y + BOX_H;
                const laneY = sy + 20;
                pathD = `M ${sx} ${sy} L ${sx} ${laneY} L ${tx} ${laneY} L ${tx} ${ty + 5}`;
                labelX = (sx + tx) / 2;
                labelY = laneY - 5;
              } else if (Math.abs(pFrom.y - pTo.y) < 10 && pTo.x > pFrom.x) {
                // The gap between boxes is narrower than most labels, so the label sits above the
                // box tops, centred on the gap, where nothing covers it.
                const sx = pFrom.x + BOX_W;
                const sy = pFrom.y + SIDE_EDGE_Y;
                const tx = pTo.x - 4;
                const ty = pTo.y + SIDE_EDGE_Y;
                const midX = (sx + tx) / 2;
                pathD = `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ty} L ${tx} ${ty}`;
                labelX = midX;
                labelY = Math.min(pFrom.y, pTo.y) - 8;
              } else if (pTo.y >= layout.tier2Y && pFrom.y < layout.tier2Y) {
                // Down from tier 1 into Order (13.1): main path and branch rejoin use separate lanes.
                const isMain = edge.kind === 'main';
                const sx = pFrom.x + BOX_W * 0.5;
                const sy = pFrom.y + BOX_H;
                const tx = pTo.x + BOX_W * (isMain ? 0.35 : 0.65);
                const ty = pTo.y - 4;
                const midY = layout.tier2Y - (isMain ? 40 : 18);
                pathD = `M ${sx} ${sy} L ${sx} ${midY} L ${tx} ${midY} L ${tx} ${ty}`;
                labelX = (sx + tx) / 2;
                labelY = midY - 6;
              } else {
                const sx = pFrom.x + BOX_W * 0.5;
                const sy = pFrom.y + BOX_H;
                const tx = pTo.x + BOX_W * 0.5;
                const ty = pTo.y - 4;
                const midY = sy + 40;
                pathD = `M ${sx} ${sy} L ${sx} ${midY} L ${tx} ${midY} L ${tx} ${ty}`;
                labelX = (sx + tx) / 2;
                labelY = midY - 6;
              }

              return (
                <g key={`${edge.from}-${edge.to}-${idx}`}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke={highlighted ? 'var(--wc-ink)' : 'var(--wc-edge)'}
                    strokeWidth={highlighted ? 2.4 : 1.5}
                    strokeDasharray={edge.dashed ? '6 5' : undefined}
                    markerEnd={highlighted ? 'url(#wm-arrow-hi)' : 'url(#wm-arrow-def)'}
                  />
                  {edge.label && (
                    <text
                      x={labelX}
                      y={labelY}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight={highlighted ? '700' : '500'}
                      fill="var(--wc-ink)"
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* All Step Boxes */}
          {layout.nodes.map(({ step, x, y }) => (
            <div
              key={step.id}
              style={{
                position: 'absolute',
                left: `${x}px`,
                top: `${y}px`,
                width: `${BOX_W}px`,
                height: `${BOX_H}px`,
              }}
            >
              <StepBoxCard
                step={step}
                phase={stepPhases[step.id] ?? 'idle'}
                showWorkings={showWorkings}
                isSelected={selectedStepId === step.id}
                isHovered={hoveredStepId === step.id}
                compact
                inactiveLabel={inactiveLabel}
                markAllNonLiveInactive={markAllNonLiveInactive}
                onSelect={onSelectStep}
                onHoverChange={setHoveredStepId}
              />
            </div>
          ))}
        </div>

        {/* Zoom in, Zoom out, and Fit buttons at lower left (neutral outline controls) */}
        <div
          className="absolute left-3.5 bottom-3.5 flex items-center gap-1.5 p-1.5 wc-control"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-border)',
            boxShadow: 'var(--wc-shadow-card)',
          }}
        >
          <button
            type="button"
            onClick={() => setScale((s) => Number(Math.min(MAX_SCALE, s + 0.15).toFixed(2)))}
            aria-label="Zoom in"
            className="p-2 wc-btn-outline cursor-pointer"
          >
            <ZoomIn size={18} />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Number(Math.max(MIN_SCALE, s - 0.15).toFixed(2)))}
            aria-label="Zoom out"
            className="p-2 wc-btn-outline cursor-pointer"
          >
            <ZoomOut size={18} />
          </button>
          <button
            type="button"
            onClick={computeFit}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer"
          >
            <Maximize2 size={16} />
            <span>Fit</span>
          </button>
          <span
            className="px-2 text-[13px] font-medium tabular-nums"
            style={{ color: 'var(--wc-navy-muted)' }}
          >
            {Math.round(scale * 100)}%
          </span>
        </div>
      </div>
    </section>
  );
};
