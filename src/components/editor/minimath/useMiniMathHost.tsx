/**
 * MiniMath côté éditeur (29/11/2026) : la fenêtre vit dans l'éditeur (CompactTipTapEditor, WordEditor), pas dans le
 * ruban : le ruban d'équation disparaît quand l'équation se referme, et elle se referme dès que la fenêtre prend le
 * curseur. La formule est donc reprise par sa position : « Mettre à jour » la remplace à sa place (son numéro \tag{n}
 * gardé), « Insérer » en pose une nouvelle au curseur.
 *
 * 03/12/2026 : quand la page affiche le panneau MiniMath (MiniMathDock), tout passe par lui : le champ cliqué en
 * dernier devient sa cible, et le bouton MiniMath y charge la formule au lieu d'ouvrir la fenêtre.
 */
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { useAuthOptional } from '@/contexts/AuthContext';
import { canUseMiniMath } from '@/lib/features';
import type { MiniMathRequest } from '../word/commands';
import type { MiniMathValue } from './MiniMathDialog';
import { miniMathDock, useMiniMathDockSelect } from './dock';

const MiniMathDialog = lazy(() => import('./MiniMathDialog'));
const TAG_RE = /\s*\\tag\{([^{}]*)\}\s*$/;

export function useMiniMathHost(editor: Editor | null, opts: { enabled?: boolean; atEnd?: () => boolean; /** Cible dès l'ouverture (seul champ de la page). */ primary?: boolean } = {}) {
  const allowed = canUseMiniMath(useAuthOptional()?.user) && opts.enabled !== false;
  const [req, setReq] = useState<MiniMathRequest | null>(null);
  const docked = useMiniMathDockSelect((s) => s.mounted.length > 0);
  const dockOpenHere = useMiniMathDockSelect((s) => !!editor && s.open && s.mounted.length > 0
    && ((s.request?.target ?? s.target)?.editor === editor));
  const { primary } = opts;
  // « Jamais cliqué dans le texte » change à chaque rendu : lu au moment de poser la formule.
  const atEndRef = useRef(opts.atEnd);
  atEndRef.current = opts.atEnd;
  const atEnd = useMemo(() => () => !!atEndRef.current?.(), []);

  // Le champ cliqué en dernier reçoit les formules du panneau.
  useEffect(() => {
    if (!allowed || !editor) return undefined;
    const claim = () => miniMathDock.setTarget({ editor, atEnd });
    if (primary || editor.isFocused) claim();
    editor.on('focus', claim);
    return () => { editor.off('focus', claim); miniMathDock.forget(editor); };
  }, [allowed, editor, atEnd, primary]);

  const open = useCallback((r: MiniMathRequest) => {
    if (miniMathDock.isMounted() && editor) miniMathDock.load(r, { editor, atEnd });
    else setReq(r);
  }, [editor, atEnd]);

  const submit = ({ latex, display }: MiniMathValue) => {
    const r = req;
    setReq(null);
    if (!editor || editor.isDestroyed || !r) return;
    const node = r.pos !== undefined ? editor.state.doc.nodeAt(r.pos) : null;
    if (r.pos !== undefined && node?.type.name === 'math') {
      const tag = String(node.attrs.latex).match(TAG_RE);
      const next = tag && display ? `${latex} \\tag{${tag[1]}}` : latex;
      editor.chain().focus().updateMathAt(r.pos, { latex: next, display }).run();
    } else {
      editor.chain().focus(atEnd?.() ? 'end' : undefined).insertMath(latex, display).run();
    }
  };

  const element = req && !docked ? (
    <Suspense fallback={null}>
      <MiniMathDialog initial={{ latex: req.latex, display: req.display }} mode={req.pos !== undefined ? 'edit' : 'insert'}
        onSubmit={submit} onClose={() => { setReq(null); if (editor && !editor.isDestroyed) editor.commands.focus(); }} />
    </Suspense>
  ) : null;

  const isOpen = docked ? dockOpenHere : !!req;
  return { allowed, openMiniMath: allowed ? open : undefined, isOpen, element };
}
