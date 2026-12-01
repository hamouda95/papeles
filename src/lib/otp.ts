// Repère un code à 6 chiffres dans un texte (presse-papiers, collage d'un e-mail entier…).
// Ignore les nombres plus longs (ex. un numéro de téléphone).
export function extractCode(text: string | null | undefined): string | null {
  const match = text?.match(/(?:^|\D)(\d{6})(?!\d)/);
  return match ? match[1] : null;
}
