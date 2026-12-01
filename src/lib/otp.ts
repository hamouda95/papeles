// Longueur du code envoyé par Supabase (Authentication → Providers → Email → Email OTP Length).
// L'app accepte 6 à 8 chiffres pour ne pas bloquer si le réglage change.
export const OTP_LENGTH = 6;
export const OTP_MAX = 8;

// Repère un code de 6 à 8 chiffres dans un texte (presse-papiers, collage d'un e-mail entier…).
// Ignore les nombres plus longs (ex. un numéro de téléphone).
export function extractCode(text: string | null | undefined): string | null {
  const match = text?.match(/(?:^|\D)(\d{6,8})(?!\d)/);
  return match ? match[1] : null;
}
