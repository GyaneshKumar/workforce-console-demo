import React from 'react';

interface TourCaptionProps {
  /** Tour stage shown, 0 to `of`. */
  stage: number;
  of: number;
  text: string;
}

/** Blue caption bar at the top of a tour screen: "Tour · stage 1 of 9" and one sentence. */
export const TourCaption: React.FC<TourCaptionProps> = ({ stage, of, text }) => (
  <p
    className="mb-3.5 px-4 py-2.5 rounded-[10px] text-[13px] leading-snug"
    style={{ backgroundColor: 'var(--wc-primary-soft)', color: 'var(--wc-primary)' }}
  >
    <b className="font-semibold mr-2">
      Tour · stage {stage} of {of}
    </b>
    {text}
  </p>
);
