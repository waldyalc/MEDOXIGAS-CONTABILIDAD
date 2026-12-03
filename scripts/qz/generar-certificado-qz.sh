#!/usr/bin/env bash
# Genera el par de llaves y el certificado autofirmado OXYMAT para firmar
# peticiones QZ Tray. El certificado actual (válido hasta nov-2036) ya fue
# generado el 03-12-2026 con exactamente este procedimiento; este script existe
# para reproducirlo cuando toque renovar.
#
# Uso:
#   bash scripts/qz/generar-certificado-qz.sh /ruta/destino
#
# Después de generar hay que, en este orden:
#   1. Guardar private-key.pem en base64 de una línea en la variable
#      QZ_PRIVATE_KEY_B64 de `.env.local` (preview/local) y de Vercel
#      (producción). Jamás commitear la llave.
#   2. Reemplazar el PEM en `src/lib/pos/qz-certificado.ts` y en
#      `public/qz-caja/override.crt` (el candado `qz-certificado.test.ts`
#      verifica que sean idénticos).
#   3. Re-provisionar cada caja con el nuevo override.crt.
#
# NOTA: rotar el certificado invalida el provisioning previo de las cajas;
# hacerlo solo con aviso a Waldy.

set -euo pipefail

DESTINO="${1:?Uso: bash scripts/qz/generar-certificado-qz.sh /ruta/destino}"
mkdir -p "$DESTINO"

openssl req -x509 -newkey rsa:2048 -sha256 -days 3650 -nodes \
  -keyout "$DESTINO/private-key.pem" \
  -out "$DESTINO/digital-certificate.txt" \
  -subj "/C=DO/ST=Distrito Nacional/L=Santo Domingo/O=OXYMAT, SRL/OU=POS/CN=OXYMAT Ferreteria POS"

chmod 600 "$DESTINO/private-key.pem"
chmod 644 "$DESTINO/digital-certificate.txt"

echo "Generado en $DESTINO"
echo "Huella SHA-256 del certificado:"
openssl x509 -in "$DESTINO/digital-certificate.txt" -noout -fingerprint -sha256
echo "Verificación clave↔certificado:"
diff <(openssl pkey -in "$DESTINO/private-key.pem" -pubout 2>/dev/null) \
     <(openssl x509 -in "$DESTINO/digital-certificate.txt" -noout -pubkey 2>/dev/null) \
  && echo "OK: la llave privada corresponde al certificado"
