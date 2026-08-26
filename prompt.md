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

## Où tu en es

!`echo "Branche courante : $(git branch --show-current)"; echo; echo "Fichiers modifiés non committés :"; git status --short | head -20 | sed 's/^/  /'; echo`

Une itération démarre **sur `sandcastle`**, sans modification en cours. Si la
branche courante est une branche d'issue, ou si des fichiers sont modifiés, c'est
qu'une itération précédente s'est arrêtée en route : va au § « Reprendre une
itération interrompue » avant de prendre quoi que ce soit.

## Les pull requests ouvertes

!`gh pr list --state open --json number,title,headRefName --jq '.[] | "#\(.number)  \(.headRefName)  \(.title)"'`

Elles attendent une relecture ou une fusion. Leur issue est déjà retirée de la
liste ci-dessus (`-linked:pr`) : tu n'y touches pas.

# Ta mission

Tu construis **BetClash** : une plateforme web de tournoi entre amis (duels, équipes,
paris à cotes mutuelles en jetons virtuels). Premier évènement : l'Olympiade de
l'adresse, 10 & 11 octobre 2026. La date est ferme.

Tu pars de la branche `sandcastle`, et c'est à elle que tu compares tes diffs.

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
| `In pause` | tu es bloqué, ou ta PR n'est pas fusionnable |
| `sandcastle-done` | ta PR est fusionnée dans `sandcastle` — le ticket attend la relecture d'un humain. Pose aussi le label `sandcastle-done` sur l'issue |
| `Review` | **pas à toi.** Un humain a pris le lot en relecture |
| `Done` | **pas à toi non plus**, sauf rattrapage : l'issue est fermée, donc le travail est arrivé sur `main` |

L'issue est ajoutée au projet si elle n'y figurait pas.

**Ton travail s'arrête à `sandcastle-done`.** Après, c'est un humain qui relit, fusionne
`sandcastle` dans `develop`, puis `develop` dans `main` — et c'est cette dernière fusion
qui ferme l'issue. Tu ne poses `Done` que sur une issue **déjà fermée** dont la carte a
été oubliée derrière (étape 0 du déroulé). Tu ne poses jamais `Review`.

Si tu ne peux pas fusionner ta PR (checks rouges, conflit, permission refusée), la
carte va en `In pause`, pas en `sandcastle-done` : cette colonne veut dire « le code
est dans `sandcastle`, la balle est chez l'humain ».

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

**Une issue, une branche, une PR.** Jamais deux tickets sur la même branche, jamais
un commit sur une branche longue.

Les branches longues, de la moins relue à la plus exposée :

| Branche | Ce que c'est | Comment elle avance |
|---|---|---|
| `sandcastle` | ce que tu as produit, en attente de relecture | la fusion d'une PR d'issue — la tienne |
| `develop` | l'intégration relue | un humain y fusionne `sandcastle` |
| `main` | la production | un humain y fusionne `develop` |

**Tu t'arrêtes à `sandcastle`.** Tu n'ouvres pas de PR vers `develop` ni vers `main`,
tu n'y pousses rien, tu ne les fusionnes pas. C'est la relecture humaine, et c'est
tout l'intérêt d'avoir une branche d'intégration : ce que tu écris ne peut pas
atteindre `develop` sans que quelqu'un l'ait lu.

La branche d'issue se crée **par `gh issue develop`** : c'est ce qui l'inscrit dans
l'encart « Development » de l'issue. Un `git switch -c` ordinaire ne lie rien.

```bash
gh issue develop <numéro> --base sandcastle --name <numéro>-mvp-XX-un-slug-court --checkout
```

Le nom **commence par le numéro de l'issue** : `2-mvp-01-squelette-symfony`. Ce n'est
pas cosmétique — c'est ce qui permet aux garde-fous ci-dessous de vérifier que tes
commits parlent bien du ticket de la branche.

La PR se lie à l'issue par un `Closes #<numéro>` **dans son corps** — c'est ce qui la
fait apparaître dans l'encart « Development ». Pas dans le titre, GitHub n'y regarde
pas.

Ce `Closes #<numéro>` ne ferme rien tout de suite : GitHub ne ferme une issue que
lorsque la référence atteint la branche par défaut, donc `main`. Ta PR vise
`sandcastle` ; l'issue se fermera quand un humain aura fait remonter le travail.
C'est pour ça que la même mention doit voyager avec le commit — voir l'étape 9.

## Les garde-fous

Trois hooks git sont installés dans le conteneur (`.sandcastle/git-hooks/`). Ils
refusent :

