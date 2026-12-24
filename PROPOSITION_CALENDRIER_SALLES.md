# Proposition : calendrier et salles (rien n'est encore modifié)

## Calendrier

**Aujourd'hui.** Un seul semestre est écrit dans l'application : début le lundi 7 décembre 2026, 20 semaines
(la dernière : 19 au 24 avril 2027). Une séance cochée est enregistrée avec le numéro de semaine (`0:lun-0`),
les rappels et les cours annulés avec la date.

**Proposé.** Un fichier de données `calendrier.js` (sans outil de construction) :

| Élément | Contenu |
| --- | --- |
| Semestres | identifiant, lundi de début, nombre de semaines (longueur libre) |
| Périodes sans cours | du / au, libellé, type : vacances, férié, pas cours |
| Changements d'horaire | « à partir du lundi … », nouvelle grille |

Règles pour ne rien perdre :

1. Les identifiants actuels du premier semestre (`0:…` à `19:…`) ne changent pas. Un nouveau semestre a son préfixe (`S2:0:…`).
2. L'identifiant d'une semaine est sa position dans le calendrier, vacances comprises : ajouter des vacances plus tard ne décale rien.
3. Le numéro affiché reste le même ; une semaine de vacances est marquée « Vacances » (pas de renumérotation).
4. Une nouvelle grille ne s'applique qu'à partir d'un lundi : les semaines passées gardent l'ancienne.
5. Aucune date n'est inventée : le second semestre et les congés restent vides tant qu'il n'y a pas de source officielle.
   En attendant, « Annuler ce cours » reste disponible.

Mise en œuvre : remplacer dans le script principal la date de début et le nombre de semaines par une lecture de ce
fichier, vérifier que les 20 semaines actuelles s'affichent exactement comme avant, puis seulement ajouter les périodes.
L'export vers l'agenda devra suivre le même fichier.

## Salles

**Aujourd'hui.** Jours pairs : première salle ; jours impairs : seconde (classe A : K11 / K26 ; classe B : K12 / Cave A).
Le PDF du 4 décembre 2026 donne les deux salles de chaque classe mais **pas les jours** : cette règle n'est pas confirmée.
Elle reste inchangée.

**Proposé.** Un choix manuel par jour, et si besoin par cours, avec cette priorité :
salle du cours → salle du jour → règle actuelle. On touche le nom de la salle, on choisit l'une des salles de la classe
ou on en écrit une autre ; « Revenir à la règle par défaut » efface le choix. Stockage dans une nouvelle clé
`ma-semaine-salles` (sur le téléphone). La copie pour WhatsApp et l'agenda utiliseront la salle choisie.

## Ce qu'il faut confirmer

- Quelle salle pour quel jour (auprès du chef de promotion ou de l'appariteur) ?
- Les dates officielles des congés et du second semestre, quand elles sortiront.
- Faut-il garder le même numéro de semaine pendant les vacances (proposé), ou ne compter que les semaines de cours ?
