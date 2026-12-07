// /defis : le défi d'aujourd'hui et les défis précédents. /defis/:date : un défi passé, à retenter (il ne compte plus dans la série).
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, ChevronRight, RotateCcw } from 'lucide-react';
import { DifficultyBars } from '@/components/common/DifficultyBars';
import { DefiPanel, NIVEAU, THEME, dateDefi } from '@/components/defi/DefiPanel';
import { SEO } from '@/components/layout/SEO';
import { Page, PageHeader, Section } from '@/components/space/Page';
import { useAuth } from '@/contexts/AuthContext';
import { ChoixContacts } from '@/components/messages/parts';
import { amisApi, raisonRefus } from '@/lib/api/messagerieApi';
import { AMIS_ACTIF } from '@/lib/features';
import toast from 'react-hot-toast';
import { defiApi, type Defi, type DefiArchive } from '@/lib/api/defiApi';
import { t } from '@/i18n';

const Erreur: React.FC<{ onRetry: () => void; texte: string }> = ({ onRetry, texte }) => (
  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#f0d5d1] bg-[#fbecea] px-4 py-3">
    <p className="flex-1 text-[13.5px] font-medium text-[#a23b34]">{texte}</p>
    <button type="button" onClick={onRetry} className="fd-btn-ghost min-h-10"><RotateCcw className="h-4 w-4" /> {t('Réessayer')}</button>
  </div>
);

