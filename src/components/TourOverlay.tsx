import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, RotateCcw } from 'lucide-react';
import { TourStep, TourTrackConfig } from '../types/console';

interface TourOverlayProps {
  open: boolean;
  track: TourTrackConfig;
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onPickAnotherTour: () => void;
  onClose: () => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

/**
 * The element a step highlights: the one with `data-tour="<targetId>"`, else the element with
 * that id, else the card around the first heading found with one of `targetHeadings`.
 */
function findTarget(step: Pick<TourStep, 'targetId' | 'targetHeadings'>): HTMLElement | null {
  const byTour = document.querySelector<HTMLElement>(`[data-tour="${step.targetId}"]`);
  if (byTour) return byTour;
  const byId = document.getElementById(step.targetId);
  if (byId) return byId;
  const headings = [...document.querySelectorAll<HTMLElement>('main h1, main h2, main h3')];
  for (const text of step.targetHeadings ?? []) {
    const heading = headings.find((h) => h.textContent?.trim() === text);
    const card = heading?.closest<HTMLElement>('section, .wc-card');
    if (card) return card;
  }
  return null;
}

function measureTarget(step: Pick<TourStep, 'targetId' | 'targetHeadings'>): RectBox | null {
  const el = findTarget(step);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
    right: rect.right,
    bottom: rect.bottom,
  };
}

function clampSpotlight(raw: RectBox, vw: number, vh: number): RectBox {
  const pad = 6;
  const edge = 8;
  const top = Math.max(edge, raw.top - pad);
  const left = Math.max(edge, raw.left - pad);
  const right = Math.min(vw - edge, raw.right + pad);
  const bottom = Math.min(vh - edge, raw.bottom + pad);
  return {
    top,
    left,
    right,
    bottom,
    width: Math.max(24, right - left),
    height: Math.max(24, bottom - top),
  };
}

