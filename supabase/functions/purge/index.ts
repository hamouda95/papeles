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

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  let requestId: unknown;
  try {
    ({ request_id: requestId } = await req.json());
  } catch {
    return new Response('Bad request', { status: 400 });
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
