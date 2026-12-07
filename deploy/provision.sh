#!/usr/bin/env bash
# Prepara um VPS Ubuntu 24.04 novo para o Prumo, sem Forge. Rodar UMA vez, como root:
#   bash provision.sh app.seudominio.com.br   (sem domínio: app.1-2-3-4.sslip.io)
# O que faz: pacotes (PHP 8.3, Postgres 16, Redis, Node 22, nginx), usuário `prumo`, firewall,
# SSH só por chave, banco, .env de produção, Horizon e Next no supervisor, cron do scheduler,
# nginx e HTTPS. No fim roda o deploy.sh. Segredos de terceiros (R2, e-mail, Sentry) você
# preenche depois no backend/.env; o script avisa.
# ponytail: tudo num servidor só; separar banco quando houver dezenas de oficinas.
set -euo pipefail

DOMAIN="${1:?uso: bash provision.sh <dominio> [email-para-avisos-do-certificado]}"
# Sem domínio ainda? Use <ip-com-traços>.sslip.io (ex.: app.1-2-3-4.sslip.io).
CERT_EMAIL="${2:-}"
REPO="git@github.com:vslongo/prumo.git"
BRANCH="main"
APP=/home/prumo/app

[ "$(id -u)" = 0 ] || { echo "Rode como root."; exit 1; }
grep -q 'VERSION_ID="24.04"' /etc/os-release || { echo "Precisa de Ubuntu 24.04 (PHP 8.3 e Postgres 16 vêm do apt)."; exit 1; }

echo "== Pacotes"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get upgrade -yq
apt-get install -yq ca-certificates curl gnupg git unzip ufw supervisor nginx \
  certbot python3-certbot-nginx openssl postgresql redis-server composer \
  php8.3-fpm php8.3-cli php8.3-pgsql php8.3-redis php8.3-gd php8.3-intl php8.3-bcmath \
  php8.3-zip php8.3-mbstring php8.3-xml php8.3-curl
if [[ "$(node -v 2>/dev/null || true)" != v22* ]]; then
  # Ubuntu 24.04 traz Node 18; o Next 16 pede 20.9+.
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -yq nodejs
fi

echo "== Usuário prumo"
id prumo >/dev/null 2>&1 || adduser --disabled-password --gecos "" prumo
install -d -m 700 -o prumo -g prumo /home/prumo/.ssh
if [ -s /root/.ssh/authorized_keys ]; then
  cp /root/.ssh/authorized_keys /home/prumo/.ssh/authorized_keys
  chown prumo:prumo /home/prumo/.ssh/authorized_keys && chmod 600 /home/prumo/.ssh/authorized_keys
fi
# O deploy reinicia o Next sem pedir senha, e só isso.
echo 'prumo ALL=(root) NOPASSWD: /usr/bin/supervisorctl restart prumo-next' > /etc/sudoers.d/prumo
chmod 440 /etc/sudoers.d/prumo

echo "== Firewall e SSH"
ufw allow OpenSSH >/dev/null && ufw allow 'Nginx Full' >/dev/null && ufw --force enable
if [ -s /root/.ssh/authorized_keys ]; then
  # Só desliga senha se já existe chave: senão você ficaria trancado fora.
  printf 'PasswordAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/10-prumo.conf
  systemctl reload ssh
else
  echo "AVISO: sem chave SSH em /root/.ssh/authorized_keys; login por senha continua ligado."
fi

echo "== PHP"
# Argumento de função (ex.: senha do certificado A1) não vai para stack trace, log nem Sentry.
for sapi in fpm cli; do
  printf 'zend.exception_ignore_args = On\nexpose_php = Off\nupload_max_filesize = 8M\npost_max_size = 8M\n' \
    > /etc/php/8.3/$sapi/conf.d/99-prumo.ini
done
sed -i 's/^user = www-data/user = prumo/; s/^group = www-data/group = prumo/' /etc/php/8.3/fpm/pool.d/www.conf
systemctl restart php8.3-fpm

echo "== Banco"
if [ "$(sudo -u postgres psql -tAc "select 1 from pg_roles where rolname='prumo'")" != 1 ]; then
  DB_PASS="$(openssl rand -hex 24)"
  sudo -u postgres psql -qc "create role prumo login password '$DB_PASS'"
  sudo -u postgres psql -qc "create database prumo owner prumo"
  sudo -u postgres psql -qd prumo -c "create extension if not exists pg_trgm"
  echo "$DB_PASS" > /root/.prumo-db-pass && chmod 600 /root/.prumo-db-pass
fi
DB_PASS="$(cat /root/.prumo-db-pass)"

echo "== Código"
if [ ! -d "$APP/.git" ]; then
  [ -f /home/prumo/.ssh/id_ed25519 ] || sudo -u prumo ssh-keygen -q -t ed25519 -N "" -f /home/prumo/.ssh/id_ed25519 -C "prumo-vps"
  echo
  echo "Adicione esta chave como Deploy key (somente leitura) em"
  echo "https://github.com/vslongo/prumo/settings/keys/new :"
  echo
  cat /home/prumo/.ssh/id_ed25519.pub
  echo
  read -rp "Enter depois de adicionar... "
  sudo -u prumo bash -c "ssh-keyscan github.com >> ~/.ssh/known_hosts 2>/dev/null && git clone -b $BRANCH $REPO $APP"