export const Defis: React.FC = () => {
  const { isLoading, isAuthenticated } = useAuth();
  // Défier des amis (04/12/2026) : le défi s'écrit dans les échanges avec chacun ; les résultats sont aussi dans Membres › Défis.
  const [defier, setDefier] = useState(false);
  const [defi, setDefi] = useState<Defi | null>(null);
  const [archives, setArchives] = useState<DefiArchive[] | null>(null);
  const [etat, setEtat] = useState<'charge' | 'pret' | 'erreur'>('charge');

  const [archiveError, setArchiveError] = useState(false);
  const [dayAttempt, retryDay] = useState(0);
  const [archiveAttempt, retryArchives] = useState(0);
  useEffect(() => {
    if (isLoading) return;
    let alive = true;
    setEtat('charge');
    defiApi.duJour().then((d) => { if (alive) { setDefi(d); setEtat('pret'); } })
      .catch(() => { if (alive) setEtat('erreur'); });
    return () => { alive = false; };
  }, [isLoading, dayAttempt]);
  useEffect(() => {
    if (isLoading) return;
    let alive = true;
    setArchiveError(false);
    defiApi.archives().then((rows) => { if (alive) setArchives(rows); })
      .catch(() => { if (alive) setArchiveError(true); });
    return () => { alive = false; };
  }, [isLoading, archiveAttempt]);

  return (
    <Page>
      <SEO title="Défi du jour de maths | Fidni" description="Un problème de maths par jour, le même pour tous les niveaux du lycée, avec des indices et la solution." canonicalUrl="/defis" />
      <PageHeader title={t('Défi du jour')} subtitle={t('Un problème par jour, le même pour tous. Bloqué ? Prends un indice.')}
        actions={AMIS_ACTIF && isAuthenticated && defi ? (
          <button type="button" onClick={() => setDefier(true)} className="fd-btn-ghost min-h-10">{t('Défier des amis')}</button>
        ) : undefined} />
      {AMIS_ACTIF && isAuthenticated && (
        <ChoixContacts open={defier} onClose={() => setDefier(false)} titre={t('Défier des amis')} action={t('Défier')}
          sousTitre={t('Ça reste dans vos échanges.')}
          onValider={async (noms) => {
            try {
              await amisApi.defier(noms, { genre: 'jour' });
              setDefier(false);
              toast.success(t('Défi envoyé.'));
            } catch (e) { toast.error(raisonRefus(e, t('Défi impossible pour le moment.'))); }
          }} />
      )}
      <div className="flex flex-col gap-8">
        {etat === 'erreur' ? <Erreur onRetry={() => retryDay((n) => n + 1)} texte={t('Ce défi n’a pas pu se charger. Vérifie ta connexion.')} />
          : etat === 'charge' ? <div className="h-64 animate-pulse rounded-2xl border border-line bg-white" role="status" aria-label={t('Chargement')} />
            : defi ? <DefiPanel key={defi.date} defi={defi} showArchivesLink={false} /> : <p className="rounded-2xl border border-line bg-white p-5 text-[14.5px] text-ink-soft">{t('Pas de défi aujourd’hui. Reviens demain.')}</p>}
        {archiveError && <Erreur onRetry={() => retryArchives((n) => n + 1)} texte={t('Les défis précédents n’ont pas pu se charger.')} />}
        {!!archives?.length && (
          <Section title={t('Défis précédents')} count={archives.length}>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
              {archives.map((a) => (
                <li key={a.date}>
                  <Link to={`/defis/${a.date}`} className="group flex min-h-[60px] items-center gap-3 px-4 py-3 hover:bg-paper focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand">
                    <span className="min-w-0 flex-1">
                      <span dir="auto" lang="fr" className="block break-words text-[15px] font-semibold text-ink group-hover:underline">{a.titre}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12.5px] text-ink-faint">
                        <span>{dateDefi(a.date)}</span> ·
                        <DifficultyBars level={NIVEAU[a.difficulte].level} total={4} size="0.85em" />
                        {t(NIVEAU[a.difficulte].label)} · {t(THEME[a.theme])}
                      </span>
                    </span>
                    {a.statut === 'trouve' && <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand"><Check className="h-3.5 w-3.5" aria-hidden />{t('Trouvé')}</span>}
                    {a.statut === 'rate' && <span className="text-[12.5px] text-ink-faint">{t('Solution vue')}</span>}
                    <ChevronRight className="h-4 w-4 shrink-0 text-ink-faint rtl:rotate-180" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </Page>
  );
};

export const DefiPasse: React.FC = () => {
  const { date = '' } = useParams();
  const { isLoading } = useAuth();
  const [defi, setDefi] = useState<Defi | null>(null);
  const [etat, setEtat] = useState<'charge' | 'pret' | 'absent' | 'erreur'>('charge');

  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (isLoading) return;
    let alive = true;
    setEtat('charge');
    setDefi(null);
    defiApi.detail(date).then((d) => {
      if (alive) { setDefi(d); setEtat('pret'); }
    }).catch((e) => {
      if (alive) setEtat(e.response?.status === 404 ? 'absent' : 'erreur');
    });
    return () => { alive = false; };
  }, [date, isLoading, attempt]);

  return (
    <Page>
      <SEO title={defi ? `${defi.titre} | Défi de maths | Fidni` : 'Défi de maths | Fidni'} description="Un problème de maths pour tous les niveaux du lycée, avec des indices et la solution." canonicalUrl={`/defis/${date}`} />
      <PageHeader back={{ to: '/defis', label: t('Défi du jour') }} title={t('Défi précédent')}
        subtitle={defi && !defi.du_jour ? t('Tu peux encore le chercher, mais il ne compte plus dans ta série.') : undefined} />
      {etat === 'erreur' ? <Erreur onRetry={() => retry((n) => n + 1)} texte={t('Ce défi n’a pas pu se charger. Vérifie ta connexion.')} />
        : etat === 'absent' ? <p className="rounded-2xl border border-line bg-white p-5 text-[14.5px] text-ink-soft">{t('Ce défi n’existe pas.')} <Link to="/defis" className="font-semibold text-brand hover:underline">{t('Voir le défi du jour')}</Link></p>
          : defi ? <DefiPanel key={defi.date} defi={defi} /> : <div className="h-64 animate-pulse rounded-2xl border border-line bg-white" role="status" aria-label={t('Chargement')} />}
    </Page>
  );
};

export default Defis;
