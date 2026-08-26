import { readFileSync } from "node:fs";
import { run, claudeCode } from "@ai-hero/sandcastle";
import { docker } from "@ai-hero/sandcastle/sandboxes/docker";

// Sandcastle ne découvre l'absence de jeton qu'une fois le conteneur démarré, et
// l'erreur qui remonte alors est « Not logged in · Please run /login » — peu parlante.
// On vérifie ici, avant de payer le démarrage du sandbox.
function verifieLesSecrets() {
  let env = "";
  try {
    env = readFileSync(new URL(".env", import.meta.url), "utf8");
  } catch {
    throw new Error(
      ".sandcastle/.env est absent.\n" +
        "  cp .sandcastle/.env.example .sandcastle/.env, puis remplis-le.",
    );
  }
  const lu = (cle: string) =>
    (env.match(new RegExp(`^${cle}=(.*)$`, "m"))?.[1] ?? "").trim();

  if (!lu("CLAUDE_CODE_OAUTH_TOKEN") && !lu("ANTHROPIC_API_KEY") && !process.env.ANTHROPIC_API_KEY) {
    throw new Error(
      "CLAUDE_CODE_OAUTH_TOKEN est vide dans .sandcastle/.env.\n" +
        "  Lance `claude setup-token` dans un terminal, puis colle le jeton sur cette ligne.\n" +
        "  (Ou renseigne ANTHROPIC_API_KEY pour passer par une clé API.)",
    );
  }
  if (!lu("GH_TOKEN") && !process.env.GH_TOKEN) {
    throw new Error(
      "GH_TOKEN est vide dans .sandcastle/.env — l'agent ne pourra pas lire les issues.\n" +
        "  gh auth token >> la ligne GH_TOKEN=",
    );
  }
}

verifieLesSecrets();

// Boucle simple : un agent prend les issues « Sandcastle » ouvertes une par une.
// Lancer avec : npm run sandcastle
//
// Pour chacune il déplace la carte du tableau de projet, ouvre une branche liée à
// l'issue (`gh issue develop`), pousse une PR qui porte « Closes #n » et la fusionne
// dans `sandcastle` si les vérifications passent, puis pose la carte en « sandcastle-done ».
// Le tableau : https://github.com/users/petite-olive-verte/projects/5
//
// Les branches longues, de la plus exposée à la moins relue :
//
//   main       ← la production. Ne bouge que par une fusion de `develop`.
//   develop    ← l'intégration relue. Ne bouge que par une fusion de `sandcastle`,
//                et cette fusion-là est le geste d'un humain, jamais de l'agent.
//   sandcastle ← ce que l'agent a produit. N'avance que par la fusion d'une PR
//                d'issue, jamais par un push direct.
//   <n>-mvp-XX-slug ← une issue, une branche, une PR.
//
// Le plan de ce qu'il y a à construire vit dans doc/13-tickets.md ; les issues
// GitHub en sont la projection, et le tableau de projet leur miroir.

await run({
  // Nom du run, préfixe des lignes de log.
  name: "worker",

  // Conteneur isolé : PHP 8.3 · Composer · Postgres 16 · gh (voir Dockerfile).
  sandbox: docker(),

  // claude-sonnet-5 est le repli économique si opus coûte trop cher sur une session.
  agent: claudeCode("claude-opus-5"),

  // Les expressions !`…` du prompt sont évaluées dans le conteneur au début de
  // chaque itération : l'agent voit toujours l'état frais du dépôt et des issues.
  promptFile: "./.sandcastle/prompt.md",

  // Une itération = une issue. Monter ce nombre pour enchaîner plus de tickets.
  maxIterations: 3,

  // L'agent travaille depuis `sandcastle` et n'y committe jamais : il en tire une
  // branche par issue, et c'est la fusion de la PR qui fait avancer `sandcastle`.
  //
  // Pas de `merge-to-head` : il ramènerait le travail sur la branche que l'hôte a
  // sous la main — donc, un jour, sur `main` sans relecture. Ici le run ne touche
  // qu'à `sandcastle`, que l'humain relit avant de la fusionner dans `develop`.
  // Le worktree est réutilisé d'un run à l'autre et avancé depuis `origin`.
  branchStrategy: { type: "branch", branch: "sandcastle", baseBranch: "origin/sandcastle" },

  hooks: {
    sandbox: {
      // Joué une fois, après la synchro du dépôt et avant le démarrage de l'agent.
      onSandboxReady: [
        // Le conteneur n'a pas les clés SSH de l'hôte : on repasse `origin` en
        // HTTPS et on laisse `gh` servir de credential helper avec GH_TOKEN.
        // Sans ça l'agent peut lire les issues mais ne peut rien pousser.
        {
          command:
            "git remote set-url origin https://github.com/petite-olive-verte/betclash.git && gh auth setup-git && git fetch origin",
        },
        // Une identité, sinon `git commit` refuse. On ne touche à rien si le
        // dépôt en a déjà une.
        {
          command:
            'git config user.email >/dev/null 2>&1 || git config user.email "sandcastle@betclash.local"; git config user.name >/dev/null 2>&1 || git config user.name "Sandcastle"; true',
        },
        // Les garde-fous du flux branche → PR. L'agent a dérivé plusieurs fois
        // (commits sur sa branche de départ, tickets enchaînés sur la branche
        // du précédent) : ces hooks refusent un commit hors branche d'issue,
        // un message qui cite une autre issue que celle de la branche, et tout
        // push direct sur `main`. Cf. .sandcastle/git-hooks/.
        //
        // On les copie **hors du dépôt** avant de brancher `core.hooksPath`
        // dessus : l'agent change de branche à chaque itération, et des hooks
        // restés dans l'arbre de travail disparaîtraient silencieusement au
        // premier `gh issue develop` sur une base qui ne les porte pas encore.
        // Le garde-fou ne doit pas dépendre de la branche qu'il surveille.
        {
          command:
            'mkdir -p "$HOME"/.git-hooks-betclash && cp .sandcastle/git-hooks/* "$HOME"/.git-hooks-betclash/ && chmod +x "$HOME"/.git-hooks-betclash/* && git config core.hooksPath "$HOME"/.git-hooks-betclash',
        },
        // Postgres local : le cluster est initialisé au build de l'image, sous
        // l'utilisateur agent. Les tests fonctionnels ont donc une vraie base
        // (triggers du ledger, contraintes) sans service externe.
        {
          // Chemin absolu : pg_ctl n'est pas dans /usr/bin sur Debian.
          command:
            '/usr/lib/postgresql/16/bin/pg_ctl -D /home/agent/pgdata -l /tmp/postgres.log -w start',
        },
        {
          command:
            "createdb -h 127.0.0.1 -U agent betclash 2>/dev/null; createdb -h 127.0.0.1 -U agent betclash_test 2>/dev/null; true",
        },
        // Tant que le squelette Symfony n'existe pas (MVP-01), il n'y a rien à installer.
        {
          command:
            "if [ -f composer.json ]; then composer install --no-interaction --prefer-dist; else echo 'pas encore de composer.json — MVP-01 le crée'; fi",
        },
      ],
    },
  },
});
