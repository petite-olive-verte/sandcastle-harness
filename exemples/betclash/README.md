# Agents sandcastle sur BetClash

[sandcastle](https://github.com/mattpocock/sandcastle) fait tourner un agent Claude Code
dans un conteneur isolé. Ici il travaille depuis la branche d'intégration `develop`, où il
fusionne ses tickets **un par un, en continu, sans attendre de relecture** — et **rien de
ce qu'il produit n'atteint `main` sans qu'un humain l'ait relu**.

```bash
git switch main      # l'hôte ne doit pas avoir `develop` sous la main
npm run sandcastle
```

Pourquoi `git switch main` d'abord : le run sort `develop` dans un worktree sous
`.sandcastle/worktrees/`, et git refuse de sortir la même branche deux fois. `main.mts`
le vérifie avant de démarrer le conteneur et te le dit en une ligne. Ton arbre de travail
n'est jamais touché par un run.

## Les branches

| Branche | Ce que c'est | Comment elle avance |
|---|---|---|
| `<n>-mvp-XX-slug` | une issue, une branche, une PR | l'agent y committe, une fois |
| `develop` | l'intégration : ce que l'agent a produit | la fusion d'une PR d'issue, par l'agent |
| `main` | la production, branche par défaut | **toi**, quand tu fusionnes `develop` |

L'agent s'arrête à `develop`. Il y fusionne chaque PR d'issue dès qu'elle est verte, puis
enchaîne le ticket suivant : **aucune relecture ne s'intercale entre deux tickets**. Il
n'ouvre pas de PR vers `main`, ne pousse directement sur aucune des deux branches longues,
et ne pose jamais une carte en `Review`.

Il n'y a pas de branche d'attente entre `develop` et l'agent. Il y en a eu une —
`sandcastle` — et elle a été retirée : elle imposait un geste humain entre chaque lot,
alors que le point de relecture qui compte est `develop` → `main`.

Les issues, elles, ne se ferment qu'en arrivant sur `main` : GitHub n'honore les
`Closes #n` que sur la branche par défaut. D'où le `gh pr merge --squash --body
"Closes #n"` de l'agent — la mention reste dans le commit et voyage avec lui jusqu'à
`main`, où elle ferme l'issue. Une carte en **Done** avec une issue encore ouverte est
donc normale : elle dit « c'est dans `develop` », pas « c'est en production ».

## Ce qu'il fait

`main.mts` lance une **boucle simple** : à chaque itération l'agent lit les issues ouvertes
portant le label `Sandcastle`, en prend **une**, et la mène jusqu'au bout. Trois itérations
par défaut (`maxIterations`).

Une itération, vue de GitHub :

| Étape | Trace laissée |
|---|---|
| L'agent prend le ticket | la carte passe en **In Progress** sur le [tableau](https://github.com/users/petite-olive-verte/projects/5) |
| Il ouvre sa branche | `gh issue develop --base develop` → `2-mvp-01-squelette-symfony` apparaît dans l'encart « Development » de l'issue |
| Il se fait griller | un sous-agent adversarial attaque le ticket ; rien n'en sort sur GitHub, mais les décisions passent dans la spec |
| Il écrit la spec | commentaire d'issue : problème, solution, récits, décisions, **seams de test**, hors-périmètre |
| Il déclare ses angles morts | second commentaire « À trancher par un humain » — les hypothèses que `doc/` ne couvrait pas |
| Il code en TDD | rouge → vert, aux seams que la spec a nommés, une tranche verticale à la fois |
| Il se fait relire | deux sous-agents parallèles, axes **Standards** et **Spec** ; l'axe Spec peut le renvoyer coder, deux fois au plus |
| Il committe | un commit, message en français, `Closes #<numéro>` |
| Il ouvre la PR | `--base develop`, corps en `Closes #<numéro>` + le verdict des deux axes, donc PR ↔ issue liées |
| Les vérifications passent | `gh pr merge --squash` dans `develop` → carte en **Done**, et l'itération suivante démarre sur le ticket d'après |
| Elles ne passent pas | la PR reste ouverte, carte en **In pause**, le pourquoi en commentaire |
| Il est bloqué | carte en **In pause**, commentaire, et l'itération s'arrête là — le ticket suivant est pour l'itération suivante |
| **Toi**, quand ça t'arrange | tu relis `develop` et tu la fusionnes dans `main` ; les issues se ferment toutes seules |

Les issues sont la projection de [`doc/13-tickets.md`](../doc/13-tickets.md) — le plan MVP.
Elles sont ordonnées par dépendances : `MVP-01` avant `MVP-02`, etc. Le tableau de projet
en est le miroir : **c'est là qu'on lit où en est la semaine**, pas dans les logs.

Le prompt filtre sur `-linked:pr` : une issue qui a déjà sa PR n'est plus proposée, même
si elle est encore ouverte. C'est ce qui évite qu'une PR en attente de relecture soit
refaite à l'itération suivante.

`prompt.md` est ce que l'agent reçoit. Il y trouve la table des documents `doc/` à lire
selon le ticket, le déroulé attendu en onze étapes, et les règles du dépôt.
**C'est le fichier à ajuster quand l'agent dérive** — pas le code.

## Les skills

Le déroulé n'est plus « code, teste, committe ». Quatre skills, commitées dans
[`.claude/skills/`](../.claude/skills/), portent chacune une étape :
`griller-le-ticket`, `rediger-la-spec`, `tdd`, `revue-de-code`. Le prompt dit
**quand** les invoquer ; elles disent **comment**.

Elles sont commitées à dessein : le conteneur bind-monte un worktree git, qui ne
contient que les fichiers suivis. Une skill non commitée n'existe pas pour l'agent.

Elles viennent des [skills de Matt Pocock](https://github.com/mattpocock/skills)
(MIT), adaptées sur un point : les originales attendent qu'un humain réponde,
valide, confirme — et le conteneur n'a personne. **La spec écrite dans l'issue tient
ce rôle.** Elle est publiée avant le premier test, elle nomme les seams, et c'est
elle que la revue finale oppose au code. Ce qu'aucune spec ne peut couvrir part dans
un commentaire « À trancher par un humain », séparé exprès — c'est celui-là que tu
lis en premier.

Le raisonnement complet est dans [`.claude/skills/README.md`](../.claude/skills/README.md).

Ça coûte : deux sous-agents pour le grill, deux pour la revue, plus les
allers-retours éventuels. Une itération est nettement plus longue qu'avant. Si un
run doit être court, baisse `maxIterations` — ne rogne pas le pipeline.

## `harness/` — le harnais, partagé avec d'autres projets

`bin/projet` et les trois hooks ne sont plus propres à BetClash : ils vivent dans
[sandcastle-harness](https://github.com/petite-olive-verte/sandcastle-harness) et sont
montés ici en subtree. Ce qui reste à BetClash est autour : `prompt.md`, `main.mts`,
`Dockerfile`, `projet.env`.

```bash
git subtree pull --prefix=.sandcastle/harness harness main --squash   # redescendre l'amont
git subtree push --prefix=.sandcastle/harness harness main            # y renvoyer une amélioration
```

Le remote s'ajoute une fois par clone :

```bash
git remote add harness https://github.com/petite-olive-verte/sandcastle-harness.git
```

Tu édites les fichiers de `harness/` là où ils sont ; c'est le `subtree push` qui décide
si l'amélioration remonte. Rien n'oblige les deux à rester alignés.

Le harnais lit sa configuration dans `.sandcastle/projet.env` — versionné, sans secret.
Ici, une seule ligne : le numéro du tableau. Le dépôt et le porteur se déduisent du dépôt
courant.

## `harness/bin/projet` — la carte du tableau

Le tableau de projet n'a pas de CLI dans `gh` pour « déplace l'issue #12 en Done » : il
faut passer par GraphQL. `bin/projet` emballe ça en une ligne, et c'est ce que le prompt
demande à l'agent d'appeler.

```bash
.sandcastle/harness/bin/projet statut 12 "In Progress"
.sandcastle/harness/bin/projet montre 12
.sandcastle/harness/bin/projet lie 12 75         # lie la PR #75 à l'issue #12
.sandcastle/harness/bin/projet colonnes          # Todo · In Progress · In pause · Done · Review
```

`lie` est là parce que GitHub ne pose pas ce lien tout seul chez nous : il n'honore les
`Closes #n` que pour une PR visant la branche par défaut, et les nôtres visent
`develop`. Une carte en `Done` ne dit alors plus *par quoi* elle a été faite. `lie`
appelle `addCloseIssueReferences`, la mutation qui remplit l'encart « Development » —
c'est le lien que GitHub aurait posé lui-même, et il survit au `--delete-branch`. La
commande est idempotente : rappelée sur un couple déjà lié, elle ne fait rien.

`statut … "Done"` retrouve la PR par la convention de branche, appelle `lie`, et assigne
l'issue au porteur du projet (`PROJET_PORTEUR`, `petite-olive-verte` par défaut) : une
carte en `Done` sans personne dessus ne dit plus à qui revient la suite.

Les colonnes, et à qui appartient chacune :

| Colonne | Qui la pose | Ce qu'elle dit |
|---|---|---|
| `Todo` | toi | le ticket attend |
| `In Progress` | l'agent | il l'a pris |
| `In pause` | l'agent | bloqué, ou PR non fusionnable |
| `Done` | l'agent | fusionné dans `develop` — l'issue reste ouverte jusqu'à `main` |
| `Review` | toi | tu as pris `develop` en relecture avant de la fusionner |

`Review` est après `Done` à dessein : les colonnes se lisent dans l'ordre du temps, et la
relecture humaine vient **après** que l'agent a fusionné dans `develop`. « Done » veut dire
« l'agent en a fini », pas « c'est en production ».

Une issue absente du tableau y est ajoutée au premier `statut` — un ticket créé après coup
n'est donc jamais perdu de vue. `montre` ne modifie rien.

Le script ne dépend que de `gh` (il utilise `gh api graphql --jq`, pas `jq`). Le projet
visé se règle par `PROJET_NUMERO`, `PROJET_PROPRIETAIRE`, `PROJET_DEPOT`.

## `harness/git-hooks/` — le flux branche → PR, en dur

Le prompt a décrit ce flux dès le départ ; l'agent en est sorti quand même. Il a
committé sur sa branche de départ, puis enchaîné le ticket suivant sur la branche du
précédent : du code sur une branche longue sans branche liée ni pull request, et un
tableau qui affichait « In Progress » sur un ticket déjà écrit.

Trois hooks git, copiés par `onSandboxReady` hors du dépôt (`$HOME/.git-hooks-betclash`,
puis `git config core.hooksPath`), rendent la dérive impossible plutôt que déconseillée.
Hors du dépôt, parce que l'agent change de branche à chaque itération : des hooks restés
dans l'arbre de travail s'évaporeraient au premier `gh issue develop` sur une base qui ne
les porte pas encore, et le garde-fou tomberait sans bruit.

| Hook | Ce qu'il refuse |
|---|---|
| `pre-commit` | un commit sur `develop`, `main`, en HEAD détachée, ou sur une branche qui ne commence pas par `<numéro>-` |
| `commit-msg` | un message qui ne cite pas le `#<numéro>` porté par le nom de la branche |
| `pre-push` | un push vers `develop` ou `main` |

D'où la convention de nom : `gh issue develop <numéro> --name <numéro>-mvp-XX-slug`.
Le numéro en tête n'est pas cosmétique, c'est la clé que lisent `commit-msg` et
`pre-commit`. C'est ce qui attrape le cas coûteux : l'agent qui passe à MVP-02 sans
quitter la branche de MVP-01 voit son `refs #3` refusé sur une branche `2-…`.

Chaque refus explique en français quoi faire à la place — le message est lu par
l'agent, pas par un humain. Le prompt lui interdit `--no-verify`.

Les hooks ne s'appliquent **que dans le conteneur** : rien n'est posé sur le dépôt de
l'hôte. Pour les essayer :

```bash
git -c core.hooksPath=.sandcastle/harness/git-hooks commit -m "…"
```

## Après un run — ce qu'il te reste à faire

L'agent a fusionné ses PR dans `origin/develop` et posé ses cartes en **Done**. Rien n'a
bougé sur `main` : c'est ton tour, quand ça t'arrange — l'agent n'attend pas après toi
pour continuer.

```bash
git fetch origin
git log --oneline origin/main..origin/develop           # ce qu'il a produit
gh pr create --base main --head develop --title "…" --body "…"
```

La file de ce qui attend ta relecture, ce sont les issues **fermées côté agent mais
encore ouvertes** — celles dont la carte est en **Done** :

```bash
gh issue list --state open --search "label:Sandcastle linked:pr"
```

Tu relis, tu passes les cartes en **Review** si tu veux marquer que tu t'y es mis, puis
tu fusionnes `develop` dans `main` quand ça te va. Les `Closes #n` portés par les commits
ferment les issues en arrivant sur `main` — tu n'as rien à reposer sur le tableau.

Le worktree du conteneur est réutilisé d'un run à l'autre et avancé depuis `origin` :
pas de `merge-to-head`, donc la branche que tu as sous la main sur l'hôte n'est jamais
touchée par un run.

## L'environnement

Le `Dockerfile` étend `node:22-bookworm` avec la stack applicative :

| Outil | Version | Pourquoi |
|---|---|---|
| PHP + extensions | 8.3 (dépôt Sury) | `doc/09-ci-cd.md` §1.2 |
| Composer | dernière | dépendances |
| Symfony CLI | dernière | `symfony console`, serveur local |
| PostgreSQL | 16 (dépôt PGDG) | tests fonctionnels, triggers du ledger |
| gh | dernière | issues, branches liées, PR, tableau de projet |

**Postgres tourne dans le conteneur**, pas à côté. Le cluster est initialisé au build sous
l'utilisateur `agent` (pas de root au runtime) et démarré par le hook `onSandboxReady`.
Deux bases sont créées : `betclash` et `betclash_test`.

```
DATABASE_URL="postgresql://agent@127.0.0.1:5432/betclash_test?serverVersion=16&charset=utf8"
```

Le même hook repasse `origin` en HTTPS et branche `gh` comme credential helper : le
conteneur n'a pas les clés SSH de l'hôte, sans quoi l'agent lirait les issues sans jamais
pouvoir pousser.

Il n'y a **pas** de hub Mercure dans le conteneur : les tickets temps réel (MVP-05, 06, 11,
13, 15 → 24) se vérifient en fonctionnel avec un hub espion, pas de bout en bout. La chaîne
complète se teste à la main avec `compose.yaml` (MVP-01).

Après toute modification du `Dockerfile` :

```bash
npx @ai-hero/sandcastle docker build-image
```

## Les secrets

`.env` est **ignoré par git**. Il contient :

| Variable | D'où elle vient |
|---|---|
| `CLAUDE_CODE_OAUTH_TOKEN` | `claude setup-token` sur l'hôte |
| `GH_TOKEN` | `gh auth token` sur l'hôte — portées `repo` **et `project`** |

La portée `project` n'est pas optionnelle : sans elle l'agent code et ouvre ses PR, mais
le tableau reste figé. `.env.example` détaille les permissions d'un jeton fine-grained.

## Régler le tir

| Envie | Où |
|---|---|
| Enchaîner plus de tickets | `maxIterations` dans `main.mts` |
| Changer la branche d'intégration | `branchStrategy` dans `main.mts`, les trois hooks, et `prompt.md` |
| Remettre un point d'arrêt avant `develop` | rouvrir une branche d'attente : même triplet que ci-dessus, `develop` → la nouvelle |
| Réduire le coût d'une session | `claudeCode("claude-sonnet-5")` dans `main.mts` |
| Changer ce que l'agent lit ou vérifie | `prompt.md` |
| Changer sa méthode de conception ou de test | `.claude/skills/` — le prompt dit quand, les skills disent comment |
| Rendre la revue non bloquante | la section « Ce que la revue déclenche » de `.claude/skills/revue-de-code/SKILL.md` **et** l'étape 6 de `prompt.md` |
| Durcir le grill (panel de lentilles) | `.claude/skills/griller-le-ticket/SKILL.md` — un sous-agent par angle, au lieu d'un seul |
| Assouplir ou durcir le flux branche → PR | `harness/git-hooks/` **et** `prompt.md` — les deux disent la même chose |
| Relire chaque PR d'issue plutôt que le lot | retirer l'étape 9 de `prompt.md` — les PR restent alors ouvertes sur `develop` |
| Restreindre les tickets pris | retirer le label `Sandcastle` des issues à mettre de côté |
| Viser un autre tableau | `.sandcastle/projet.env` |
| Voir les logs d'un run | `.sandcastle/logs/` |
| « Branch 'develop' is already checked out » | l'hôte est sur `develop` — `git switch main` |

## Ce qu'un agent ne fera pas tout seul

- **Redessiner.** Le conteneur n'a pas le MCP Claude Design. Les canvas sont commités dans
  [`design/`](../design/) et l'agent les lit — mais il ne peut pas en produire de nouveaux.
  Un écran qui n'a pas d'artboard, il l'inventera. Voir [`design/README.md`](../design/README.md)
  pour la table artboard → ticket, et [`doc/15-maquettes.md`](../doc/15-maquettes.md) pour
  les règles du système.
- **MVP-27** (#28) — la répétition avec cinq téléphones réels. Rien à automatiser : le
  label `Sandcastle` lui a été retiré.
- **MVP-25** (#26) — l'agent peut écrire le `Dockerfile` et le `compose.prod.yaml`, mais
  pas provisionner le VPS ni poser le DNS. Relis sa PR avant de la fusionner.
