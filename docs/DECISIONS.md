# Décisions et points à confirmer

## À fournir ou confirmer par CIAO CIAO

- **Prix**, options, allergènes et descriptions des produits : absents du site actuel.
- **Zones, frais et minimums de livraison**, capacités de réservation, délais, règles d'annulation.
- **Fidélité et promotions** : barème, récompenses, expiration.
- **Paiement en ligne** : prestataire et contrat. Seule une passerelle simulée existe. L'adaptateur est à écrire dans `apps/api/src/modules/providers.ts`.
- **SMS** : la passerelle doit accepter `POST {id, to, text}` avec un jeton Bearer, sinon adapter `worker.ts`.
- **Textes juridiques** : mentions légales, confidentialité, CGV. Les pages existent en brouillon.
- **Traductions arabes** : à relire.
- **Recettes** : huit classiques rédigés pour le lancement, ni testés en cuisine ni issus des recettes de fabrication. À faire relire par un pâtissier.
- **Formations** : six programmes types publiés sans date, prix ni intervenant. À retirer si la maison ne les propose pas. Dates, prix et intervenants réels à saisir ; le paiement en ligne des formations n'est pas prévu.
- **Photos** : confirmer les droits sur celles reprises du site actuel.
- **Promotions de fin d'année** : bannières publiées, sans remise. Codes `FETES2026` (10 %, dès 20 DT, 10 DT maximum, jusqu'au 31/12) et `ANNEE2027` (5 DT dès 40 DT, du 1er au 10/01) : exemples, créés inactifs hors démonstration. À activer dans Promotions après accord ; la remise apparaît alors seule sur les bannières.
- **Photos produits** : les 77 photos du site d'origine ont été harmonisées (fond `#fbf8f3`, format 1080 × 900, produit centré), sans retoucher les produits. Nouvelles photos : fond clair, format 6:5, produit centré avec une marge.
- **L’Aouina (Tunis)** : absente du site d'origine. Rue, téléphone (+216 58 424 780) et position viennent d'annuaires, à confirmer. Horaires, photo, prix et services à saisir.
- **Plan d'Ennasria** : la fiche Google liée sur le site d'origine semble correspondre à l'avenue Majida Boulila. À vérifier.
- **Boutiques** : adresses, téléphones et horaires repris du site actuel, à vérifier. Quatre plans Google viennent du site actuel (Ennasria, Sakiet Ezzit, Lafrane, Gabès Beb Bhar). Pour Beb Bhar, Majida Boulila, Gabès Ibn Khaldoun et Mahrès, la carte cherche l'adresse : coller leur vrai plan. Coordonnées GPS à saisir pour les zones par rayon.

## Choix techniques

| Sujet | Choix | Raison |
|---|---|---|
| Accès aux données | TypeORM | Autorisé par le cahier des charges |
| Files d'attente | Tables PostgreSQL (`SKIP LOCKED`) | Pas de Redis à exploiter ; suffisant pour neuf boutiques |
| Temps réel | SSE et `NOTIFY` PostgreSQL | Simple, fonctionne avec plusieurs instances d'API |
| Médias | Volume Docker, réencodage WebP | Stockage objet à prévoir si plusieurs serveurs |
| Montants | Millimes entiers dans le code, `NUMERIC(12,3)` en base | Pas d'erreur d'arrondi |
| Applications mobiles | Site installable (PWA) | Périmètre V1 |
| Caisse / ERP | Événements journalisés, connecteur non fourni | Dépend de l'audit du logiciel de caisse |

## Site piloté par le back-office

- Chaque rubrique est une ligne de `site_settings`, validée côté API (couleurs hexadécimales, images servies par le site, liens internes ou https) car ces valeurs entrent dans la feuille de style et les pages. Seuls les écarts avec l'origine sont enregistrés pour les textes et les messages ; la présentation d'origine est dans `apps/web/lib/site.ts`.
- Les blocs de page sont un `jsonb` typé, pas du HTML libre : aucun script ne peut être inséré.

## Relation client et analyses

À fournir par CIAO CIAO : délais de première réponse, responsable par sujet, parcours à activer et leurs textes, objectifs mensuels par boutique, adresse de l'alerte du matin. Rien n'est fixé d'office.

- Les messages de contact existants sont repris comme demandes par la migration `Relation`.
- Prévision : moyenne pondérée des mêmes jours de semaine, huit semaines au plus, rien avant trois semaines. L'écart moyen constaté est affiché à côté. Fêtes, météo et promotions ne sont pas prises en compte.
- Suggestions du panier, priorité proposée et réponse type suggérée : statistiques et mots-clés, calculés sur le serveur. Aucune donnée client n'est envoyée à un service d'intelligence artificielle.
- « Ont commandé dans les 30 jours » constate une suite, pas une cause.
- Hors périmètre : téléphonie, WhatsApp et réseaux sociaux, réponses rédigées par une IA, commissions et objectifs par vendeur, connexion à des sources de données externes.

## Points connus

- `npm audit` : 7 alertes modérées sur `minimatch` (dépendance indirecte de TypeORM et de l'export Excel). Elles concernent des motifs de fichiers que l'application ne tire jamais d'une saisie utilisateur.
- Pas de test de charge ni d'audit de sécurité externe réalisé.
