import React from 'react';

interface TourCaptionProps {
  /** Tour stage shown, 0 to `of`. */
  stage: number;
  of: number;
  text: string;
}

/**
 * SU-01: the blue "Tour · stage N of 9" caption bar has left the set-up pages. The tour's words
 * are shown only by the tour overlay while a tour runs (SU-07). This renders nothing and stays
 * only until the Directory page, rebuilt in K14, drops its import; delete it then.
 */
export const TourCaption: React.FC<TourCaptionProps> = () => null;
