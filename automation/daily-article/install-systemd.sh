#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
UNIT_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
ENV_DIR="$HOME/.config/portfolio-daily-article"
ENV_FILE="$ENV_DIR/env"

mkdir -p "$UNIT_DIR" "$ENV_DIR"

for unit in portfolio-daily-article.service portfolio-daily-article.timer; do
  sed "s|__REPO_DIR__|$REPO_DIR|g" "$SCRIPT_DIR/systemd/$unit" > "$UNIT_DIR/$unit"
  echo "instalado $UNIT_DIR/$unit"
done

if [ ! -f "$ENV_FILE" ]; then
  cp "$SCRIPT_DIR/.env.example" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  echo "criado $ENV_FILE com permissao 600; revise os valores e segredos antes de ativar"
else
  chmod 600 "$ENV_FILE"
  echo "mantido $ENV_FILE existente"
fi

systemctl --user daemon-reload
systemctl --user enable --now portfolio-daily-article.timer

LINGER="$(loginctl show-user "$USER" -p Linger --value 2>/dev/null || echo unknown)"
if [ "$LINGER" != "yes" ]; then
  echo "AVISO: linger de $USER esta como '$LINGER'. Rode: loginctl enable-linger $USER"
fi

echo "timer ativado. Verifique: systemctl --user list-timers portfolio-daily-article.timer"
