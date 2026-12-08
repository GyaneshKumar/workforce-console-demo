import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Cog, Globe, User } from 'lucide-react';
import { S2PStage, S2PStep, StepRunPhase } from '../../data/s2pFlowData';
import { StepBoxCard } from './StepBoxCard';

interface ByStageDiagramProps {
  stage: S2PStage;
  showWorkings: boolean;
  stepPhases: Record<string, StepRunPhase>;
  selectedStepId: string | null;
  inactiveLabel?: string;
  markAllNonLiveInactive?: boolean;
  inactiveStageHeading?: string;
  inactiveStageAllLiveText?: string;
  enableS2PTourAnchors?: boolean;
  enableTCTourAnchors?: boolean;
  tourTargetId?: string;
  onSelectStep: (step: S2PStep) => void;
}

export const ByStageDiagram: React.FC<ByStageDiagramProps> = ({
  stage,
  showWorkings,
  stepPhases,
  selectedStepId,
  inactiveLabel = 'Not onboarded',
  markAllNonLiveInactive = false,
  inactiveStageHeading = 'Not onboarded yet in this stage:',
  inactiveStageAllLiveText = 'All digital employee steps in this stage are live.',
  enableS2PTourAnchors = true,
  enableTCTourAnchors = false,
  tourTargetId,
  onSelectStep,
}) => {
  const [hoveredStepId, setHoveredStepId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [canScrollRight, setCanScrollRight] = useState<boolean>(false);

  const steps = stage.steps;
  const count = steps.length;

  // Natural-size layout geometry — never shrunk below 13px text
  const BOX_W = count >= 5 ? 216 : 244;
  const GAP_X = count >= 5 ? 128 : 144;
  const PAD_X = 28;
  const TOP_Y = 48;
  const BOX_H = showWorkings ? 252 : 174;
  const BACK_TRACK_START = TOP_Y + BOX_H + 34;
  const BACK_LANE_H = 38;
  const totalBackTracks = stage.backArrows.length;
  const SVG_W = Math.max(820, PAD_X * 2 + count * BOX_W + Math.max(0, count - 1) * GAP_X);
  const SVG_H = BACK_TRACK_START + Math.max(1, totalBackTracks) * BACK_LANE_H + 22;

  const updateScrollCue = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const hasOverflow = el.scrollWidth > el.clientWidth + 2;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    setCanScrollRight(hasOverflow && !atEnd);
  }, []);

  useEffect(() => {
    updateScrollCue();
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => updateScrollCue());
    ro.observe(el);
    window.addEventListener('resize', updateScrollCue);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateScrollCue);
    };
  }, [updateScrollCue, SVG_W, stage.index]);

  useEffect(() => {
    if (!tourTargetId) return;
    const container = scrollRef.current;
    if (!container) return;
    const el = container.querySelector(`[data-tour="${tourTargetId}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [tourTargetId, stage.index]);

  const getBoxX = (idx: number) => PAD_X + idx * (BOX_W + GAP_X);

  const notOnboardedDigitalSteps = markAllNonLiveInactive
    ? steps.filter((st) => !st.live)
    : steps.filter((st) => st.actorKind === 'digital' && !st.live);

  const isArrowHighlighted = (fromId: string, toId: string) =>
    hoveredStepId !== null && (hoveredStepId === fromId || hoveredStepId === toId);

  return (
    <section className="wc-card p-6 space-y-5">
      {/* Header: Stage title + 4-item Legend top right */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-display text-[20px] font-medium leading-tight">
          Stage {stage.index} - {stage.name}
        </h2>

        <div
          className="flex flex-wrap items-center gap-4 text-[13px] font-medium"
          style={{ color: 'var(--wc-navy-muted)' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 h-4 rounded-[4px]"
              style={{ backgroundColor: 'var(--wc-card)', border: '2px solid var(--wc-navy)' }}
            />
            <Bot size={15} />
            <span>Digital employee</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 h-4 rounded-[4px]"
              style={{ backgroundColor: 'var(--wc-card)', border: '1px solid var(--wc-navy)' }}
            />
            <User size={15} />
            <span>Person</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 h-4 rounded-[4px]"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1px solid var(--wc-border-strong)',
              }}
            />
            <Cog size={15} />
            <span>System job</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-4 h-4 rounded-[4px]"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1.5px dashed var(--wc-border-dashed)',
              }}
            />
            <Globe size={15} />
            <span>External</span>
          </span>
        </div>
      </div>

      {/* Edge stage hand-off chips */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {stage.incomingChip && (
            <span
              className="inline-block px-3.5 py-1.5 text-[13px] font-medium wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1.5px dashed var(--wc-border-dashed)',
                color: 'var(--wc-navy-muted)',
              }}
            >
              {stage.incomingChip}
            </span>
          )}
        </div>
        <div>
          {stage.outgoingChip && (
            <span
              className="inline-block px-3.5 py-1.5 text-[13px] font-medium wc-control"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1.5px dashed var(--wc-border-dashed)',
                color: 'var(--wc-navy-muted)',
              }}
            >
              {stage.outgoingChip}
            </span>
          )}
        </div>
      </div>

      {/* Left-to-right Swimlane Diagram at natural size with horizontal scroll & subtle right-edge fade */}
      <div
        className="relative wc-control overflow-hidden"
        style={{
          backgroundColor: stage.index % 2 === 1 ? 'var(--wc-band-white)' : 'var(--wc-band-grey)',
          border: '1px solid var(--wc-border)',
        }}
      >
        <div
          ref={scrollRef}
          onScroll={updateScrollCue}
          className="overflow-x-auto pb-2"
        >
          <div
            style={{
              width: `${SVG_W}px`,
              height: `${SVG_H}px`,
              position: 'relative',
              margin: '0 auto',
            }}
          >
            {/* SVG Orthogonal Arrows Layer */}
            <svg
              width={SVG_W}
              height={SVG_H}
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="absolute inset-0 pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <marker
                  id="s2p-arrow-default"
                  markerWidth="8"
                  markerHeight="8"
                  refX="7"
                  refY="4"
                  orient="auto"
                >
                  <path d="M0,1 L7,4 L0,7 Z" fill="var(--wc-edge)" />
                </marker>
                <marker
                  id="s2p-arrow-active"
                  markerWidth="9"
                  markerHeight="9"
                  refX="8"
                  refY="4.5"
                  orient="auto"
                >
                  <path d="M0,1 L8,4.5 L0,8 Z" fill="var(--wc-ink)" />
                </marker>
              </defs>

              {/* Forward right-angle connectors */}
              {steps.map((step, idx) => {
                if (idx >= steps.length - 1) return null;
                const nextStep = steps[idx + 1];
                const x1 = getBoxX(idx) + BOX_W;
                const x2 = getBoxX(idx + 1) - 4;
                const midY = TOP_Y + BOX_H / 2;
                const highlighted = isArrowHighlighted(step.id, nextStep.id);
                const label = step.forwardHandOff ?? 'hand-off';
                const midX = (x1 + x2) / 2;
                const pillW = Math.min(GAP_X - 8, Math.max(88, label.length * 7.6 + 16));

                return (
                  <g key={`fwd-${step.id}`}>
                    <path
                      d={`M ${x1} ${midY} L ${midX} ${midY} L ${midX} ${midY} L ${x2} ${midY}`}
                      fill="none"
                      stroke={highlighted ? 'var(--wc-ink)' : 'var(--wc-edge)'}
                      strokeWidth={highlighted ? 2.2 : 1.5}
                      markerEnd={
                        highlighted ? 'url(#s2p-arrow-active)' : 'url(#s2p-arrow-default)'
                      }
                    />
                    <rect
                      x={midX - pillW / 2}
                      y={midY - 32}
                      width={pillW}
                      height={24}
                      rx="6"
                      fill="#FFFFFF"
                      fillOpacity="0.98"
                      stroke={highlighted ? 'var(--wc-ink)' : 'var(--wc-ink-faint)'}
                      strokeWidth={highlighted ? 1.2 : 0.8}
                    />
                    <text
                      x={midX}
                      y={midY - 16}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight={highlighted ? '600' : '500'}
                      fill="var(--wc-ink)"
                    >
                      {label}
                    </text>
                  </g>
                );
              })}

              {/* Dashed back / next-cycle arrows below the row */}
              {stage.backArrows.map((back, bIdx) => {
                const fromIdx = steps.findIndex((s) => s.id === back.fromStepId);
                const toIdx = steps.findIndex((s) => s.id === back.toStepId);
                if (fromIdx === -1 || toIdx === -1) return null;

                const fromX = getBoxX(fromIdx) + BOX_W * 0.65;
                const toX =
                  fromIdx === toIdx
                    ? getBoxX(toIdx) + BOX_W * 0.35
                    : getBoxX(toIdx) + BOX_W * 0.5;
                const startY = TOP_Y + BOX_H;
                const laneY = BACK_TRACK_START + bIdx * BACK_LANE_H;
                const highlighted = isArrowHighlighted(back.fromStepId, back.toStepId);
                const labelX = (fromX + toX) / 2;

                return (
                  <g key={back.id}>
                    <path
                      d={`M ${fromX} ${startY} L ${fromX} ${laneY} L ${toX} ${laneY} L ${toX} ${startY + 5}`}
                      fill="none"
                      stroke={highlighted ? 'var(--wc-ink)' : 'var(--wc-edge)'}
                      strokeWidth={highlighted ? 2.2 : 1.4}
                      strokeDasharray="6 5"
                      markerEnd={
                        highlighted ? 'url(#s2p-arrow-active)' : 'url(#s2p-arrow-default)'
                      }
                    />
                    <rect
                      x={labelX - 110}
                      y={laneY - 11}
                      width={220}
                      height={22}
                      rx="6"
                      fill="#FFFFFF"
                      fillOpacity="0.98"
                      stroke={highlighted ? 'var(--wc-ink)' : 'var(--wc-ink-faint)'}
                      strokeWidth={highlighted ? 1.2 : 0.8}
                    />
                    <text
                      x={labelX}
                      y={laneY + 4}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight={highlighted ? '600' : '500'}
                      fill="var(--wc-ink)"
                    >
                      {back.label}
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Positioned Step Boxes */}
            {steps.map((step, idx) => {
              let tourAttr: string | undefined;
              if (enableS2PTourAnchors) {
                if (step.id === '2.7') tourAttr = 'tour-s2p-step-2-7';
                else if (step.id === '6.1') tourAttr = 'tour-s2p-step-6-1';
              }
              if (enableTCTourAnchors) {
                if (step.id === '2.2') tourAttr = 'tour-tc-step-2-2';
                else if (step.id === '2.3') tourAttr = 'tour-tc-step-2-3';
                else if (step.id === '3.2') tourAttr = 'tour-tc-step-3-2';
              }
              return (
                <div
                  key={step.id}
                  data-tour={tourAttr}
                  style={{
                    position: 'absolute',
                    left: `${getBoxX(idx)}px`,
                    top: `${TOP_Y}px`,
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
                    inactiveLabel={inactiveLabel}
                    markAllNonLiveInactive={markAllNonLiveInactive}
                    onSelect={onSelectStep}
                    onHoverChange={setHoveredStepId}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Subtle right-edge scroll fade when overflowing horizontally */}
        {canScrollRight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 bottom-0 w-14"
            style={{
              background:
                'linear-gradient(to right, rgba(255, 255, 255, 0), rgba(255, 255, 255, 0.94))',
            }}
          />
        )}
      </div>

      {/* Inactive / designed steps in this stage */}
      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <span className="text-[13px] font-medium" style={{ color: 'var(--wc-navy-muted)' }}>
          {inactiveStageHeading}
        </span>
        {notOnboardedDigitalSteps.length === 0 ? (
          <span className="text-[13px]" style={{ color: 'var(--wc-navy-muted)' }}>
            {inactiveStageAllLiveText}
          </span>
        ) : (
          notOnboardedDigitalSteps.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onSelectStep(st)}
              className="px-3 py-1.5 text-[13px] font-medium wc-control cursor-pointer transition-colors hover:opacity-85"
              style={{
                backgroundColor: 'var(--wc-card)',
                border: '1.5px dashed var(--wc-border-dashed)',
                color: 'var(--wc-navy-muted)',
              }}
            >
              {st.code} {st.jobTitle}
            </button>
          ))
        )}
      </div>
    </section>
  );
};
