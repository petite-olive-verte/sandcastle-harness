# Agents sandcastle sur BetClash

[sandcastle](https://github.com/mattpocock/sandcastle) fait tourner un agent Claude Code
dans un conteneur isolé, sur une branche temporaire, et fusionne le résultat dans `HEAD`.

```bash
npm run sandcastle
```

## Ce qu'il fait

`main.mts` lance une **boucle simple** : à chaque itération l'agent lit les issues ouvertes
portant le label `Sandcastle`, en prend **une**, et la mène jusqu'au bout. Trois itérations
par défaut (`maxIterations`).

Une itération, vue de GitHub :

| Étape | Trace laissée |
|---|---|
| L'agent prend le ticket | la carte passe en **In Progress** sur le [tableau](https://github.com/users/petite-olive-verte/projects/5) |
| Il ouvre sa branche | `gh issue develop` → la branche apparaît dans l'encart « Development » de l'issue |
| Il code, teste, committe | un commit, message en français, `refs #<numéro>` |
| Il note ce qui compte | commentaire d'issue : écarts à la doc, arbitrages, restes à faire |
| Il ouvre la PR | corps en `Closes #<numéro>`, donc PR ↔ issue liées |
| Les vérifications passent | `gh pr merge --squash` → l'issue se ferme, la carte passe en **Done** |
| Elles ne passent pas | la PR reste ouverte, carte en **Review**, le pourquoi en commentaire |
| Il est bloqué | carte en **In pause**, commentaire, et il passe au ticket suivant |

Les issues sont la projection de [`doc/13-tickets.md`](../doc/13-tickets.md) — le plan MVP.
Elles sont ordonnées par dépendances : `MVP-01` avant `MVP-02`, etc. Le tableau de projet
en est le miroir : **c'est là qu'on lit où en est la semaine**, pas dans les logs.

Le prompt filtre sur `-linked:pr` : une issue qui a déjà sa PR n'est plus proposée, même
si elle est encore ouverte. C'est ce qui évite qu'une PR en attente de relecture soit
refaite à l'itération suivante.

`prompt.md` est ce que l'agent reçoit. Il y trouve la table des documents `doc/` à lire
selon le ticket, le déroulé attendu (RGR : rouge → vert → refactor) et les règles du dépôt.
**C'est le fichier à ajuster quand l'agent dérive** — pas le code.

## `bin/projet` — la carte du tableau

Le tableau de projet n'a pas de CLI dans `gh` pour « déplace l'issue #12 en Done » : il
faut passer par GraphQL. `bin/projet` emballe ça en une ligne, et c'est ce que le prompt
demande à l'agent d'appeler.

```bash
.sandcastle/bin/projet statut 12 "In Progress"
.sandcastle/bin/projet montre 12
.sandcastle/bin/projet colonnes          # Todo · In Progress · In pause · Review · Done
```

Une issue absente du tableau y est ajoutée au premier `statut` — un ticket créé après coup
n'est donc jamais perdu de vue. `montre` ne modifie rien.

Le script ne dépend que de `gh` (il utilise `gh api graphql --jq`, pas `jq`). Le projet
visé se règle par `PROJET_NUMERO`, `PROJET_PROPRIETAIRE`, `PROJET_DEPOT`.

## Après un run

L'agent fusionne ses PR sur `origin/main`. Le dépôt de l'hôte, lui, ne bouge que par le
`merge-to-head` de fin d'itération :

```bash
git pull
```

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
| Réduire le coût d'une session | `claudeCode("claude-sonnet-5")` dans `main.mts` |
| Changer ce que l'agent lit ou vérifie | `prompt.md` |
| Relire les PR au lieu de les laisser fusionner | retirer l'étape 9 de `prompt.md` |
| Restreindre les tickets pris | retirer le label `Sandcastle` des issues à mettre de côté |
| Viser un autre tableau | `PROJET_NUMERO` / `PROJET_PROPRIETAIRE` |
| Voir les logs d'un run | `.sandcastle/logs/` |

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
