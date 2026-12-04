/**
 * « Envoyer à un ami » (04/12/2026) : un contenu, ou une question précise, envoyé dans la conversation directe avec
 * chacun des amis choisis (abonnés mutuels). La carte est construite par le serveur.
 */
import React from 'react';
import toast from 'react-hot-toast';
import { messagerieApi, raisonRefus } from '@/lib/api/messagerieApi';
import { ChoixContacts } from './parts';
import { chatDock } from './etatChat';
import { t } from '@/i18n';

export interface AEnvoyer { genre: 'contenu' | 'question'; id: number; ancre?: string }

export const EnvoyerAmi: React.FC<{ envoi: AEnvoyer | null; onClose: () => void }> = ({ envoi, onClose }) => (
  <ChoixContacts open={!!envoi} onClose={onClose} action={t('Envoyer')}
    titre={envoi?.genre === 'question' ? t('Envoyer cette question') : t('Envoyer à un ami')}
    onValider={async (noms) => {
      if (!envoi) return;
      try {
        let derniere = 0;
        for (const nom of noms) {
          const c = await messagerieApi.creer([nom]);
          await messagerieApi.partager(c.id, { genre: envoi.genre, id: envoi.id, ancre: envoi.ancre });
          derniere = c.id;
        }
        onClose();
        toast.success(noms.length > 1 ? t('Envoyé à {n} amis.', { n: noms.length }) : t('Envoyé.'));
        if (noms.length === 1 && window.matchMedia('(min-width: 768px)').matches) chatDock.ouvrir(derniere);
      } catch (e) { toast.error(raisonRefus(e, t('Envoi impossible pour le moment.'))); }
    }} />
);
