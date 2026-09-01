# sandcastle-harness

[sandcastle](https://github.com/mattpocock/sandcastle) fait tourner un agent Claude Code
dans un conteneur isolé. Il ne dit rien de ce que l'agent doit faire de son travail — et
laissé à lui-même, l'agent committe sur la branche où il a démarré, enchaîne le ticket
suivant sans changer de branche, et laisse derrière lui du code qu'aucune issue ne
désigne.

Ce dépôt est la couche qui manque : **un flux `issue → branche → PR → tableau`, rendu
impossible à quitter**. Trois hooks git qui refusent la dérive plutôt que de la
déconseiller, un CLI pour tenir un tableau GitHub Projects depuis le conteneur, et un
prompt d'itération à trous.

Il est extrait d'un projet réel — [BetClash](https://github.com/petite-olive-verte/betclash),
dont l'instance complète est dans [`exemples/betclash/`](exemples/betclash/) — et
l'historique de ce dépôt est celui de ce dossier-là.

## Le flux qu'il impose

| Branche | Ce que c'est | Comment elle avance |
|---|---|---|
| `<n>-slug` | une issue, une branche, une PR | l'agent y committe, une fois |
| `develop` | l'intégration : ce que l'agent a produit | la fusion d'une PR d'issue, par l'agent |
| `main` | la production, branche par défaut | **un humain**, quand il fusionne `develop` |

L'agent s'arrête à `develop`. Il y fusionne chaque PR dès qu'elle est verte, puis
enchaîne — aucune relecture ne s'intercale entre deux tickets. Le point de relecture qui
compte est `develop → main`, et il reste humain.

Conséquence à connaître : **les issues ne se ferment pas à la fusion**. GitHub n'honore
les `Closes #n` que sur la branche par défaut. La mention voyage dans le message de
commit et ferme l'issue le jour où elle atteint `main`. Une carte en `Done` avec une
issue encore ouverte est donc l'état normal — elle dit « c'est dans `develop` », pas
« c'est en production ».

## Ce qu'il y a dedans

```
bin/projet          le CLI du tableau : statut · montre · lie · colonnes
git-hooks/          pre-commit · commit-msg · pre-push — les garde-fous
prompt.base.md      le prompt d'itération, à trous
modeles/            ce que tu copies côté projet : main.mts · projet.env · .env.example
exemples/betclash/  une instance complète et réelle : prompt · main.mts · Dockerfile
```

## Installation

Le harnais se monte en `.sandcastle/harness/`, **à côté** de ce qui est propre au projet.
La séparation n'est pas cosmétique : avec un subtree, le dépôt distant *est* le contenu du
dossier. Un subtree posé sur `.sandcastle/` tout entier renverrait ton `prompt.md` à
l'amont à chaque `push`, et voudrait l'écraser à chaque `pull`.

```bash
git remote add harness https://github.com/petite-olive-verte/sandcastle-harness.git
git subtree add --prefix=.sandcastle/harness harness main --squash
```

Puis, côté projet :

```bash
cp .sandcastle/harness/modeles/projet.env    .sandcastle/projet.env    # et remplis PROJET_NUMERO
cp .sandcastle/harness/modeles/main.mts      .sandcastle/main.mts      # et remplis le dépôt, l'image, les hooks
cp .sandcastle/harness/modeles/.env.example  .sandcastle/.env.example
cp .sandcastle/harness/modeles/gitignore     .sandcastle/.gitignore
cp .sandcastle/harness/prompt.base.md        .sandcastle/prompt.md     # et remplis les {{marqueurs}}
```

Tu écris ton propre `Dockerfile` — c'est la couche qui dépend de ta pile.
[`exemples/betclash/Dockerfile`](exemples/betclash/Dockerfile) en montre un complet
(PHP 8.3, Composer, Postgres 16 initialisé au build sous un utilisateur non-root).

L'arborescence obtenue :

```
.sandcastle/
├── harness/        ← le subtree, partagé entre projets
├── prompt.md       ← à toi
├── main.mts        ← à toi
├── Dockerfile      ← à toi
├── projet.env      ← à toi, versionné : aucun secret
└── .env            ← à toi, jamais versionné : les jetons
```

## Les marqueurs de `prompt.base.md`

Le prompt porte le déroulé d'une itération — prendre, griller, spécifier, implémenter,
vérifier, relire, committer, ouvrir la PR, fusionner — et ce déroulé ne dépend pas du
projet. Ce qui en dépend tient en douze trous :

| Marqueur | Ce qu'on y met |
|---|---|
| `{{LABEL}}` | le label qui rend une issue prenable par l'agent (`Sandcastle` chez BetClash) |
| `{{PROPRIETAIRE}}` · `{{DEPOT}}` · `{{PROJET_NUMERO}}` | de quoi interroger le tableau |
| `{{MISSION}}` | ce que le projet construit, en un paragraphe, échéances comprises |
| `{{DOCUMENTATION}}` | la table « quel fichier lire, et quand » — c'est elle qui fait autorité sur les choix |
| `{{ORDRE_DES_TICKETS}}` | comment les tickets s'ordonnent entre eux, s'ils s'ordonnent |
| `{{SLUG}}` · `{{EXEMPLE_BRANCHE}}` | la convention de nom après le numéro d'issue |
| `{{STRATEGIE_DE_TEST}}` | ce qui se teste sans base, ce qui a besoin d'une, et comment l'atteindre |
| `{{VERIFICATIONS}}` | le bloc de commandes qui doit passer avant la revue |
| `{{SKILLS}}` | les skills du dépôt et l'étape où chacune s'invoque |

Le prompt suppose quatre skills dans `.claude/skills/` — griller le ticket, rédiger la
spec, TDD, revue de code — invoquées aux étapes 2, 3, 4 et 6. Elles ne sont pas dans ce
dépôt : elles vivent dans le projet, et l'étape correspondante se retire si tu n'en veux
pas. L'adaptation qui compte, si tu pars des
[skills de Matt Pocock](https://github.com/mattpocock/skills), tient en un point : les
originales attendent qu'un humain réponde. Ici personne ne répondra, et c'est la spec
publiée en commentaire d'issue qui tient ce rôle — écrite avant le premier test, opposée
au code par la revue.

Les expressions `` !`…` `` en tête du prompt sont évaluées par sandcastle dans le
conteneur au début de chaque itération : l'agent lit toujours l'état frais des issues, du
tableau et du dépôt.

## `bin/projet` — le tableau depuis le conteneur

`gh` n'a pas de commande pour « déplace l'issue #12 en Done » : il faut passer par
GraphQL. Ce script emballe ça en une ligne, sans dépendre de `jq` ni de `python` dans
l'image.

```bash
.sandcastle/harness/bin/projet statut 12 "In Progress"
.sandcastle/harness/bin/projet montre 12
.sandcastle/harness/bin/projet lie 12 75      # lie la PR #75 à l'issue #12
.sandcastle/harness/bin/projet colonnes
```

Une issue absente du tableau y est ajoutée au passage : `gh issue create` ne l'y met pas,
et un ticket créé en cours de route se retrouverait invisible.

`lie` existe parce que **GitHub ne pose pas le lien issue → PR quand la PR ne vise pas la
branche par défaut**. La mutation `addCloseIssueReferences` le pose à la main : c'est le
lien de l'encart « Development », celui que le tableau affiche, et il survit au
`--delete-branch` de la fusion. `statut <n> "Done"` le fait tout seul — il retrouve la PR
par le préfixe de branche, sinon par le `Closes #n` du corps — et assigne l'issue au
porteur du projet. Ce que l'agent doit penser à faire, il finit par l'oublier ; on
l'accroche donc au geste qu'il fait de toute façon.

Un raté sur le lien ou l'assignation avertit sans faire échouer la commande : poser la
carte compte plus que ses à-côtés.

La configuration vit dans `.sandcastle/projet.env`, versionné et sans secret. Seul
`PROJET_NUMERO` est obligatoire ; le dépôt se déduit de `gh repo view`, le porteur du
propriétaire du dépôt. `PROJET_PORTEE=organization` pour un tableau d'organisation.

`GH_TOKEN` doit porter la portée `project` en plus de `repo`, sinon l'API répond
« Resource not accessible by personal access token » et le tableau reste figé pendant que
l'agent code et ouvre ses PR.

## `git-hooks/` — la dérive rendue impossible

Le prompt décrivait déjà le flux ; l'agent en est sorti quand même. Trois hooks le
rendent impossible plutôt que déconseillé :

| Hook | Ce qu'il refuse |
|---|---|
| `pre-commit` | un commit sur `develop`, `main`, en HEAD détachée, ou sur une branche qui ne commence pas par `<numéro>-` |
| `commit-msg` | un message qui ne cite pas le `#<numéro>` porté par le nom de la branche |
| `pre-push` | un push vers `develop` ou `main` |

D'où la convention de nom : `gh issue develop <numéro> --name <numéro>-slug`. Le numéro en
tête est la clé que lisent `commit-msg` et `pre-commit`. C'est ce qui attrape le cas
coûteux — l'agent qui passe au ticket suivant sans quitter la branche du précédent voit
son `Closes #3` refusé sur une branche `2-…`.

`main.mts` les copie **hors du dépôt** (`$HOME/.git-hooks-agent`) avant de brancher
`core.hooksPath` dessus. Dans l'arbre de travail ils s'évaporeraient au premier
`gh issue develop` sur une base qui ne les porte pas encore, et le garde-fou tomberait
sans bruit.

Chaque refus explique en français quoi faire à la place : le message est lu par l'agent,
pas par un humain. Rien n'est posé sur le dépôt de l'hôte — les hooks ne s'appliquent que
dans le conteneur. Pour les essayer :

```bash
git -c core.hooksPath=.sandcastle/harness/git-hooks commit -m "…"
```

## Suivre l'amont, et lui renvoyer tes trouvailles

Tu édites les fichiers du harnais là où ils sont, dans ton projet. Ensuite :

```bash
git subtree push --prefix=.sandcastle/harness harness main    # renvoyer une amélioration
git subtree pull --prefix=.sandcastle/harness harness main --squash   # redescendre l'amont
```

Rien n'oblige les deux à rester alignés : un projet peut diverger et ne jamais remonter.

## Limites connues

- **`bin/projet` vise un tableau Projects v2**, pas les projets classiques. Le champ de
  colonnes doit être un `SingleSelect` (`Status` par défaut).
- **La branche d'intégration s'appelle `develop`**, en dur dans les trois hooks, le
  prompt et `main.mts`. La changer, c'est changer les trois.
- **`trouve_la_pr` prend la PR fusionnée de plus grand numéro** qui correspond à l'issue.
  Deux PR pour un même ticket : c'est la dernière qui est liée.
- **Juste après un `lie`, `closedByPullRequestsReferences` renvoie des liens fantômes**
  pendant quelques secondes. Relire côté PR (`closingIssuesReferences`), qui est juste
  tout de suite.
- **Le prompt est en français**, l'agent y répond en français, et les hooks aussi.

## Licence

MIT — voir [LICENSE](LICENSE).
