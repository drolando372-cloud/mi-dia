#!/usr/bin/env bash
# Sube Mi Día a GitHub, espera la compilación y deja la APK en Descargas.
set -euo pipefail
cd "$(dirname "$0")"
REPO=mi-dia
LLAVE_DIR="$HOME/midia-llave"
LLAVE="$LLAVE_DIR/firma.keystore"
CLAVE=android

[ -d "$HOME/storage/downloads" ] || { echo "Primero ejecuta: termux-setup-storage (y acepta el permiso)"; exit 1; }
pkg install -y git gh

gh auth status >/dev/null 2>&1 || gh auth login -h github.com -p https -w -s workflow
gh auth status 2>&1 | grep -q workflow || gh auth refresh -h github.com -s workflow
gh auth setup-git
USUARIO=$(gh api user --jq .login)

[ -d .git ] || git init -q -b main
git config user.name "$USUARIO"
git config user.email "$USUARIO@users.noreply.github.com"
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$USUARIO/$REPO.git"

# Repositorio público, como se pidió. Si ya existe, se usa tal cual.
gh repo view "$USUARIO/$REPO" >/dev/null 2>&1 || gh repo create "$USUARIO/$REPO" --public

# Llave de firma: se crea una sola vez, fuera del proyecto, y se guarda como secreto
if [ ! -f "$LLAVE" ]; then
  mkdir -p "$LLAVE_DIR"
  keytool -genkeypair -keystore "$LLAVE" -storepass "$CLAVE" -keypass "$CLAVE" \
    -alias midia -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Mi Dia"
fi
base64 -w0 "$LLAVE" | gh secret set KEYSTORE_B64 -R "$USUARIO/$REPO"
gh secret set KEYSTORE_PASS -R "$USUARIO/$REPO" -b "$CLAVE"

# Si la carpeta es nueva pero el repositorio ya tiene historial, continúa desde él
if ! git rev-parse -q --verify HEAD >/dev/null && git fetch -q origin main 2>/dev/null; then
  git reset -q origin/main
fi

git add -A
git diff --cached --quiet || git commit -qm "Actualización de Mi Día"
ANTES=$(git ls-remote origin refs/heads/main | cut -f1)
git push -u origin main
SHA=$(git rev-parse HEAD)
# Sin cambios nuevos no se dispara nada: se lanza la compilación a mano
if [ "$ANTES" = "$SHA" ]; then gh workflow run build.yml --ref main; sleep 8; fi

echo "Esperando la compilación..."
ID=""
for _ in $(seq 30); do
  ID=$(gh run list --workflow build.yml --commit "$SHA" --limit 1 --json databaseId --jq '.[0].databaseId // empty')
  [ -n "$ID" ] && break
  sleep 4
done
[ -n "$ID" ] || { echo "No arrancó la compilación. Revisa la pestaña Actions en GitHub."; exit 1; }

if ! gh run watch "$ID" --exit-status; then
  echo "----- FALLÓ. Copia lo siguiente y envíaselo a Claude -----"
  gh run view "$ID" --log-failed | tail -n 60
  exit 1
fi

TMP=$(mktemp -d)
gh run download "$ID" -n MiDia-apk -D "$TMP"
cp "$TMP/app-debug.apk" "$HOME/storage/downloads/MiDia.apk"
rm -rf "$TMP"
echo "LISTO: instala MiDia.apk desde tu carpeta Descargas."
