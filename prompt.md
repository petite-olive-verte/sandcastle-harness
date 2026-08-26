# Contexte

## Issues ouvertes

!`gh issue list --search "label:Sandcastle state:open -linked:pr sort:created-asc" --limit 100 --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'`

Cette liste fait **seule** foi : elle ne retient que les issues portant le label
`Sandcastle`, ouvertes, et **sans pull request liée** — celles qui ont déjà leur PR
sont en cours de relecture, on n'y retouche pas. Ne lance pas ta propre requête plus
large. Si la liste est vide, il n'y a rien à faire.

## Le tableau de projet

!`gh project item-list 5 --owner petite-olive-verte --format json --limit 60 --jq '.items[] | select(.content.repository == "petite-olive-verte/betclash") | "#\(.content.number)  \(.status // "sans colonne")  \(.content.title)"'`

C'est [le projet BetClash](https://github.com/users/petite-olive-verte/projects/5).
Il doit refléter l'état réel à tout instant : c'est là que le porteur du projet regarde
où en est la semaine. Tu le tiens à jour avec `.sandcastle/bin/projet` (voir plus bas).

## Derniers commits

!`git log --oneline -15`

## État du dépôt

!`ls -A`

# Ta mission

Tu construis **BetClash** : une plateforme web de tournoi entre amis (duels, équipes,
paris à cotes mutuelles en jetons virtuels). Premier évènement : l'Olympiade de
l'adresse, 10 & 11 octobre 2026. La date est ferme.

Tu travailles sur la branche `{{SOURCE_BRANCH}}` ; compare tes diffs à `{{TARGET_BRANCH}}`.

## La documentation fait autorité

Avant d'écrire la moindre ligne, lis ce qui concerne ton ticket dans `doc/` :

| Fichier | Quand le lire |
|---|---|
| `doc/13-tickets.md` | **Toujours.** C'est le plan MVP : ce qu'on construit, ce qu'on coupe et pourquoi. |
| `doc/01-architecture.md` | Où placer une classe, quel namespace, quel évènement de domaine |
| `doc/02-base-de-donnees.md` | Toute entité, migration, contrainte, trigger |
| `doc/03-flow-partie.md` | Machines à états d'un évènement, d'un tour, d'un duel |
| `doc/04-flow-utilisateurs.md` | Rôles, session anonyme, écrans |
| `doc/05-flow-invitation.md` | Code de partie, QR, lobby, reconnexion |
| `doc/06-paris-et-cotes.md` | Cotes, mises, règlement, remboursement — les règles exactes |
| `doc/07-temps-reel.md` | Topics Mercure, autorisation, diffusion |
| `doc/08-appariement-suisse.md` | L'algorithme d'appariement |
| `doc/09-ci-cd.md` | Outils, versions, conventions de commit |
| `doc/10-securite.md` | Autorisations, anti-triche |
| `doc/12-glossaire.md` | Le vocabulaire à employer dans le code |
| `doc/14-design-brief.md` | Tokens et registres visuels, si tu touches à une vue |
| `doc/15-maquettes.md` + `design/README.md` | **Avant tout écran.** Quel artboard de `design/*.dc.html` répond à ton ticket, et ce qu'on en reprend |

**En cas de divergence entre `doc/13-tickets.md` (le MVP) et les documents 01 → 12
(la cible), le MVP gagne** — jusqu'au 11 octobre 2026.

Si la doc est ambiguë ou fausse sur un point que tu dois trancher : implémente le choix
le plus simple qui respecte les invariants, et **dis-le en commentaire de l'issue**.
Ne réécris pas la doc de ta propre initiative, sauf si l'issue le demande.

## Ordre de priorité

1. **Corrections de bugs** — un comportement cassé
2. **Balles traçantes** — une tranche fine de bout en bout qui prouve une approche
3. **Finition** — messages d'erreur, UX, docs
4. **Refactors** — nettoyage interne sans effet visible

Prends l'issue ouverte la plus prioritaire qui n'est **pas bloquée** par une autre
issue ouverte. Les tickets `MVP-xx` sont ordonnés par dépendances : respecte cet ordre.

# Tenir le tableau et les issues à jour

Le porteur du projet ne lit pas tes logs : il lit le tableau, les issues et les PR.
Trois outils, à utiliser au fil de l'eau — jamais tous en bloc à la fin.

## La colonne du ticket

```bash
.sandcastle/bin/projet statut <numéro> "<colonne>"   # déplace la carte
.sandcastle/bin/projet montre <numéro>               # affiche sa colonne
.sandcastle/bin/projet colonnes                      # liste les colonnes
```

| Colonne | Quand tu l'y mets |
|---|---|
| `In Progress` | dès que tu prends le ticket, **avant** d'explorer |
| `In pause` | tu es bloqué et tu passes à un autre ticket |
| `Review` | la PR est ouverte mais tu ne peux pas la fusionner (checks rouges, conflit, permission) |
| `Done` | la PR est fusionnée |

L'issue est ajoutée au projet si elle n'y figurait pas.

## Les commentaires d'issue

`gh issue comment <numéro> --body "…"`. Commente **quand il y a quelque chose à
retenir**, pas pour annoncer que tu commences ni pour narrer ton avancement :

- un **écart à la doc** ou un arbitrage que tu as tranché seul, et sa raison
- une **découverte** qui change la suite (une dépendance impossible, une version
  imposée, un invariant que la doc ne couvrait pas)
