// Texte d'un quiz (écrit à la main, peut contenir $…$) : échappé puis rendu avec KaTeX et filtré.
import React from 'react';
import { renderContentHtml } from '@/components/editor/TipTapRenderer';

// Une virgule ou un point juste après une formule entre dans la formule : sinon la ligne suivante peut commencer par
// cette virgule.
const gluePunctuation = (s: string) => s.replace(/(^|[^$\\])\$([^$]+)\$([,.])(?=\s|$)/g, (_, before, math, mark) => `${before}$${math}{${mark}}$`);
const mathHtml = (s: string) => renderContentHtml(gluePunctuation(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));

export const MathText: React.FC<{ text: string; className?: string }> = ({ text, className }) => (
  <span className={className} dangerouslySetInnerHTML={{ __html: mathHtml(text) }} />
);
