// Fonction Edge « purge » : supprime les fichiers d'une demande terminée —
// pièces jointes (vocaux, PDF) ET photos du contenu de l'enveloppe — dès que
// la livraison est confirmée ou qu'une demande en cours est annulée.
// Appelée par la base (pg_net) avec { request_id }. Elle vérifie elle-même
// dans la base que la demande est bien terminée : un appel extérieur ne peut
// rien effacer d'une demande en cours.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const BUCKETS = ['pieces-jointes', 'remises'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

// Liste récursive d'un dossier (les sous-dossiers apparaissent sans id)
async function listAll(bucket: string, prefix: string): Promise<string[]> {
  const out: string[] = [];
  const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw error;
  for (const entry of data ?? []) {
    const path = `${prefix}/${entry.name}`;
    if (entry.id === null) out.push(...(await listAll(bucket, path)));
    else out.push(path);
  }
  return out;
}

// Seule la base de données appelle cette fonction : elle envoie un secret
// interne (créé dans la base, jamais affiché) que l'on vérifie ici.
async function fromDatabase(req: Request) {
  const secret = req.headers.get('x-papeles-secret');
  if (!secret || secret.length < 32) return false;
  const { data } = await admin.rpc('edge_secret_ok', { p_secret: secret });
  return data === true;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });
  if (!(await fromDatabase(req))) return new Response('Forbidden', { status: 403 });

  let requestId: unknown;
  let identityCheckId: unknown;
  let userId: unknown;
  try {
    ({ request_id: requestId, identity_check_id: identityCheckId, user_id: userId } = await req.json());
  } catch {
    return new Response('Bad request', { status: 400 });
  }

  // Pièce d'identité + selfie : supprimés dès la décision (validée ou refusée)
  if (typeof identityCheckId === 'string' && UUID.test(identityCheckId)) {
    const { data: check } = await admin
      .from('identity_checks')
      .select('id, status, id_photo_path, selfie_path')
      .eq('id', identityCheckId)
      .maybeSingle();
    if (!check || check.status === 'en_attente') return Response.json({ skipped: true });
    const { error } = await admin.storage.from('identites').remove([check.id_photo_path, check.selfie_path]);
    if (error) return new Response('Storage error', { status: 502 });
    await admin.from('identity_checks').update({ files_deleted_at: new Date().toISOString() }).eq('id', check.id);
    return Response.json({ deleted: 2 });
  }

  // Compte supprimé : tout son dossier de vérification d'identité.
  // Le compte n'existe déjà plus (ou est en train d'être effacé) : on vérifie qu'il n'a plus de profil.
  if (typeof userId === 'string' && UUID.test(userId)) {
    await new Promise((r) => setTimeout(r, 1500)); // laisse la suppression du compte se terminer
    const { data: still } = await admin.from('profiles').select('id').eq('id', userId).maybeSingle();
    if (still) return Response.json({ skipped: true });
    const paths = await listAll('identites', userId).catch(() => []);
    if (paths.length) await admin.storage.from('identites').remove(paths);
    return Response.json({ deleted: paths.length });
  }

  if (typeof requestId !== 'string' || !UUID.test(requestId)) return new Response('Bad request', { status: 400 });

  const { data: request } = await admin.from('requests').select('id, status').eq('id', requestId).maybeSingle();
  if (!request || !['livree', 'annulee'].includes(request.status)) return Response.json({ skipped: true });

  let deleted = 0;
  try {
    for (const bucket of BUCKETS) {
      const paths = await listAll(bucket, requestId);
      if (paths.length) {
        const { error } = await admin.storage.from(bucket).remove(paths);
        if (error) throw error;
        deleted += paths.length;
      }
    }
  } catch (e) {
    console.error('Purge impossible', e);
    return new Response('Storage error', { status: 502 });
  }

  const now = new Date().toISOString();
  // Les messages gardent la trace « fichier supprimé », sans lien vers le fichier
  await admin
    .from('messages')
    .update({ attachment_path: null, attachment_deleted_at: now })
    .eq('request_id', requestId)
    .not('attachment_type', 'is', null)
    .is('attachment_deleted_at', null);
  await admin
    .from('messages')
    .update({ photo_path: null, photo_deleted_at: now })
    .eq('request_id', requestId)
    .not('photo_path', 'is', null);

  return Response.json({ deleted });
});