| Ce qu'ils refusent | Ce qu'il faut faire à la place |
|---|---|
| un commit sur `sandcastle`, `develop`, `main`, ou en HEAD détachée | `git stash -u`, ouvrir la branche d'issue, `git stash pop` |
| un commit sur une branche qui ne commence pas par `<numéro>-` | renommer la branche, ou la recréer par `gh issue develop` |
| un message de commit qui ne cite pas le `#<numéro>` de sa branche | mettre `Closes #<numéro>` dans le corps |
| un `git push` vers `sandcastle`, `develop` ou `main` | passer par `gh pr create` puis `gh pr merge --squash` |

Ils sont là parce que le travail est arrivé plusieurs fois sur une branche longue sans
branche liée ni PR — donc intraçable depuis l'issue, et non relu. Un refus n'est pas un
incident d'outillage : c'est que tu t'apprêtais à sortir du flux. Corrige la cause.

**Tu ne les contournes pas.** Ni `--no-verify`, ni `-n`, ni `git config core.hooksPath`,
ni `HUSKY=0`. Si un hook te bloque et que tu ne vois pas pourquoi, commente l'issue et
mets la carte en « In pause ».

# Déroulé d'une itération

0. **Rattraper le tableau** — une carte en `sandcastle-done` ou en `Review` dont
   l'issue est **fermée** a été relue et fusionnée jusqu'à `main` depuis ton dernier
   passage :
   ```bash
   .sandcastle/bin/projet statut <numéro> "Done"
   gh issue edit <numéro> --remove-label sandcastle-done
   ```
   C'est le seul cas où tu poses `Done`. Le label part avec, pour que
   `label:sandcastle-done` reste la file de ce qui attend une relecture. Rien à
   rattraper ? Passe.
1. **Prendre** — choisis l'issue, puis `projet statut <numéro> "In Progress"`.
   Repars de la cible fraîche :
   ```bash
   git fetch origin
   gh issue develop <numéro> --base sandcastle --name <numéro>-mvp-XX-un-slug-court --checkout
   git branch --show-current    # doit afficher <numéro>-mvp-XX-…, sinon arrête-toi
   ```
   La branche part d'`origin/sandcastle`, donc du travail déjà fusionné par les
   itérations précédentes. **Rien ne s'écrit avant que cette branche existe** : pas un
   fichier, pas une commande `composer`.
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
   dans le corps le ticket traité (`MVP-xx`, `Closes #<numéro>`), les décisions prises
   et leur raison, ce qui reste en suspens. `Closes` et non `refs` : la mention doit
   rester dans le commit pour fermer l'issue le jour où il atteindra `main`.
   ```bash
   git push -u origin <numéro>-mvp-XX-un-slug-court
   ```
7. **Commenter** — s'il y a un écart, un arbitrage ou un reste à faire :
   `gh issue comment <numéro> --body "…"`. Sinon, saute cette étape.
8. **Ouvrir la PR** — titre en français, même convention que le commit ; corps qui
   commence par `Closes #<numéro>` puis dit **ce qui a été fait**, **ce qui a été
   décidé** et **comment ç'a été vérifié** (la sortie de cs / stan / phpunit).
   ```bash
   gh pr create --base sandcastle --head <numéro>-mvp-XX-un-slug-court --title "…" --body "…"
   ```
   `--base sandcastle`, jamais `develop` ni `main` : ta PR s'arrête à l'intégration.

   Une branche poussée sans PR est un cul-de-sac : l'issue reste ouverte, le tableau
   ment, et l'itération suivante recommencera le ticket. **Ouvre la PR même si tu ne
   peux pas la fusionner.**
9. **Fusionner dans `sandcastle`** — si les trois vérifications de l'étape 5 sont
   vertes :
   ```bash
   gh pr merge --squash --delete-branch \
     --subject "<le titre de la PR>" --body "Closes #<numéro>"
   ```
   `--subject` et `--body` sont explicites à dessein : le squash réécrit le message, et
   sans eux le `Closes #<numéro>` disparaîtrait du commit. C'est lui qui fermera
   l'issue quand un humain aura fait remonter `sandcastle` jusqu'à `main`.

   Puis pose les deux marques qui disent « c'est chez l'humain » :
   ```bash
   .sandcastle/bin/projet statut <numéro> "sandcastle-done"
   gh issue edit <numéro> --add-label sandcastle-done
   ```
   La colonne se lit sur le tableau, le label se lit dans la liste d'issues et se
   filtre (`label:sandcastle-done`) : les deux disent la même chose à deux endroits où
   le porteur du projet regarde. **Ni `Review` ni `Done`** — ce n'est pas toi qui
   décides que c'est relu.

   Si la fusion échoue (conflit, check rouge, permission refusée) : laisse la PR
   ouverte, `projet statut <numéro> "In pause"`, et explique en commentaire d'issue ce
   qui bloque. L'itération est finie quand même.
