import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass } from 'lucide-react';
import { TourStep, TourTrackConfig } from '../types/console';
import { ARROW_WIDGET_SELECTOR, innerLayerOpen, TOUR_DID_EVENT, tourKeyAction, tourStepDoneOn } from '../utils/tourKeys';

interface TourOverlayProps {
  open: boolean;
  track: TourTrackConfig;
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onPickAnotherTour: () => void;
  onClose: () => void;
  /**
   * Every track's closing card offers "Back to Home" and "Take another tour"
   * (Iris, 8 December, tours and Logs; the same card for every tour).
   */
  onBackToHome: () => void;
  /** QA no-holder 3, item 4: the closing card's own action, first (the set-up tour before go-live). */
  completionAction?: { label: string; onSelect: () => void };
  /**
   * IN-01: the element a step highlights when the step itself cannot name it (the new row of an
   * Inbox item); null falls back to `targetId` and `targetHeadings`.
   */
  resolveTarget?: (step: TourStep) => HTMLElement | null;
  /**
   * What the tour is doing while it carries out the step after a Next, or null. While set, Next
   * is disabled, reads "Working…" and this line says what is happening; it is available again
   * the moment the step is done.
   */
  working?: string | null;
  /** A line about the tour's state the presenter changed (another person signed in), or null. */
  notice?: string | null;
}


interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
  /** The target is a button that opens a menu under it: the card keeps clear of where it opens. */
  popup?: boolean;
}

/** Room kept under a menu button for its menu (the editor's toolbar menus are 180 px or wider). */
const POPUP_ZONE = { w: 260, h: 220 };

/**
 * The element a step highlights: the one with `data-tour="<targetId>"`, else the element with
 * that id, else the card around the first heading found with one of `targetHeadings`.
 */
