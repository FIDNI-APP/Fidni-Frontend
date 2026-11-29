/**
 * MiniMath côté éditeur (29/11/2026) : la fenêtre vit dans l'éditeur (CompactTipTapEditor, WordEditor), pas dans le
 * ruban : le ruban d'équation disparaît quand l'équation se referme, et elle se referme dès que la fenêtre prend le
 * curseur. La formule est donc reprise par sa position : « Mettre à jour » la remplace à sa place (son numéro \tag{n}
 * gardé), « Insérer » en pose une nouvelle au curseur.
 */
import { Suspense, lazy, useCallback, useState } from 'react';
import type { Editor } from '@tiptap/core';
import { useAuthOptional } from '@/contexts/AuthContext';
import { canUseMiniMath } from '@/lib/features';
import type { MiniMathRequest } from '../word/commands';
import type { MiniMathValue } from './MiniMathDialog';

const MiniMathDialog = lazy(() => import('./MiniMathDialog'));
const TAG_RE = /\s*\\tag\{([^{}]*)\}\s*$/;

export function useMiniMathHost(editor: Editor | null, opts: { enabled?: boolean; atEnd?: () => boolean } = {}) {
  const allowed = canUseMiniMath(useAuthOptional()?.user) && opts.enabled !== false;
  const [req, setReq] = useState<MiniMathRequest | null>(null);
  const open = useCallback((r: MiniMathRequest) => setReq(r), []);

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
      editor.chain().focus(opts.atEnd?.() ? 'end' : undefined).insertMath(latex, display).run();
    }
  };

  const element = req ? (
    <Suspense fallback={null}>
      <MiniMathDialog initial={{ latex: req.latex, display: req.display }} mode={req.pos !== undefined ? 'edit' : 'insert'}
        onSubmit={submit} onClose={() => { setReq(null); if (editor && !editor.isDestroyed) editor.commands.focus(); }} />
    </Suspense>
  ) : null;

  return { allowed, openMiniMath: allowed ? open : undefined, isOpen: !!req, element };
}