export const TourOverlay: React.FC<TourOverlayProps> = ({
  open,
  track,
  stepIndex,
  onStepChange,
  onPickAnotherTour,
  onClose,
}) => {
  const steps = track.steps;
  const total = steps.length;
  const isComplete = stepIndex >= total;
  const step = !isComplete ? steps[Math.max(0, stepIndex)] : undefined;

  const cardRef = useRef<HTMLDivElement | null>(null);
  const scrolledStepRef = useRef<number | null>(null);
  const nudgedStepRef = useRef<number | null>(null);
  const [rawRect, setRawRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState<{ vw: number; vh: number }>({
    vw: typeof window !== 'undefined' ? window.innerWidth : 1280,
    vh: typeof window !== 'undefined' ? window.innerHeight : 720,
  });
  const [cardSize, setCardSize] = useState<{ w: number; h: number }>({ w: 360, h: 196 });

  // Scroll target into view when step changes and track target rect across layout/scroll changes
  useEffect(() => {
    if (!open || isComplete || !step) {
      setRawRect(null);
      scrolledStepRef.current = null;
      nudgedStepRef.current = null;
      return;
    }

    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let observedEl: HTMLElement | null = null;

    const updateMeasurement = () => {
      if (cancelled) return;
      setViewport({ vw: window.innerWidth, vh: window.innerHeight });
      setRawRect(measureTarget(step));
    };

    const tryFindAndScroll = () => {
      if (cancelled) return;
      const el = findTarget(step);
      if (!el) return;

      if (observedEl !== el) {
        resizeObserver?.disconnect();
        observedEl = el;
        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(updateMeasurement);
          resizeObserver.observe(el);
        }
      }

      if (scrolledStepRef.current !== stepIndex) {
        scrolledStepRef.current = stepIndex;
        nudgedStepRef.current = null;
        const reducedMotion =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const behavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';

        if (step.targetId === 'tour-integrations-native') {
          // Stop 8 must scroll to the top of the Native connectors tab
          window.scrollTo({ top: 0, behavior });
        } else {
          el.scrollIntoView({
            behavior,
            block: 'center',
            inline: 'center',
          });
        }
      }

      updateMeasurement();
    };

    tryFindAndScroll();
    const retryDelays = [40, 120, 260, 460, 700];
    const timers = retryDelays.map((ms) => window.setTimeout(tryFindAndScroll, ms));

    const handleScrollOrResize = () => updateMeasurement();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
      resizeObserver?.disconnect();
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, isComplete, step, stepIndex]);

  // Measure rendered card size so anchoring never overflows or overlaps the spotlight
  useLayoutEffect(() => {
    if (!open || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setCardSize((prev) =>
        Math.abs(prev.w - rect.width) > 2 || Math.abs(prev.h - rect.height) > 2
          ? { w: rect.width, h: rect.height }
          : prev
      );
    }
  }, [open, stepIndex, isComplete, viewport.vw, viewport.vh]);

  // If centered element leaves slightly too little vertical clearance above/below on 720px screens,
  // gently nudge scroll once so the spotlighted box and tour card never overlap.
  useEffect(() => {
    if (!open || isComplete || !step || !rawRect) return;
    if (nudgedStepRef.current === stepIndex) return;

    const { vw, vh } = viewport;
    if (vw < 640) return;

    const spotlight = clampSpotlight(rawRect, vw, vh);
    const edge = 14;
    const gap = 12;
    const sideCardW = 340;
    const cardH = cardSize.h || 196;

    const spaceRight = vw - edge - (spotlight.right + gap);
    const spaceLeft = spotlight.left - gap - edge;
    const spaceBelow = vh - edge - (spotlight.bottom + gap);
    const spaceAbove = spotlight.top - gap - edge;

    const fitsRight = spaceRight >= sideCardW;
    const fitsLeft = spaceLeft >= sideCardW;
    const fitsBelow = spaceBelow >= cardH;
    const fitsAbove = spaceAbove >= cardH;

    if (fitsRight || fitsLeft || fitsBelow || fitsAbove) return;

    // Element + card can fit vertically without overlap if element is scrolled slightly higher
    if (spotlight.height + gap + cardH + edge * 2 <= vh) {
      nudgedStepRef.current = stepIndex;
      const desiredTop = edge + 8;
      const delta = spotlight.top - desiredTop;
      if (Math.abs(delta) > 4) {
        window.scrollBy({ top: delta, behavior: 'auto' });
      }
    }
  }, [open, isComplete, step, stepIndex, rawRect, viewport, cardSize.h]);

  // Keyboard navigation: Left, Right, Escape
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (!isComplete) {
          e.preventDefault();
          onStepChange(stepIndex + 1);
        }
      } else if (e.key === 'ArrowLeft') {
        if (stepIndex > 0) {
          e.preventDefault();
          onStepChange(stepIndex - 1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isComplete, stepIndex, onStepChange, onClose]);

  if (!open) return null;

  const { vw, vh } = viewport;
  const spotlight = rawRect ? clampSpotlight(rawRect, vw, vh) : null;

  // Compute anchored card coordinates next to the highlighted element without covering it
  const computeCardPosition = (): { top: number; left: number; width: number } => {
    const edge = vw < 640 ? 12 : 14;
    const gap = 12;
    const sideW = Math.min(344, vw - edge * 2);
    const stackedW = Math.min(448, vw - edge * 2);
    const h = cardSize.h || 196;

    if (!spotlight) {
      return {
        top: Math.max(edge, vh - h - edge),
        left: Math.max(edge, Math.round((vw - sideW) / 2)),
        width: sideW,
      };
    }

    const clampX = (x: number, w: number) => Math.max(edge, Math.min(vw - w - edge, x));
    const clampY = (y: number) => Math.max(edge, Math.min(vh - h - edge, y));

    if (vw >= 640) {
      const spaceRight = vw - edge - (spotlight.right + gap);
      const spaceLeft = spotlight.left - gap - edge;
      const spaceBelow = vh - edge - (spotlight.bottom + gap);
      const spaceAbove = spotlight.top - gap - edge;

      const preferSides = spotlight.width <= vw * 0.56;

      if (preferSides) {
        if (spaceRight >= sideW) {
          return { left: spotlight.right + gap, top: clampY(spotlight.top), width: sideW };
        }
        if (spaceLeft >= sideW) {
          return { left: spotlight.left - gap - sideW, top: clampY(spotlight.top), width: sideW };
        }
      }

      if (spaceBelow >= h) {
        return {
          left: clampX(spotlight.left, stackedW),
          top: spotlight.bottom + gap,
          width: stackedW,
        };
      }
      if (spaceAbove >= h) {
        return {
          left: clampX(spotlight.left, stackedW),
          top: spotlight.top - gap - h,
          width: stackedW,
        };
      }
      if (spaceRight >= sideW) {
        return { left: spotlight.right + gap, top: clampY(spotlight.top), width: sideW };
      }
      if (spaceLeft >= sideW) {
        return { left: spotlight.left - gap - sideW, top: clampY(spotlight.top), width: sideW };
      }

      // Opposite-side fallback with maximum clearance if viewport is tight
      if (spaceAbove >= spaceBelow) {
        return {
          left: clampX(spotlight.left, stackedW),
          top: Math.max(edge, spotlight.top - gap - h),
          width: stackedW,
        };
      }
      return {
        left: clampX(spotlight.left, stackedW),
        top: Math.min(vh - h - edge, spotlight.bottom + gap),
        width: stackedW,
      };
    }

    // Mobile (< 640px): below, above, or opposite side with max space
    const spaceBelow = vh - edge - (spotlight.bottom + gap);
    const spaceAbove = spotlight.top - gap - edge;
    if (spaceBelow >= h || spaceBelow >= spaceAbove) {
      return {
        left: edge,
        top: Math.min(vh - h - edge, spotlight.bottom + gap),
        width: sideW,
      };
    }
    return {
      left: edge,
      top: Math.max(edge, spotlight.top - gap - h),
      width: sideW,
    };
  };

  const progressPct = isComplete
    ? 100
    : Math.round(((stepIndex + 1) / total) * 100);

  if (isComplete) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ backgroundColor: 'var(--wc-tour-scrim)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Guided tour complete"
      >
        <div
          ref={cardRef}
          className="w-full max-w-[440px] wc-card overflow-hidden"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-border-strong)',
            boxShadow: 'var(--wc-shadow-hover)',
          }}
        >
          <div
            className="h-1 w-full"
            style={{ backgroundColor: 'var(--wc-border)' }}
            aria-hidden="true"
          >
            <div
              className="h-full transition-all duration-200"
              style={{
                width: '100%',
                backgroundColor: 'var(--wc-primary)',
              }}
            />
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <div
                className="text-[12px] font-medium tabular-nums"
                style={{ color: 'var(--wc-navy-muted)' }}
              >
                {track.name} · {total} of {total}
              </div>
              <h2 className="font-display text-[24px] font-medium leading-snug">
                {track.completionTitle}
              </h2>
            </div>

            <p className="text-[14px] leading-relaxed" style={{ color: 'var(--wc-navy)' }}>
              {track.completionBody}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStepChange(0)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw size={14} />
                  <span>Restart</span>
                </button>

                <button
                  type="button"
                  onClick={onPickAnotherTour}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium wc-btn-outline cursor-pointer whitespace-nowrap"
                >
                  <Compass size={14} />
                  <span>Pick another tour</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium wc-btn-primary cursor-pointer whitespace-nowrap"
              >
                <span>Explore on your own</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pos = computeCardPosition();
  const isFirst = stepIndex === 0;

  return (
    <div
      className="fixed inset-0 z-50 pointer-events-none"
      role="dialog"
      aria-label="Guided tour"
    >
      {/* Light dim around the highlighted element (or subtle full backdrop while locating) */}
      {spotlight ? (
        <div
          aria-hidden="true"
          className="fixed pointer-events-none transition-all duration-200"
          style={{
            top: `${spotlight.top}px`,
            left: `${spotlight.left}px`,
            width: `${spotlight.width}px`,
            height: `${spotlight.height}px`,
            borderRadius: '10px',
            border: '2px solid var(--wc-primary)',
            boxShadow: '0 0 0 9999px var(--wc-tour-scrim)',
          }}
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none"
          style={{ backgroundColor: 'var(--wc-tour-scrim)' }}
        />
      )}

      {/* Anchored tour card */}
      <div
        ref={cardRef}
        className="fixed pointer-events-auto wc-card overflow-hidden transition-all duration-200"
        style={{
          top: `${pos.top}px`,
          left: `${pos.left}px`,
          width: `${pos.width}px`,
          backgroundColor: 'var(--wc-card)',
          border: '1px solid var(--wc-border-strong)',
          boxShadow: 'var(--wc-shadow-hover)',
        }}
      >
        {/* Thin progress bar */}
        <div
          className="h-1 w-full"
          style={{ backgroundColor: 'var(--wc-border)' }}
          aria-hidden="true"
        >
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${progressPct}%`,
              backgroundColor: 'var(--wc-primary)',
            }}
          />
        </div>

        <div className="p-4 space-y-2.5">
          <div className="space-y-0.5">
            <div
              className="text-[12px] font-medium tabular-nums"
              style={{ color: 'var(--wc-navy-muted)' }}
            >
              {step?.stepNumber} of {total}
            </div>
            <h2 className="font-display text-[21px] font-medium leading-snug">
              {step?.title}
            </h2>
          </div>

          <p className="text-[14px] leading-snug" style={{ color: 'var(--wc-navy)' }}>
            {step?.body}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
              disabled={isFirst}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium wc-btn-outline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ArrowLeft size={15} />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1.5 text-[13px] font-medium wc-control cursor-pointer hover:underline"
                style={{ color: 'var(--wc-navy-muted)' }}
              >
                End tour
              </button>
              <button
                type="button"
                onClick={() => onStepChange(stepIndex + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-medium wc-btn-primary cursor-pointer"
              >
                <span>Next</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
