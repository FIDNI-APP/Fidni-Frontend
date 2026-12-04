/**
 * Membres › Défis (04/12/2026, sans messagerie) : lancer le défi du jour ou le quiz d'un chapitre à des amis (abonnés
 * mutuels), puis voir où en est chacun. Le score d'un ami n'apparaît qu'une fois qu'on a fini soi-même (le serveur le
 * cache avant). Les amis sont prévenus par la cloche ; un lien « #defi-<id> » ouvre le défi concerné.
 * Backend : apps/messagerie/amis.py (GET/POST /api/amis/defis/).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { amisApi, raisonRefus, type DefiAmis, type LigneDefi } from '@/lib/api/messagerieApi';
import { ChoixContacts } from '@/components/messages/parts';
import { Avatar, timeAgo } from '@/components/discussions/parts';
import { Section } from '@/components/space/Page';
import { useAuth } from '@/contexts/AuthContext';
import { nomAffiche } from '@/lib/nomAffiche';
import { t } from '@/i18n';

type Quiz = { id: number; nom: string; niveau: number };

/** Où en est un membre, en mots. */
function etat(l: LigneDefi | undefined, genre: string): string {
  if (!l || l.etat === 'pas_encore') return t('Pas encore');
  if (l.etat === 'en_cours') return t('En train de chercher');
  if (l.cache) return t('A fini');
  if (genre === 'jour') {
    if (!l.trouve) return t('Solution vue');
    return l.essais === 1 ? t('Trouvé du premier coup') : t('Trouvé en {n} essais', { n: l.essais ?? 0 });
  }
  return t('{s} / {m}', { s: l.score ?? 0, m: l.max ?? 0 });
}

const CarteDefi: React.FC<{ d: DefiAmis; moi: number; vise: boolean }> = ({ d, moi, vise }) => {
  const parId = Object.fromEntries(d.resultats.map((r) => [r.user, r]));
  const lanceur = d.membres.find((m) => m.id === d.lanceur);
  const peutJouer = !d.moi_fini && !d.termine;
  const caches = d.resultats.some((r) => r.cache);
  return (
    <li id={`defi-${d.id}`} className={`scroll-mt-24 rounded-2xl border bg-white p-4 sm:p-5 ${vise ? 'border-brand' : 'border-line'}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15.5px] font-semibold text-ink">{d.titre}</p>
          <p className="mt-0.5 text-[13px] text-ink-faint">
            {d.lanceur === moi ? t('Lancé par toi') : t('Lancé par {nom}', { nom: nomAffiche(lanceur) })} · {timeAgo(d.created_at)}
          </p>
        </div>
        {peutJouer ? (
          <Link to={d.donnees.url} className="fd-btn-primary min-h-10 shrink-0">{t('Relever le défi')}</Link>
        ) : d.termine && !d.moi_fini ? (
          <span className="shrink-0 text-[13px] text-ink-faint">{t('Terminé')}</span>
        ) : null}
      </div>
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {d.membres.map((m) => {
          const l = parId[m.id];
          const fini = l?.etat === 'fini';
          return (
            <li key={m.id} className="flex items-center gap-3 py-2.5">
              <Avatar user={{ username: m.username, avatar: m.avatar ?? null }} size={30} />
              <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{m.id === moi ? t('Toi') : nomAffiche(m)}</span>
              <span className={`fd-nums shrink-0 text-[13px] ${fini ? 'font-semibold text-brand-hover' : 'text-ink-faint'}`}>{etat(l, d.donnees.genre)}</span>
            </li>
          );
        })}
      </ul>
      {caches && peutJouer && <p className="mt-2 text-[12.5px] text-ink-faint">{t('Fais-le pour voir leurs résultats.')}</p>}
    </li>
  );
};

export const OngletDefis: React.FC = () => {
  const { user } = useAuth();
  const { hash } = useLocation();
  const [liste, setListe] = useState<DefiAmis[] | null>(null);
  const [quiz, setQuiz] = useState<Quiz[]>([]);
  const [erreur, setErreur] = useState(false);
  const [ouvert, setOuvert] = useState(false);
  const [choix, setChoix] = useState<string>('jour');

  const charger = useCallback(() => {
    amisApi.defis().then((r) => { setListe(r.results); setQuiz(r.quiz); setErreur(false); }).catch(() => setErreur(true));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const vise = /^#defi-(\d+)$/.exec(hash)?.[1];
  useEffect(() => {
    if (vise && liste) document.getElementById(`defi-${vise}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [vise, liste]);

  const lancer = async (noms: string[]) => {
    const q = quiz.find((x) => `quiz-${x.id}` === choix);
    try {
      await amisApi.defier(noms, q ? { genre: 'quiz', chapitre: q.id, niveau: q.niveau } : { genre: 'jour' });
      setOuvert(false);
      toast.success(t('Défi envoyé.'));
      charger();
    } catch (e) { toast.error(raisonRefus(e, t('Défi impossible pour le moment.'))); }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-ink-soft">{t('Lance un défi à tes amis, puis compare.')}</p>
        <button type="button" onClick={() => { setChoix('jour'); setOuvert(true); }} className="fd-btn-primary min-h-10">
          {t('Lancer un défi')}
        </button>
      </div>

      {erreur && <p role="alert" className="mt-6 text-[14px] text-ink-soft">{t('La page n’a pas pu se charger. Vérifie ta connexion.')}</p>}

      <div className="mt-8">
        <Section title={t('Défis entre amis')}>
          {liste === null ? (
            <div className="mt-2 h-40 animate-pulse rounded-2xl bg-[#f2f1ee] motion-reduce:animate-none" role="status" aria-label={t('Chargement')} />
          ) : liste.length === 0 ? (
            <p className="py-12 text-center text-[15px] text-ink-soft">{t('Pas encore de défi.')}</p>
          ) : (
            <ul className="mt-2 grid gap-4 lg:grid-cols-2">
              {liste.map((d) => <CarteDefi key={d.id} d={d} moi={Number(user?.id)} vise={vise === String(d.id)} />)}
            </ul>
          )}
        </Section>
      </div>

      <ChoixContacts open={ouvert} onClose={() => setOuvert(false)} titre={t('Lancer un défi')} action={t('Défier')}
        sousTitre={t('Choisis le défi, puis jusqu’à 5 amis.')}
        aide={(
          <label className="mb-4 mt-1 block">
            <span className="mb-1.5 block text-[13px] font-medium text-ink">{t('Le défi')}</span>
            <select value={choix} onChange={(e) => setChoix(e.target.value)}
              className="h-11 w-full rounded-xl border border-line bg-white px-3 text-[14px] text-ink focus:border-brand focus:outline-none">
              <option value="jour">{t('Défi du jour')}</option>
              {quiz.map((q) => <option key={q.id} value={`quiz-${q.id}`}>{t('Quiz : {chapitre}', { chapitre: q.nom })}</option>)}
            </select>
          </label>
        )}
        onValider={lancer} />
    </>
  );
};

export default OngletDefis;