function findTarget(step: TourStep, resolve?: (step: TourStep) => HTMLElement | null): HTMLElement | null {
  const resolved = resolve?.(step);
  if (resolved) return resolved;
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

function measureTarget(step: TourStep, resolve?: (step: TourStep) => HTMLElement | null): RectBox | null {
  const el = findTarget(step, resolve);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  const popup = el.matches('[aria-haspopup="menu"]') || Boolean(el.querySelector(':scope > [aria-haspopup="menu"]'));
  return {
    top: rect.top,
    left: rect.left,
    width: rect.width,
    height: rect.height,
    right: rect.right,
    bottom: rect.bottom,
    ...(popup ? { popup } : {}),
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
  working = null,
  notice = null,
  onPickAnotherTour,
  onClose,
  onBackToHome,
  completionAction,
  resolveTarget,
}) => {
  const resolveRef = useRef(resolveTarget);
  useEffect(() => {
    resolveRef.current = resolveTarget;
  });
  const steps = track.steps;
  const total = steps.length;
  const isComplete = stepIndex >= total;
  const step = !isComplete ? steps[Math.max(0, stepIndex)] : undefined;

  const cardRef = useRef<HTMLDivElement | null>(null);
  const primaryRef = useRef<HTMLButtonElement | null>(null);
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
      setRawRect(measureTarget(step, resolveRef.current));
    };

    const tryFindAndScroll = () => {
      if (cancelled) return;
      const el = findTarget(step, resolveRef.current);
      if (!el) {
        setRawRect(null);
        return;
      }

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
    // SU-07: the page changes under a step while the presenter works by hand (a row appears, a
    // case opens), so the highlight follows the element as it is now.
    const follow = window.setInterval(tryFindAndScroll, 400);

    const handleScrollOrResize = () => updateMeasurement();
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(follow);
      resizeObserver?.disconnect();
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, isComplete, step, stepIndex]);

  // Measure rendered card size so anchoring never overflows or overlaps the spotlight. After every
  // render: the card's width changes with where it is placed, and its height with the width.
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
  });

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

  // Keyboard: Arrow Right is Next, Arrow Left is Back, Escape ends the tour (see tourKeyAction).
  // One listener for as long as the tour is open, in the capture phase, reading the latest props
  // from a ref: a listener re-added on every render is dropped when another Escape handler (Demo
  // controls) re-renders the app before this one runs.
  // Escape (fix round 3): the innermost open thing handles it first and it stops there (a menu,
  // "Add next", a popover, the shortcut list). The tour ends only when Escape reaches the window
  // with nothing else open and nobody else took it.
  const keyStateRef = useRef({ isComplete, stepIndex, onStepChange, onClose, working });
  const movedOnByHandRef = useRef(false);
  useEffect(() => {
    keyStateRef.current = { isComplete, stepIndex, onStepChange, onClose, working };
  });
  useEffect(() => {
    if (!open) return;
    let layerOpenAtEscape = false;

    const actionFor = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      return tourKeyAction({
        key: e.key,
        altKey: e.altKey,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        shiftKey: e.shiftKey,
        targetTag: target?.tagName,
        targetEditable: target?.isContentEditable,
        targetInArrowWidget: Boolean(target?.closest(ARROW_WIDGET_SELECTOR)),
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const action = actionFor(e);
      const now = keyStateRef.current;
      if (action === 'end') {
        // Decided once every other handler has had it (onEscapeUnclaimed).
        layerOpenAtEscape = innerLayerOpen(document);
      } else if (action === 'next' && !now.isComplete) {
        e.preventDefault();
        // Refused while the step is being carried out, as the disabled Next shows.
        if (now.working === null) now.onStepChange(now.stepIndex + 1);
      } else if (action === 'back' && now.stepIndex > 0) {
        e.preventDefault();
        now.onStepChange(now.stepIndex - 1);
      }
    };
    const onEscapeUnclaimed = (e: KeyboardEvent) => {
      if (actionFor(e) !== 'end') return;
      const layer = layerOpenAtEscape;
      layerOpenAtEscape = false;
      if (layer || e.defaultPrevented) return;
      e.preventDefault();
      keyStateRef.current.onClose();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keydown', onEscapeUnclaimed);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keydown', onEscapeUnclaimed);
    };
  }, [open]);

  // A step the person does by hand moves the tour on (tourKeys.ts TOUR_STEP_DONE_ON), after a
  // moment so they see what they did.
  const doneOn = open && step ? tourStepDoneOn(track.id, step.stepNumber) : undefined;
  useEffect(() => {
    if (!doneOn) return;
    let timer = 0;
    const onDid = (e: Event) => {
      if (!(e instanceof CustomEvent) || e.detail !== doneOn) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const now = keyStateRef.current;
        if (now.isComplete || now.working !== null) return;
        movedOnByHandRef.current = true;
        now.onStepChange(now.stepIndex + 1);
      }, 700);
    };
    window.addEventListener(TOUR_DID_EVENT, onDid);
    return () => {
      window.removeEventListener(TOUR_DID_EVENT, onDid);
      window.clearTimeout(timer);
    };
  }, [doneOn, stepIndex]);

  // Focus follows the tour: Next on each step, the first action on the completion card, so a
  // keyboard user can press Enter to go on. preventScroll keeps the target where it was scrolled.
  // Not when the person moved the tour on by doing the step: they may be typing the new box's name.
  useEffect(() => {
    if (!open) return;
    if (movedOnByHandRef.current) {
      movedOnByHandRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      primaryRef.current?.focus({ preventScroll: true });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [open, stepIndex, isComplete, working]);

  // Give focus back to where it was before the tour opened (the Tour pill) when it closes.
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => {
      const back =
        before && before !== document.body && before.isConnected ? before : document.querySelector<HTMLElement>('[data-tour-entry]');
      back?.focus({ preventScroll: true });
    };
  }, [open]);

  // The completion card is modal: Tab stays inside it.
  const trapTab = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !cardRef.current) return;
    const focusables = [...cardRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')];
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  if (!open) return null;

  const { vw, vh } = viewport;
  const spotlight = rawRect ? clampSpotlight(rawRect, vw, vh) : null;
  // A menu button: the card is placed beside the button and the room its menu opens into.
  const placeAround =
    spotlight && rawRect?.popup
      ? (() => {
          const right = Math.min(vw, Math.max(spotlight.right, spotlight.left + POPUP_ZONE.w));
          const bottom = Math.min(vh, spotlight.bottom + POPUP_ZONE.h);
          return { ...spotlight, right, bottom, width: right - spotlight.left, height: bottom - spotlight.top };
        })()
      : spotlight;

  // Compute anchored card coordinates next to the highlighted element without covering it
  const computeCardPosition = (): { top: number; left: number; width: number } => {
    const edge = vw < 640 ? 12 : 14;
    const gap = 12;
    const sideW = Math.min(344, vw - edge * 2);
    const stackedW = Math.min(448, vw - edge * 2);
    const h = cardSize.h || 196;

    if (!placeAround) {
      return {
        top: Math.max(edge, vh - h - edge),
        left: Math.max(edge, Math.round((vw - sideW) / 2)),
        width: sideW,
      };
    }

    const clampX = (x: number, w: number) => Math.max(edge, Math.min(vw - w - edge, x));
    const clampY = (y: number) => Math.max(edge, Math.min(vh - h - edge, y));

    if (vw >= 640) {
      const spaceRight = vw - edge - (placeAround.right + gap);
      const spaceLeft = placeAround.left - gap - edge;
      const spaceBelow = vh - edge - (placeAround.bottom + gap);
      const spaceAbove = placeAround.top - gap - edge;

      const preferSides = placeAround.width <= vw * 0.56;

      // A short target (a card, a button row) takes the card under it, so the card does not sit
      // over the page's headline beside it. Tall targets (a decision panel, a list) keep it beside.
      if (placeAround.height <= vh * 0.45 && spaceBelow >= h) {
        return {
          left: clampX(placeAround.left, stackedW),
          top: placeAround.bottom + gap,
          width: stackedW,
        };
      }

      if (preferSides) {
        if (spaceRight >= sideW) {
          return { left: placeAround.right + gap, top: clampY(placeAround.top), width: sideW };
        }
        if (spaceLeft >= sideW) {
          return { left: placeAround.left - gap - sideW, top: clampY(placeAround.top), width: sideW };
        }
      }

      if (spaceBelow >= h) {
        return {
          left: clampX(placeAround.left, stackedW),
          top: placeAround.bottom + gap,
          width: stackedW,
        };
      }
      if (spaceAbove >= h) {
        return {
          left: clampX(placeAround.left, stackedW),
          top: placeAround.top - gap - h,
          width: stackedW,
        };
      }
      if (spaceRight >= sideW) {
        return { left: placeAround.right + gap, top: clampY(placeAround.top), width: sideW };
      }
      if (spaceLeft >= sideW) {
        return { left: placeAround.left - gap - sideW, top: clampY(placeAround.top), width: sideW };
      }

      // No side has room for the whole card (a tall, wide target such as a joining record): the
      // card goes to the bottom corner, so it never hides the target's header or the page's.
      return {
        left: vw - sideW - edge,
        top: vh - h - edge,
        width: sideW,
      };
    }

    // Mobile (< 640px): below, above, or opposite side with max space
    const spaceBelow = vh - edge - (placeAround.bottom + gap);
    const spaceAbove = placeAround.top - gap - edge;
    if (spaceBelow >= h || spaceBelow >= spaceAbove) {
      return {
        left: edge,
        top: Math.min(vh - h - edge, placeAround.bottom + gap),
        width: sideW,
      };
    }
    return {
      left: edge,
      top: Math.max(edge, placeAround.top - gap - h),
      width: sideW,
    };
  };

  const progressPct = isComplete ? 100 : Math.round(((stepIndex + 1) / total) * 100);

  const progressBar = (
    <div
      className="h-1 w-full"
      style={{ backgroundColor: 'var(--wc-line)' }}
      role="progressbar"
      aria-label="Tour progress"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={isComplete ? total : stepIndex + 1}
    >
      <div
        className="h-full transition-all duration-200"
        style={{ width: `${progressPct}%`, backgroundColor: 'var(--wc-primary)' }}
      />
    </div>
  );

  if (isComplete) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
        style={{ backgroundColor: 'var(--wc-tour-scrim)' }}
        data-tour-layer=""
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-complete-title"
        aria-describedby="tour-complete-body"
        onKeyDown={trapTab}
      >
        <div
          ref={cardRef}
          data-tour-card="complete"
          className="w-full max-w-[560px] wc-card overflow-hidden"
          style={{
            backgroundColor: 'var(--wc-card)',
            border: '1px solid var(--wc-line-strong)',
            boxShadow: 'var(--wc-shadow-hover)',
          }}
        >
          {progressBar}

          <div className="p-[22px] space-y-4">
            <div className="space-y-1.5">
              <div className="wc-label tabular-nums">
                Tour complete · {total} of {total} steps
              </div>
              <h2 id="tour-complete-title" className="font-display text-[22px] leading-snug" style={{ color: 'var(--wc-ink)' }}>
                {track.completionTitle}
              </h2>
              <div className="text-[13px]" style={{ color: 'var(--wc-muted)' }}>
                {track.name}
              </div>
            </div>

            <p id="tour-complete-body" className="text-[14.5px] leading-relaxed" style={{ color: 'var(--wc-ink)' }}>
              {track.completionBody}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {completionAction && (
                <button
                  ref={primaryRef}
                  type="button"
                  onClick={completionAction.onSelect}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold wc-btn-primary cursor-pointer whitespace-nowrap"
                >
                  {completionAction.label}
                </button>
              )}
              <button
                ref={completionAction ? undefined : primaryRef}
                type="button"
                onClick={onBackToHome}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-[13px] whitespace-nowrap cursor-pointer ${completionAction ? 'font-medium wc-btn-secondary' : 'font-semibold wc-btn-primary'}`}
              >
                Back to Home
              </button>
              <button
                type="button"
                onClick={onPickAnotherTour}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-medium wc-btn-secondary cursor-pointer whitespace-nowrap"
              >
                <Compass size={14} aria-hidden="true" />
                <span>Take another tour</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const pos = computeCardPosition();
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === total - 1;

  return (
    <div className="fixed inset-0 z-50 pointer-events-none">
      {/* Light dim around the highlighted element (or a full scrim while it is located) */}
      {spotlight ? (
        <div
          aria-hidden="true"
          data-tour-spotlight=""
          className="fixed pointer-events-none transition-all duration-200"
          style={{
            top: `${spotlight.top}px`,
            left: `${spotlight.left}px`,
            width: `${spotlight.width}px`,
            height: `${spotlight.height}px`,
            borderRadius: '14px',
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

      {/* Tour card, anchored beside the highlighted element */}
      <div
        ref={cardRef}
        role="dialog"
        aria-labelledby="tour-step-title"
        aria-describedby="tour-step-body"
        data-tour-card="step"
        className="fixed pointer-events-auto wc-card overflow-hidden transition-all duration-200"
        style={{
          top: `${pos.top}px`,
          left: `${pos.left}px`,
          width: `${pos.width}px`,
          backgroundColor: 'var(--wc-card)',
          border: '1px solid var(--wc-line-strong)',
          boxShadow: 'var(--wc-shadow-hover)',
        }}
      >
        {progressBar}

        <div className="p-4 space-y-2.5">
          <div className="space-y-2.5" aria-live="polite">
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="wc-label tabular-nums" style={{ color: 'var(--wc-primary)' }}>
                Step {stepIndex + 1} of {total}
              </span>
              <span className="text-[12px] truncate min-w-0" style={{ color: 'var(--wc-muted)' }} title={step?.targetLabel}>
                {step?.targetLabel}
              </span>
            </div>
            <h2 id="tour-step-title" className="font-display text-[19px] leading-snug" style={{ color: 'var(--wc-ink)' }}>
              {step?.title}
            </h2>
          </div>

          <p id="tour-step-body" className="text-[14px] leading-snug" style={{ color: 'var(--wc-ink)' }}>
            {step?.body}
          </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {isFirst ? (
              <span aria-hidden="true" />
            ) : (
              <button
                type="button"
                disabled={working !== null}
                aria-describedby={working !== null ? 'tour-step-working' : undefined}
                onClick={() => onStepChange(Math.max(0, stepIndex - 1))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-medium ${
                  working !== null ? 'wc-btn-unavailable cursor-wait' : 'wc-btn-secondary cursor-pointer'
                }`}
              >
                <ArrowLeft size={15} aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1.5 text-[13px] font-medium wc-control cursor-pointer hover:underline"
                style={{ color: 'var(--wc-muted)' }}
              >
                {track.selfGuided ? 'Leave tour' : 'End tour'}
              </button>
              {track.selfGuided && (
                <span className="text-[12.5px] whitespace-nowrap" style={{ color: 'var(--wc-muted)' }}>
                  Do it yourself, or
                </span>
              )}
              <button
                ref={primaryRef}
                type="button"
                disabled={working !== null}
                aria-describedby={working !== null ? 'tour-step-working' : undefined}
                onClick={() => onStepChange(stepIndex + 1)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[13px] font-semibold ${
                  working !== null ? 'wc-btn-unavailable cursor-wait' : 'wc-btn-primary cursor-pointer'
                }`}
              >
                <span>{working !== null ? 'Working…' : isLast ? 'Finish' : 'Next'}</span>
                {working === null && <ArrowRight size={15} aria-hidden="true" />}
              </button>
            </div>
          </div>
          {notice !== null && working === null && (
            <p role="status" className="text-[12.5px] leading-snug" style={{ color: 'var(--wc-ink)' }}>
              {notice}
            </p>
          )}
          {working !== null && (
            <p id="tour-step-working" role="status" className="text-[12.5px] leading-snug" style={{ color: 'var(--wc-muted)' }}>
              {working} Back and Next are available when this is done.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
