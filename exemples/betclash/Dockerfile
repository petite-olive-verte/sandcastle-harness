# Environnement de sandbox pour les agents sandcastle sur BetClash.
# Base Node : sandcastle et le CLI Claude Code en ont besoin. La stack applicative
# (PHP 8.3 · Composer · Postgres 16) est ajoutée par-dessus — voir doc/09-ci-cd.md.
FROM node:22-bookworm

# --- Dépendances système ---------------------------------------------------
RUN apt-get update && apt-get install -y --no-install-recommends \
  git curl ca-certificates gnupg lsb-release jq unzip \
  && rm -rf /var/lib/apt/lists/*

# --- GitHub CLI ------------------------------------------------------------
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
  | dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg \
  && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
  > /etc/apt/sources.list.d/github-cli.list \
  && apt-get update && apt-get install -y --no-install-recommends gh \
  && rm -rf /var/lib/apt/lists/*

# --- PHP 8.3 (dépôt Sury) + extensions Symfony ------------------------------
RUN curl -fsSL https://packages.sury.org/php/apt.gpg -o /usr/share/keyrings/sury-php.gpg \
  && echo "deb [signed-by=/usr/share/keyrings/sury-php.gpg] https://packages.sury.org/php/ $(lsb_release -sc) main" \
  > /etc/apt/sources.list.d/sury-php.list \
  && apt-get update && apt-get install -y --no-install-recommends \
     php8.3-cli php8.3-pgsql php8.3-intl php8.3-mbstring php8.3-xml \
     php8.3-zip php8.3-curl php8.3-opcache php8.3-apcu php8.3-bcmath \
  && rm -rf /var/lib/apt/lists/*

# Pas de limite mémoire pour PHPStan niveau max (doc/09-ci-cd.md §1.1).
RUN echo "memory_limit = -1" > /etc/php/8.3/cli/conf.d/99-sandcastle.ini

# --- Composer + Symfony CLI ------------------------------------------------
RUN curl -fsSL https://getcomposer.org/installer -o /tmp/composer-setup.php \
  && php /tmp/composer-setup.php --install-dir=/usr/local/bin --filename=composer \
  && rm /tmp/composer-setup.php
RUN curl -fsSL https://get.symfony.com/cli/installer | bash -s -- --install-dir=/usr/local/bin

# --- PostgreSQL 16 (dépôt PGDG) --------------------------------------------
RUN curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc \
     | gpg --dearmor -o /usr/share/keyrings/pgdg.gpg \
  && echo "deb [signed-by=/usr/share/keyrings/pgdg.gpg] https://apt.postgresql.org/pub/repos/apt $(lsb_release -sc)-pgdg main" \
  > /etc/apt/sources.list.d/pgdg.list \
  && apt-get update && apt-get install -y --no-install-recommends postgresql-16 \
  && rm -rf /var/lib/apt/lists/*
ENV PATH="/usr/lib/postgresql/16/bin:$PATH"

# Debian n'expose que les outils client (psql, createdb) dans /usr/bin ; pg_ctl et
# initdb restent dans /usr/lib/postgresql/16/bin. Un shell de login réécrit le PATH
# depuis /etc/profile et perd la ligne ENV ci-dessus — d'où ce profile.d.
RUN printf '%s\n' \
    'export PATH="/usr/lib/postgresql/16/bin:$PATH"' \
    'export PGDATA=/home/agent/pgdata' \
    'export PGHOST=127.0.0.1' \
    'export PGPORT=5432' \
    'export PGUSER=agent' \
    > /etc/profile.d/10-betclash-postgres.sh

# Build-args pour aligner UID/GID : `sandcastle docker build-image` les passe
# depuis l'hôte pour que les fichiers du bind-mount partagent un propriétaire.
ARG AGENT_UID=1000
ARG AGENT_GID=1000

# L'utilisateur « node » de l'image de base devient « agent ».
RUN groupmod -o -g $AGENT_GID node && usermod -o -u $AGENT_UID -g $AGENT_GID -d /home/agent -m -l agent node
USER ${AGENT_UID}:${AGENT_GID}

# --- Cluster Postgres possédé par l'agent ----------------------------------
# Pas de root dans le conteneur au runtime : le cluster est initialisé au build,
# sous l'utilisateur agent, et démarré par le hook onSandboxReady.
ENV PGDATA=/home/agent/pgdata PGHOST=127.0.0.1 PGPORT=5432 PGUSER=agent
RUN initdb -D "$PGDATA" -U agent --auth-local=trust --auth-host=trust --encoding=UTF8 --locale=C \
  && echo "listen_addresses = '127.0.0.1'" >> "$PGDATA/postgresql.conf" \
  && echo "unix_socket_directories = '/tmp'" >> "$PGDATA/postgresql.conf" \
  && echo "fsync = off" >> "$PGDATA/postgresql.conf" \
  && echo "full_page_writes = off" >> "$PGDATA/postgresql.conf"

# --- CLI Claude Code -------------------------------------------------------
RUN curl -fsSL https://claude.ai/install.sh | bash
ENV PATH="/home/agent/.local/bin:$PATH"

# Composer garde son cache hors du worktree bind-monté.
ENV COMPOSER_HOME=/home/agent/.composer

WORKDIR /home/agent

# Sandcastle bind-monte le worktree git sur /home/agent/workspace et y place le cwd.
ENTRYPOINT ["sleep", "infinity"]
