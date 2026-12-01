// Fonction Edge « purge » : supprime les pièces jointes (vocaux, PDF) d'une
// demande dès que sa livraison est confirmée. Appelée par la base (pg_net)
// avec { request_id }. Elle vérifie elle-même dans la base que la demande est
// bien « livree » : un appel extérieur ne peut rien effacer d'autre.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const BUCKET = 'pieces-jointes';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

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
  if (!request || request.status !== 'livree') return Response.json({ skipped: true });

  // Tous les fichiers du dossier de la demande
  const { data: files, error: listError } = await admin.storage.from(BUCKET).list(requestId, { limit: 1000 });
  if (listError) {
    console.error('Liste impossible', listError);
    return new Response('Storage error', { status: 502 });
  }

  const paths = (files ?? []).map((f) => `${requestId}/${f.name}`);
  if (paths.length) {
    const { error } = await admin.storage.from(BUCKET).remove(paths);
    if (error) {
      console.error('Suppression impossible', error);
      return new Response('Storage error', { status: 502 });
    }
  }

  // Les messages gardent la trace « fichier supprimé », sans lien vers le fichier
  await admin
    .from('messages')
    .update({ attachment_path: null, attachment_deleted_at: new Date().toISOString() })
    .eq('request_id', requestId)
    .not('attachment_type', 'is', null)
    .is('attachment_deleted_at', null);

  return Response.json({ deleted: paths.length });
});
