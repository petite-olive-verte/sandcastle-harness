# sandcastle-harness

[sandcastle](https://github.com/mattpocock/sandcastle) runs a Claude Code agent in an
isolated container. It says nothing about what the agent should do with its work. Left
to itself, the agent commits on the branch it started on, moves on to the next ticket
without switching branches, and leaves behind code that no issue points to.

This repo is the missing layer: **an `issue → branch → PR → board` flow the agent
cannot leave**. Three git hooks that refuse drift instead of advising against it, a CLI
to keep a GitHub Projects board up to date from inside the container, and an iteration
prompt with blanks to fill in.

It was extracted from a real project, [BetClash](https://github.com/petite-olive-verte/betclash),
whose full instance lives in [`exemples/betclash/`](exemples/betclash/). This repo's
history is the history of that folder.

## The flow it enforces

| Branch | What it is | How it moves forward |
|---|---|---|
| `<n>-slug` | one issue, one branch, one PR | the agent commits to it, once |
| `develop` | integration: what the agent has produced | the agent merges an issue PR into it |
| `main` | production, the default branch | **a human**, when they merge `develop` |

The agent stops at `develop`. It merges each PR there as soon as it is green, then moves
on. No review happens between two tickets. The review point that matters is
`develop → main`, and it stays human.

One consequence to know about: **issues do not close on merge**. GitHub only honors
`Closes #n` on the default branch. The reference travels in the commit message and
closes the issue the day it reaches `main`. A card in `Done` with an issue still open is
the normal state. It means "this is in `develop`", not "this is in production".

## What's inside

```
bin/projet          the board CLI: statut · montre · lie · colonnes
git-hooks/          pre-commit · commit-msg · pre-push, the guardrails
prompt.base.md      the iteration prompt, with blanks to fill in
modeles/            what you copy into the project: main.mts · projet.env · .env.example
exemples/betclash/  a full, real instance: prompt · main.mts · Dockerfile
```

## Installation

The harness is mounted at `.sandcastle/harness/`, **next to** what belongs to the
project. The split is not cosmetic. With a subtree, the remote repo *is* the content of
the folder. A subtree placed on the whole of `.sandcastle/` would send your `prompt.md`
upstream on every `push`, and would try to overwrite it on every `pull`.

```bash
git remote add harness https://github.com/petite-olive-verte/sandcastle-harness.git
git subtree add --prefix=.sandcastle/harness harness main --squash
```

Then, on the project side:

```bash
cp .sandcastle/harness/modeles/projet.env    .sandcastle/projet.env    # and fill in PROJET_NUMERO
cp .sandcastle/harness/modeles/main.mts      .sandcastle/main.mts      # and fill in the repo, the image, the hooks
cp .sandcastle/harness/modeles/.env.example  .sandcastle/.env.example
cp .sandcastle/harness/modeles/gitignore     .sandcastle/.gitignore
cp .sandcastle/harness/prompt.base.md        .sandcastle/prompt.md     # and fill in the {{markers}}
```

You write your own `Dockerfile`. That is the layer that depends on your stack.
[`exemples/betclash/Dockerfile`](exemples/betclash/Dockerfile) shows a complete one
(PHP 8.3, Composer, Postgres 16 initialized at build time under a non-root user).

The resulting tree:

```
.sandcastle/
├── harness/        ← the subtree, shared across projects
├── prompt.md       ← yours
├── main.mts        ← yours
├── Dockerfile      ← yours
├── projet.env      ← yours, committed: no secrets
└── .env            ← yours, never committed: the tokens
```

## The markers in `prompt.base.md`

The prompt carries the steps of an iteration: pick up, grill, write the spec, implement,
check, review, commit, open the PR, merge. Those steps do not depend on the project.
What does depend on it fits in twelve blanks:

| Marker | What goes in it |
|---|---|
| `{{LABEL}}` | the label that makes an issue available to the agent (`Sandcastle` at BetClash) |
| `{{PROPRIETAIRE}}` · `{{DEPOT}}` · `{{PROJET_NUMERO}}` | what it takes to query the board |
| `{{MISSION}}` | what the project builds, in one paragraph, deadlines included |
| `{{DOCUMENTATION}}` | the "which file to read, and when" table. It has the final say on choices |
| `{{ORDRE_DES_TICKETS}}` | how tickets are ordered relative to each other, if they are |
| `{{SLUG}}` · `{{EXEMPLE_BRANCHE}}` | the naming convention after the issue number |
| `{{STRATEGIE_DE_TEST}}` | what can be tested without a database, what needs one, and how to reach it |
| `{{VERIFICATIONS}}` | the block of commands that must pass before review |
| `{{SKILLS}}` | the repo's skills and the step where each one is invoked |

The prompt assumes four skills in `.claude/skills/`, invoked at steps 2, 3, 4 and 6:
grilling the ticket, writing the spec, TDD, and code review. They are not in this repo.
They live in the project, and you can remove the matching step if you don't want one.
If you start from [Matt Pocock's skills](https://github.com/mattpocock/skills), the one
adaptation that matters is this: the originals expect a human to answer. Here nobody
will answer, and the spec posted as an issue comment plays that role. It is written
before the first test, and the review checks the code against it.

The `` !`…` `` expressions at the top of the prompt are evaluated by sandcastle inside
the container at the start of each iteration, so the agent always reads the fresh state
of the issues, the board and the repo.

## `bin/projet`, the board from inside the container

`gh` has no command for "move issue #12 to Done". You have to go through GraphQL. This
script wraps that in one line, without depending on `jq` or `python` in the image.

```bash
.sandcastle/harness/bin/projet statut 12 "In Progress"
.sandcastle/harness/bin/projet montre 12
.sandcastle/harness/bin/projet lie 12 75      # links PR #75 to issue #12
.sandcastle/harness/bin/projet colonnes
```

An issue missing from the board gets added along the way. `gh issue create` does not add
it, and a ticket created mid-run would end up invisible.

`lie` exists because **GitHub does not create the issue → PR link when the PR does not
target the default branch**. The `addCloseIssueReferences` mutation creates it by hand.
It is the link in the "Development" box, the one the board shows, and it survives the
`--delete-branch` of the merge. `statut <n> "Done"` does it on its own. It finds the PR
by branch prefix, or failing that by the `Closes #n` in the body, and assigns the issue
to the project owner. Whatever the agent has to remember to do, it ends up forgetting,
so we attach it to an action it takes anyway.

A failure on the link or the assignment prints a warning without failing the command.
Getting the card in place matters more than the extras.

Configuration lives in `.sandcastle/projet.env`, committed and free of secrets. Only
`PROJET_NUMERO` is required. The repo is inferred from `gh repo view`, and the project
owner from the repo's owner. Set `PROJET_PORTEE=organization` for an organization board.

`GH_TOKEN` must carry the `project` scope in addition to `repo`. Otherwise the API
answers "Resource not accessible by personal access token" and the board stays frozen
while the agent writes code and opens its PRs.

## `git-hooks/`, drift made impossible

The prompt already described the flow, and the agent left it anyway. Three hooks make
it impossible instead of discouraged:

| Hook | What it refuses |
|---|---|
| `pre-commit` | a commit on `develop`, `main`, in detached HEAD, or on a branch that does not start with `<number>-` |
| `commit-msg` | a message that does not cite the `#<number>` carried by the branch name |
| `pre-push` | a push to `develop` or `main` |

Hence the naming convention: `gh issue develop <number> --name <number>-slug`. The
leading number is the key that `commit-msg` and `pre-commit` read. This is what catches
the expensive case. An agent that moves to the next ticket without leaving the previous
one's branch gets its `Closes #3` refused on a `2-…` branch.

`main.mts` copies them **outside the repo** (`$HOME/.git-hooks-agent`) before pointing
`core.hooksPath` at them. In the working tree they would vanish at the first
`gh issue develop` on a base that doesn't carry them yet, and the guardrail would drop
without a sound.

Each refusal explains in French what to do instead, since the message is read by the
agent, not by a human. Nothing is installed on the host repo. The hooks only apply
inside the container. To try them:

```bash
git -c core.hooksPath=.sandcastle/harness/git-hooks commit -m "…"
```

## Tracking upstream and sending back what you find

You edit the harness files where they are, in your project. Then:

```bash
git subtree push --prefix=.sandcastle/harness harness main    # send an improvement upstream
git subtree pull --prefix=.sandcastle/harness harness main --squash   # pull upstream down
```

Nothing requires the two to stay in sync. A project can diverge and never send anything
back.

## Known limitations

- **`bin/projet` targets a Projects v2 board**, not classic projects. The column field
  must be a `SingleSelect` (`Status` by default).
- **The integration branch is called `develop`**, hard-coded in the three hooks, the
  prompt and `main.mts`. Changing it means changing all three.
- **`trouve_la_pr` takes the merged PR with the highest number** that matches the issue.
  With two PRs for the same ticket, the last one gets linked.
- **Right after a `lie`, `closedByPullRequestsReferences` returns ghost links** for a
  few seconds. Read from the PR side (`closingIssuesReferences`), which is correct right
  away.
- **The prompt is in French**, the agent answers in French, and so do the hooks.

## License

MIT. See [LICENSE](LICENSE).
