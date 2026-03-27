# SASQ-WASH ULTIMATE

Version avec toutes les dernières retouches demandées.

## Inclus
- vraie carte OpenStreetMap
- bouton GPS dans la carte
- bouton plein écran
- bouton X pour quitter le plein écran
- barre du haut en plein écran :
  - recherche par nom
  - onglet Garages
  - onglet Restaurants
  - filtres + compteurs : Tout / Gris / Suivi / Closé / Pas intéressé / Test 7 jours
- popup complet sur les pins même en plein écran :
  - infos
  - statut/couleur
  - note
  - appeler
  - itinéraire
  - ajouter à mes pins pour résultats gris
- autocomplétion : clic = ajout automatique à tes pins
- clic sur une entreprise dans la liste = la carte se centre sur la pin
- ordre : Recherche -> Carte -> Entreprises -> Rendez-vous
- appui long sur entreprises et rendez-vous = Modifier / Supprimer / Annuler
- mode local ou Firebase

## Logo
Ajoute ton logo ici :
public/logo.png

- recherche automatique modifiée en **Recherche ici** : la recherche garage/restaurant se fait autour du centre actuel de la carte, et non autour de ta localisation

- correctif recherche: la carte mémorise maintenant le centre réel visible et Recherche ici utilise ce centre
- correctif garages auto: requêtes Overpass élargies pour trouver davantage de garages

- bouton **Recherche ici** déplacé à côté du bouton plein écran et du bouton GPS en bas à droite de la carte
