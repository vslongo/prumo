#!/usr/bin/env bash
# Atualiza o Prumo no VPS. Rodar como o usuário prumo:  bash ~/app/deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

git pull --ff-only

cd backend
composer install --no-dev --no-interaction --prefer-dist --optimize-autoloader
php artisan migrate --force
php artisan config:cache && php artisan route:cache && php artisan event:cache
php artisan horizon:terminate # o supervisor sobe de novo com o código novo

cd ../frontend
npm ci --no-audit --no-fund
npm run build
sudo /usr/bin/supervisorctl restart prumo-next

echo "Deploy ok: $(git rev-parse --short HEAD)"
