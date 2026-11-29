import React from 'react';

/** Icône de MiniMath (son logo : « √x » en italique, ici en vert FIDNI). */
export const MiniMathIcon: React.FC<{ small?: boolean }> = ({ small }) => (
  <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-md bg-brand font-serif italic leading-none text-white ${
    small ? 'h-4 w-5 text-[9px]' : 'h-6 w-7 text-[11px]'}`}>√x</span>
);
