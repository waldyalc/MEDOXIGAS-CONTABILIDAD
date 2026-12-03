/**
 * Certificado digital público de OXYMAT para firmar peticiones QZ Tray.
 *
 * Este certificado NO es un secreto: es la parte pública que el navegador
 * entrega a QZ Tray para identificar al ERP. La llave privada correspondiente
 * vive únicamente en variables de entorno del servidor (`QZ_PRIVATE_KEY_B64`)
 * y jamás se commitea ni llega al navegador.
 *
 * Generado el 03-12-2026 con `scripts/qz/generar-certificado-qz.sh`.
 * Válido hasta el 30-11-2036. Fingerprint SHA-256 documentado en
 * `docs/investigaciones/qz-tray-pos.md`. Cada copia de este PEM (por ejemplo
 * `public/qz-caja/override.crt`) está sincronizada por candado en
 * `src/lib/pos/qz-certificado.test.ts`.
 */
export const CERTIFICADO_QZ_PEM = `-----BEGIN CERTIFICATE-----
MIID7TCCAtWgAwIBAgIUD1x/+X9FSdAqbF6lDEciQ/yH2tMwDQYJKoZIhvcNAQEL
BQAwgYUxCzAJBgNVBAYTAkRPMRowGAYDVQQIDBFEaXN0cml0byBOYWNpb25hbDEW
MBQGA1UEBwwNU2FudG8gRG9taW5nbzEUMBIGA1UECgwLT1hZTUFULCBTUkwxDDAK
BgNVBAsMA1BPUzEeMBwGA1UEAwwVT1hZTUFUIEZlcnJldGVyaWEgUE9TMB4XDTI2
MTIwMzE0MjkzNFoXDTM2MTEzMDE0MjkzNFowgYUxCzAJBgNVBAYTAkRPMRowGAYD
VQQIDBFEaXN0cml0byBOYWNpb25hbDEWMBQGA1UEBwwNU2FudG8gRG9taW5nbzEU
MBIGA1UECgwLT1hZTUFULCBTUkwxDDAKBgNVBAsMA1BPUzEeMBwGA1UEAwwVT1hZ
TUFUIEZlcnJldGVyaWEgUE9TMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKC
AQEAyhUw8LD5YtO7T0QexWVf58R8jlluCQPVs7iRn5SbIRPYoR2k2ZUUwabooLol
OyBmpM2EinlrdTHXqFPAG8dJ4WTCEaJnbxiJTnttCTQeLKa6BaBvalLThTwSHIjq
s40ADI3+JxGYwiDI0PLRTAICEw28zJmlGw+UvoyoWqJhpPdU9U4dcL7/e+4rS4g/
qo5NbP0c60blCbzVMFFiCogLj8pE3IelM+bs68nvs5xcHXYqtZ8DkGj7ID7Y1yE+
5eSXnxLAgJ3TOl8io9njDokM5R8mdO/EbD1BdnyDDksIczKAL7OO+HVkRI+Wf56A
iYZ5ZU2VWI4Y9jhPZ5meprNrqwIDAQABo1MwUTAdBgNVHQ4EFgQUDPoxWWg7jhpw
+hUh980mKimaPGUwHwYDVR0jBBgwFoAUDPoxWWg7jhpw+hUh980mKimaPGUwDwYD
VR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEAr4bSOFCnVb1Z1K77G3h3
wHuwGaXEsrJiTIn57j63iMQSqTR50pXBMwM8GRmxUjNxzYgxzcIYLnlqAghEVX1F
xhYkb5uKQ074XzZboZc5XcNUONIorFWpT4nQHEZSB9rVk0MnTlWo1orZudXoXJPb
dAktCqdPPSJqY0x+jUgk7DGYx4tP72+0gVUE29PfoMxcWMTNDvSbuc7AncEAXxw+
yRYPDRNiVp3vtRD1YdnaJ/q5IxbNCwUXMK6B1RcesvCDuQL4KGavxiIswjWPD02V
WHpv8TTOKA7gYognTeuWSsIpjDRQ/5c1He2Kl3E17Lw4PPFp1XtpZQD0Mk/bqtEP
Yg==
-----END CERTIFICATE-----
`;
