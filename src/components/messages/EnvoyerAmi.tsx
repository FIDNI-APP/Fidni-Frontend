/**
 * « Envoyer à un ami » (04/12/2026) : un contenu, ou une question précise, envoyé aux amis choisis (abonnés mutuels).
 * Sans écriture libre : la carte s'écrit dans les échanges avec chaque ami (le fil garde l'historique), avec le lien vers
 * le contenu ou la question (backend apps/messagerie/amis.py, _dans_le_fil).
 */
import React from 'react';
import toast from 'react-hot-toast';
import { amisApi, raisonRefus } from '@/lib/api/messagerieApi';
import { ChoixContacts } from './parts';
import { t } from '@/i18n';

export interface AEnvoyer { genre: 'contenu' | 'question' | 'liste'; id: number; ancre?: string }

export const EnvoyerAmi: React.FC<{ envoi: AEnvoyer | null; onClose: () => void }> = ({ envoi, onClose }) => (
  <ChoixContacts open={!!envoi} onClose={onClose} action={t('Envoyer')}
    titre={envoi?.genre === 'question' ? t('Envoyer cette question') : envoi?.genre === 'liste' ? t('Envoyer cette liste') : t('Envoyer à un ami')}
    sousTitre={t('Ça reste dans vos échanges.')}
    onValider={async (noms) => {
      if (!envoi) return;
      try {
        const n = await amisApi.envoyer(noms, { genre: envoi.genre, id: envoi.id, ancre: envoi.ancre });
        onClose();
        toast.success(n > 1 ? t('Envoyé à {n} amis.', { n }) : t('Envoyé.'));
      } catch (e) { toast.error(raisonRefus(e, t('Envoi impossible pour le moment.'))); }
    }} />
);