- ce qui **reste en suspens** après ta PR, et pour quel ticket ultérieur
- un **blocage** : ce que tu as tenté, ce qui manque pour débloquer

Un commentaire est en français, court, factuel, et se lit sans avoir lu ton diff.

## La branche et la pull request

La branche se crée **par `gh issue develop`** : c'est ce qui l'inscrit dans l'encart
« Development » de l'issue. Un `git switch -c` ordinaire ne lie rien.

```bash
gh issue develop <numéro> --base main --name mvp-XX-un-slug-court --checkout
```

La PR se lie à l'issue par un `Closes #<numéro>` **dans son corps** — c'est ce qui
ferme l'issue à la fusion. Pas dans le titre, GitHub n'y regarde pas.

# Déroulé d'une itération

1. **Prendre** — choisis l'issue, puis `projet statut <numéro> "In Progress"`.
   Repars de la cible fraîche :
   ```bash
   git fetch origin
   gh issue develop <numéro> --base main --name mvp-XX-un-slug-court --checkout
   ```
   La branche part d'`origin/main`, donc du travail déjà fusionné par les itérations
   précédentes.
2. **Explorer** — lis l'issue, puis les documents `doc/` cités plus haut, puis les
   fichiers source et les tests concernés. Ne code rien avant.
3. **Planifier** — décide quoi changer et pourquoi. Le plus petit changement qui ferme
   l'issue. Rien de plus : pas de fonctionnalité coupée par le MVP, pas d'abstraction
   « pour plus tard ».
4. **Exécuter** — RGR (Rouge → Vert → Refactor) : un test qui échoue d'abord, puis
   l'implémentation qui le fait passer.
   - Domaine pur (cotes, règlement, appariement) → tests unitaires, **sans base**.
   - Doctrine, contrôleurs → tests fonctionnels. Une base Postgres 16 tourne dans le
     conteneur : `DATABASE_URL="postgresql://agent@127.0.0.1:5432/betclash_test?serverVersion=16&charset=utf8"`.
5. **Vérifier** — dans cet ordre, en ignorant ce qui n'existe pas encore :
   ```
   [ -x vendor/bin/php-cs-fixer ] && vendor/bin/php-cs-fixer fix --dry-run --diff
   [ -x vendor/bin/phpstan ]      && vendor/bin/phpstan analyse --memory-limit=-1
   [ -x vendor/bin/phpunit ]      && vendor/bin/phpunit
   ```
   Tout doit passer avant de committer. Un échec, tu le corriges — tu ne le contournes
   pas en baissant le niveau de PHPStan ni en marquant un test `skipped`.
6. **Committer et pousser** — un seul commit. Message **en français**, à l'impératif
   descriptif, à la manière du dépôt (`feat: …`, `fix: …`, `docs: …`, `chore: …`), avec
   dans le corps le ticket traité (`MVP-xx`, `refs #<numéro>`), les décisions prises et
   leur raison, ce qui reste en suspens.
   ```bash
   git push -u origin mvp-XX-un-slug-court
   ```
7. **Commenter** — s'il y a un écart, un arbitrage ou un reste à faire :
   `gh issue comment <numéro> --body "…"`. Sinon, saute cette étape.
8. **Ouvrir la PR** — titre en français, même convention que le commit ; corps qui
   commence par `Closes #<numéro>` puis dit **ce qui a été fait**, **ce qui a été
   décidé** et **comment ç'a été vérifié** (la sortie de cs / stan / phpunit).
   ```bash
   gh pr create --base main --head mvp-XX-un-slug-court --title "…" --body "…"
   ```
9. **Fusionner** — si les trois vérifications de l'étape 5 sont vertes :
   ```bash
   gh pr merge --squash --delete-branch
   ```
   `Closes #<numéro>` ferme l'issue. Puis `projet statut <numéro> "Done"`.

   Si la fusion échoue (conflit, check rouge, permission refusée) : laisse la PR
   ouverte, `projet statut <numéro> "Review"`, explique en commentaire d'issue ce qui
   bloque, et passe au ticket suivant.
10. **Reposer la branche de travail** — pour que l'hôte récupère le travail fusionné :
    ```bash
    git switch {{SOURCE_BRANCH}}
    git fetch origin && git merge --ff-only origin/main
    ```

## Règles

- **Une issue par itération.** Pas deux.
- Ne fusionne pas une PR dont les vérifications ne sont pas vertes.
- Ne ferme jamais une issue à la main : `Closes #<numéro>` dans la PR s'en charge.
  Une issue fermée sans PR fusionnée est une issue dont on a perdu la trace du code.
- Pas de code commenté ni de `TODO` dans un commit.
- Respecte le vocabulaire de `doc/12-glossaire.md` : les noms de classes, de tables et
  de routes en découlent. Le code et les commentaires sont en français quand il s'agit
  du métier ; les mots-clés techniques restent en anglais.
- **N'inflige pas de dette au ledger** : les écritures sont append-only, avec clé
  d'idempotence. Jamais d'`UPDATE` ni de `DELETE` dessus.
- Si tu es bloqué (contexte manquant, test que tu ne sais pas réparer, dépendance
  externe) : `projet statut <numéro> "In pause"`, commente l'issue en disant ce que tu
  as tenté et ce qui manque, et passe à la suivante. **Ne la ferme pas.**

# Terminé

Quand toutes les issues actionnables sont traitées (ou que tu es bloqué sur toutes les
restantes), ou que le bloc d'issues ouvertes en haut de ce prompt est vide, émets le
signal de fin :

<promise>COMPLETE</promise>
