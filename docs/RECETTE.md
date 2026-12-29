# Recette

`npm test` : 36 tests de l'API sur une vraie base PostgreSQL, dont les scénarios d'acceptation du §14.1 (hors 32).

`apps/web/e2e/parcours.cjs` : parcours dans Chromium sur la pile Docker. `PART=1` et `PART=2` lancent chacun une moitié indépendante, en même temps si besoin.

- Commande en retrait par un invité : options, créneau, total recalculé, suivi, code de retrait
- Alerte de la boutique en temps réel, puis toutes les étapes de la commande
- Livraison avec paiement simulé ; secteur non desservi et boutique proposée à la place
- Coupure réseau pendant l'envoi : une seule commande
- Réservation : demande, confirmation par la boutique, suivi
- Compte : inscription, code, fidélité, adresse, suppression
- Recettes et formations : publication, consultation, demande de place
- Promotion : code copié depuis la bannière, repris à la commande
- Localisation : carte chargée au clic, boutique choisie, itinéraire
- Droits : la cuisine n'accède ni aux paiements ni aux clients
- Hors connexion (scénario 32) : page connue lisible, aucune fausse confirmation
- Site réglé depuis le back-office : texte, menu, accueil, couleur, page créée par blocs, page Contact complétée
- Service client : question, priorité proposée, réponse, relance, clôture, avis
- Parcours clients : modèle, enregistrement, activation, pause, suppression
- Analyses : synthèse, objectifs, prévisions, tableau croisé
- Arabe de droite à gauche, mobile sans débordement, redirections des anciennes adresses

À faire par CIAO CIAO : essais sur les téléphones et tablettes des boutiques, impression, son d'alerte en conditions réelles, lecteur d'écran, paiement réel une fois le prestataire choisi.