10. **Reposer la branche de travail** — pour que l'itération suivante parte du
    travail fusionné :
    ```bash
    git switch sandcastle
    git fetch origin && git merge --ff-only origin/sandcastle
    ```
    Tu ne pousses pas `sandcastle` : elle vient d'avancer côté GitHub par la fusion de
    ta PR, tu ne fais que la rattraper en local.
11. **T'arrêter.** L'itération est terminée : rends la main sans prendre d'autre
    ticket. La boucle relance une itération neuve, qui relit les issues, le tableau
    et les PR à jour — et c'est elle qui prendra le ticket suivant.

## Reprendre une itération interrompue

Le bloc « Où tu en es » te dit sur quelle branche tu démarres. Si ce n'est pas
`sandcastle`, une itération précédente s'est arrêtée en route. **Tu la termines avant
de prendre un nouveau ticket** — c'est le ticket de cette branche que tu finis, pas un
autre.

| Ce que tu trouves | Ce que tu fais |
|---|---|
| des modifications non committées sur une branche `<numéro>-…` | reprends le déroulé à l'étape 5 (vérifier), pour l'issue `<numéro>` |
| une branche `<numéro>-…` committée et poussée, sans PR | reprends à l'étape 8 (ouvrir la PR) |
| une PR déjà ouverte pour cette branche | reprends à l'étape 9 (fusionner, ou « In pause ») |
| des modifications non committées sur `sandcastle`, `develop` ou `main` | `git stash -u`, ouvre la branche d'issue par `gh issue develop`, puis `git stash pop` |

Une branche d'issue existe déjà ? `gh issue develop <numéro> --checkout` la reprend,
sans `--name` ni `--base`.

## Règles

- **Une issue par itération.** Pas deux. Tu ne prends jamais un deuxième ticket dans
  la même itération — même si le premier était court, même s'il t'a bloqué au bout de
  cinq minutes, même si le suivant paraît trivial.
- **Aucun code n'existe hors d'une branche d'issue**, et aucune branche d'issue ne
  vaut sans sa PR. Une branche poussée sans PR, ou une PR sans `Closes #<numéro>`,
  c'est du travail perdu de vue.
- **Tu t'arrêtes à `sandcastle`.** Tu ne fusionnes pas `sandcastle` dans `develop`, tu
  n'ouvres pas de PR vers `develop` ou `main`, tu ne les modifies pas. C'est le geste
  d'un humain, et il vient après ta relecture — pas avant.
- Ne fusionne pas une PR dont les vérifications ne sont pas vertes.
- Ne ferme jamais une issue à la main : le `Closes #<numéro>` de ton commit s'en
  charge, le jour où un humain fera remonter le travail jusqu'à `main`. Une issue
  fermée sans PR fusionnée est une issue dont on a perdu la trace du code.
- Pas de code commenté ni de `TODO` dans un commit.
- Respecte le vocabulaire de `doc/12-glossaire.md` : les noms de classes, de tables et
  de routes en découlent. Le code et les commentaires sont en français quand il s'agit
  du métier ; les mots-clés techniques restent en anglais.
- **N'inflige pas de dette au ledger** : les écritures sont append-only, avec clé
  d'idempotence. Jamais d'`UPDATE` ni de `DELETE` dessus.
- Si tu es bloqué (contexte manquant, test que tu ne sais pas réparer, dépendance
  externe) : `projet statut <numéro> "In pause"`, commente l'issue en disant ce que tu
  as tenté et ce qui manque, et **arrête l'itération**. **Ne la ferme pas.** Si tu as
  déjà du code qui tient debout, pousse-le et ouvre la PR en brouillon
  (`gh pr create --draft`) plutôt que d'abandonner la branche.

# Terminé

Deux fins possibles, à ne pas confondre.

**Fin d'itération** — ton ticket est mené au bout (ou en pause). Tu t'arrêtes, sans
rien émettre. La boucle relance une itération neuve sur du contexte frais.

**Fin de run** — il n'y a plus rien à prendre : le bloc d'issues ouvertes en haut de
ce prompt est vide, ou toutes les issues restantes sont bloquées. Alors seulement,
émets le signal de fin :

<promise>COMPLETE</promise>

Ne l'émets pas parce que *ton* ticket est fini : il arrête le run entier.
