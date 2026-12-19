# Glossaire du domaine

Vocabulaire à utiliser dans le code, les tickets, les tests et les échanges. Spec : issue #1.

| Terme | Définition |
|---|---|
| **Séance** | Une exécution complète (ou abandonnée) de la routine : échauffement éventuel, puis les trois exercices. |
| **Exercice** | L'un des Big Three : **Curl-up**, **Side plank**, **Bird-dog**. |
| **Côté** | Gauche ou droite, pour le Side plank et le Bird-dog. Le Curl-up n'a pas de côté, mais change de jambe à mi-parcours. |
| **Variante** | Une façon plus ou moins difficile de faire un exercice (ex. Side plank sur les genoux). C'est le levier de **difficulté**. |
| **Répétition** | Un maintien effectué. Le nombre de répétitions par côté est le levier de **volume**. |
| **Niveau** | Une position sur l'échelle d'un exercice : une variante et un nombre de répétitions (6, 8 ou 10). |
| **Échelle** | La suite ordonnée des niveaux d'un exercice : 6, 8 puis 10 répétitions pour chaque variante, dans l'ordre des variantes. |
| **Mode entretien** | L'état d'un exercice au dernier niveau de son échelle : plus aucune montée proposée. |
| **Maintien** | La tenue d'une position, 10 s par défaut. Jamais allongé par le plan d'évolution. |
| **Repos** | La pause entre deux maintiens d'un même exercice et d'un même côté (5 s par défaut). |
| **Transition** | Le temps de mise en place lors d'un changement de côté (environ 5 s) ou d'exercice (environ 10 s), pendant lequel la voix annonce la suite. |
| **Échauffement** | L'étape Cat-camel optionnelle en début de séance. |
| **Signal** | Ce que l'app émet pour guider : **bip** (compte à rebours, début, fin), **annonce** vocale, **vibration**. |
| **Sourdine** | Coupe les bips et la voix pendant la séance, en gardant les vibrations. |
| **Ressenti** | La note de fin de séance par exercice terminé : facile, ok ou dur. |
| **Proposition** | Une suggestion du plan d'évolution de monter ou de descendre d'un niveau, à accepter ou refuser. |
| **Plan d'évolution** | Les règles qui produisent les propositions à partir de l'historique. |
| **Historique** | L'ensemble des séances enregistrées et des changements de niveau. |
| **Prise** (port) | Une interface par laquelle le cœur d'app parle au monde extérieur : horloge, signaux, stockage local, dépôt distant. |

## À éviter

- « Série » pour parler d'une répétition : dans l'app, une **répétition** est un maintien, et il n'y a pas de séries.
- « Exercice » pour une variante : le Side plank sur les pieds est une **variante** du même exercice.
