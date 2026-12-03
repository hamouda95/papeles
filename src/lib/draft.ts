// Brouillon de demande : ce qu'on a tapé dans « Demander » est gardé si l'on
// revient en arrière (pour choisir un autre trajet, par exemple), puis effacé
// une fois la demande envoyée. En mémoire, et dans le navigateur sur le web.
import { Platform } from 'react-native';

export type RequestDraft = {
  description: string;
  pages: number;
  recipient: string;
  finalCity: string;
  deliverBy: string | null;
  message: string;
};

const memory = new Map<string, RequestDraft>();
const key = (userId: string) => `papeles.draft.${userId}`;

function webStore(): Storage | null {
  if (Platform.OS !== 'web') return null;
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadDraft(userId: string | undefined): RequestDraft | null {
  if (!userId) return null;
  let d = memory.get(userId) ?? null;
  if (!d) {
    try {
      const raw = webStore()?.getItem(key(userId));
      d = raw ? (JSON.parse(raw) as RequestDraft) : null;
    } catch {
      d = null;
    }
  }
  if (d?.deliverBy && d.deliverBy < new Date().toISOString().slice(0, 10)) d = { ...d, deliverBy: null };
  return d;
}

export function saveDraft(userId: string | undefined, draft: RequestDraft) {
  if (!userId) return;
  const empty = !draft.description.trim() && !draft.recipient.trim() && !draft.message.trim();
  if (empty) return clearDraft(userId);
  memory.set(userId, draft);
  try {
    webStore()?.setItem(key(userId), JSON.stringify(draft));
  } catch {
    // stockage plein ou interdit : la mémoire suffit
  }
}

export function clearDraft(userId: string | undefined) {
  if (!userId) return;
  memory.delete(userId);
  try {
    webStore()?.removeItem(key(userId));
  } catch {
    // rien à faire
  }
}