fi

echo "== .env"
if [ ! -f "$APP/backend/.env" ]; then
  sudo -u prumo cp "$APP/backend/.env.example" "$APP/backend/.env"
  sudo -u prumo sed -i \
    -e "s|^APP_ENV=.*|APP_ENV=production|" -e "s|^APP_DEBUG=.*|APP_DEBUG=false|" \
    -e "s|^APP_URL=.*|APP_URL=https://$DOMAIN|" -e "s|^FRONTEND_URL=.*|FRONTEND_URL=https://$DOMAIN|" \
    -e "s|^SANCTUM_STATEFUL_DOMAINS=.*|SANCTUM_STATEFUL_DOMAINS=$DOMAIN|" \
    -e "s|^LOG_LEVEL=.*|LOG_LEVEL=warning|" \
    -e "s|^DB_HOST=.*|DB_HOST=127.0.0.1|" -e "s|^DB_DATABASE=.*|DB_DATABASE=prumo|" \
    -e "s|^DB_USERNAME=.*|DB_USERNAME=prumo|" -e "s|^DB_PASSWORD=.*|DB_PASSWORD=$DB_PASS|" \
    -e "s|^REDIS_HOST=.*|REDIS_HOST=127.0.0.1|" \
    "$APP/backend/.env"
  echo "SESSION_SECURE_COOKIE=true" >> "$APP/backend/.env"
  chmod 600 "$APP/backend/.env"
  (cd "$APP/backend" && sudo -u prumo composer install --no-dev -q --no-interaction --prefer-dist && sudo -u prumo php artisan key:generate --force)
fi
if [ ! -f "$APP/frontend/.env.production" ]; then
  sudo -u prumo tee "$APP/frontend/.env.production" >/dev/null <<EOF
API_URL=http://127.0.0.1
NEXT_PUBLIC_SENTRY_DSN=
NEXT_PUBLIC_SENTRY_ENVIRONMENT=production
NEXT_PUBLIC_SUPPORT_WHATSAPP=
EOF
fi

echo "== Processos"
cat > /etc/supervisor/conf.d/prumo.conf <<EOF
[program:prumo-horizon]
command=php artisan horizon
directory=$APP/backend
user=prumo
autostart=true
autorestart=true
stopwaitsecs=3600
stdout_logfile=/var/log/prumo-horizon.log

[program:prumo-next]
# Next direto (não npm start): o npm não repassa o sinal de parada e o next-server ficava órfão na porta.
command=$APP/frontend/node_modules/.bin/next start --port 5173
stopasgroup=true
killasgroup=true
directory=$APP/frontend
user=prumo
environment=NODE_ENV="production"
autostart=true
autorestart=true
stdout_logfile=/var/log/prumo-next.log
redirect_stderr=true
EOF
echo "* * * * * prumo cd $APP/backend && php artisan schedule:run >> /dev/null 2>&1" > /etc/cron.d/prumo

echo "== nginx"
cat > /etc/nginx/sites-available/prumo <<EOF
server {
    listen 80;
    server_name $DOMAIN;
    client_max_body_size 8m;
    server_tokens off;

    location / {
        proxy_pass http://127.0.0.1:5173;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }

    location ~ ^/(api|sanctum|horizon|vendor/horizon) {
        root $APP/backend/public;
        try_files \$uri /index.php?\$query_string;
    }

    location = /index.php {
        root $APP/backend/public;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        fastcgi_param SCRIPT_FILENAME \$document_root\$fastcgi_script_name;
        include fastcgi_params;
    }
}
EOF
ln -sf /etc/nginx/sites-available/prumo /etc/nginx/sites-enabled/prumo
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

echo "== Primeiro deploy"
# Carrega os programas antes: o deploy.sh reinicia o prumo-next (sem build ele só fica parado até lá).
supervisorctl reread && supervisorctl update
sudo -u prumo bash "$APP/deploy/deploy.sh"

echo "== HTTPS"
if [ "$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}')" = "$(curl -4fsS https://ifconfig.me)" ]; then
  if [ -n "$CERT_EMAIL" ]; then who=(-m "$CERT_EMAIL"); else who=(--register-unsafely-without-email); fi
  certbot --nginx -n --agree-tos "${who[@]}" -d "$DOMAIN" --redirect
else
  echo "AVISO: $DOMAIN ainda não aponta para este IP (ou está com proxy laranja do Cloudflare)."
  echo "Depois do DNS: rode de novo a parte de HTTPS (certbot --nginx -d $DOMAIN --redirect)"
fi

cat <<EOF

Pronto. Falta você:
1. Guardar FORA do servidor a APP_KEY (sem ela CPF/telefone do backup não podem ser lidos):
     grep ^APP_KEY $APP/backend/.env
2. Preencher em $APP/backend/.env: R2_*, MAIL_*, SENTRY_LARAVEL_DSN, HORIZON_ALLOWED_EMAILS.
   No frontend/.env.production: NEXT_PUBLIC_SENTRY_DSN e NEXT_PUBLIC_SUPPORT_WHATSAPP.
   Depois: sudo -u prumo bash $APP/deploy/deploy.sh
EOF
