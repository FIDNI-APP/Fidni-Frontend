// src/lib/features.ts
/**
 * Fonctionnalités en cours de construction : visibles des admins seulement.
 *
 * Parcours n'est pas terminé : il est masqué partout pour les élèves (barre latérale,
 * adresses /learning-path…, API). Pour le publier, passer PARCOURS_PUBLIC à true ici
 * ET dans le .env du backend (PARCOURS_PUBLIC=True).
 */
export const PARCOURS_PUBLIC = false;

export function canSeeParcours(user: { is_superuser?: boolean; is_staff?: boolean } | null | undefined): boolean {
  return PARCOURS_PUBLIC || !!(user?.is_superuser || user?.is_staff);
}

/**
 * Parcours = fonctionnalité Premium (12/11/2026). Aucune offre Premium n'existe encore côté serveur : quand elle
 * existera, l'utilisateur renvoyé par /api/auth/user/ portera `is_premium` (à ajouter au serializer), et seul ce
 * test change. D'ici là : l'équipe, ou un compte marqué `is_premium`. La page s'affiche (menu, /parcours) dès que
 * canSeeParcours est vrai ; ce test décide si son contenu est ouvert ou réservé (PremiumGate).
 */
export function hasParcoursAccess(user: { is_superuser?: boolean; is_staff?: boolean; is_premium?: boolean } | null | undefined): boolean {
  return !!(user?.is_superuser || user?.is_staff || user?.is_premium);
}

/**
 * Messagerie (chat, photos, notes vocales) et appels : ABANDONNÉS le 04/12/2026 (Natsu : « pas besoin de messagerie
 * réelle ni d'appels vidéo, WhatsApp et Instagram font mieux »). Le code reste en sommeil : rien n'est montré ni ouvert,
 * nulle part (ni localhost ni test.fidni.fr). Ce qui reste entre amis : AMIS_ACTIF ci-dessous.
 */
export const MESSAGERIE_ACTIVE = false as boolean;

/**
 * Échanges (04/12/2026, Natsu : « une interface qui ressemble à de la messagerie, mais où l'on ne peut pas écrire »,
 * pour retrouver ce qu'un ami nous a envoyé il y a 5 mois) : la boîte de la messagerie (rail à droite, onglet du bas
 * sur téléphone, /messages) sans texte, photo, vocal ni appel. On n'y fait que deux gestes : envoyer un contenu,
 * lancer un défi ; chaque envoi « Envoyer à un ami » et chaque défi s'y range (le serveur refuse le reste).
 */
export const ECHANGES_ACTIF = true as boolean;

/** La boîte des conversations est-elle montrée (échanges seuls, ou messagerie complète) ? */
export const BOITE_ACTIVE: boolean = MESSAGERIE_ACTIVE || ECHANGES_ACTIF;

/**
 * Entre amis, sans messagerie (04/12/2026) : « Envoyer à un ami » (un contenu ou une question), « Défier des amis »
 * (défi du jour, quiz d'un chapitre ; Membres › Défis) et « Avec des amis » sur un sujet (salle de travail), entre
 * abonnés mutuels, annoncés par la cloche (backend apps/messagerie/amis.py).
 */
export const AMIS_ACTIF = true as boolean;

/**
 * Page Membres (/membres : élèves de son niveau, recherche, fil des abonnements, abonnés, défis) : fermée du 09/11 au
 * 04/12/2026, rouverte avec les gestes entre amis (Natsu : sans elle, personne ne peut se trouver ni s'abonner).
 * Fermée, elle sort du menu et son adresse mène aux discussions (pages/communaute/MembresFerme).
 */
export const MEMBRES_OUVERT: boolean = AMIS_ACTIF;

/** Administrateur ou modérateur : peut modifier ou supprimer tout contenu publié par les membres
 *  (le serveur l'autorise pour le staff : config/permissions.py, IsAuthorOrStaffOrReadOnly). */
export function isModerator(user: { is_superuser?: boolean; is_staff?: boolean } | null | undefined): boolean {
  return !!(user?.is_superuser || user?.is_staff);
}

type RoleUser = { is_superuser?: boolean; is_staff?: boolean; profile?: { user_type?: string } | null } | null | undefined;

/** Création de contenu (exercice, leçon, examen, « Publier sur FIDNI ») : l'équipe seulement pour l'instant
 *  (12/10/2026 ; le serveur refuse aussi : config/permissions.py CanCreateContent). */
export function canCreateContent(user: RoleUser): boolean {
  return isModerator(user);
}

/** MiniMath (29/11/2026) : l'éditeur d'équations de Natsu, façon MathType, dans l'écriture des contenus et des documents.
 *  Administrateurs d'abord, puis ouvert aux enseignants le 03/12/2026 (Natsu : « oui ouverte »). C'est un bouton EN
 *  PLUS : l'équation dans la ligne et ses galeries restent comme avant. */
export function canUseMiniMath(user: RoleUser): boolean {
  return !!user?.is_superuser || isTeacherOrAdmin(user);
}

/** « Mes documents » et outils prof : enseignant déclaré ou équipe (serveur : IsTeacherOrAdmin). */
export function isTeacherOrAdmin(user: RoleUser): boolean {
  return user?.profile?.user_type === 'teacher' || isModerator(user);
}
