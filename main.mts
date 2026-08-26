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
// l'issue (`gh issue develop`), pousse une PR qui porte « Closes #n », la fusionne
// si les vérifications passent, puis repose la carte en « Done ». Le tableau :
// https://github.com/users/petite-olive-verte/projects/5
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

  // La branche temporaire de sandcastle n'est plus qu'un point de départ : l'agent
  // crée sa propre branche par issue et la fusionne sur `origin/main` par une PR.
  // Il revient dessus à la fin de chaque itération et l'avance sur `origin/main`,
  // si bien que `merge-to-head` ramène le travail fusionné dans le dépôt de l'hôte.
  branchStrategy: { type: "merge-to-head" },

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
