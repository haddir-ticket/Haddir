/**
 * The VAPID public key for web push. Public by design: every browser needs it
 * to tie a push subscription to this server, so it ships in the client bundle.
 * The private half never goes in the repo; the sender reads it from
 * VAPID_PRIVATE_KEY on the server, and with no key set every push is skipped.
 */
export const VAPID_PUBLIC_KEY = "BFyxA0Aniz0pUV6aeSs29b-_sCiif40FAYiuh5QNm4Z7cuUERtCjk-6sgRad1XaYHfTcX1QeMiiqSo0pN1Mpg6g";
