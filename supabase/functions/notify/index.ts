// Fonction Edge « notify » : envoie l'e-mail correspondant à une notification.
// Appelée par la base (pg_net) juste après la création d'une notification,
// avec seulement { id }. Elle relit tout dans la base avec la clé service :
// un appel extérieur ne peut donc pas inventer de contenu, et chaque
// notification n'est envoyée qu'une fois (emailed_at).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import nodemailer from 'npm:nodemailer@6.9.16';

const APP_URL = Deno.env.get('APP_URL') ?? 'https://papeles--test.expo.app';
const GMAIL_USER = Deno.env.get('GMAIL_USER') ?? 'contact.papeles@gmail.com';
const GMAIL_APP_PASSWORD = Deno.env.get('GMAIL_APP_PASSWORD');

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function linkFor(kind: string, requestId: string | null) {
  if (requestId && ['message', 'rdv_propose', 'rdv_confirme', 'demande_acceptee', 'document_remis'].includes(kind)) {
    return { url: `${APP_URL}/conversation/${requestId}`, label: 'Ouvrir la conversation' };
  }
  if (kind.startsWith('identite')) return { url: `${APP_URL}/profil`, label: 'Voir mon profil' };
  return { url: `${APP_URL}/demandes`, label: 'Voir la demande' };
}

function emailHtml(title: string, body: string, link: { url: string; label: string }) {
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#EEF3F2;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#EEF3F2;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background-color:#FFFFFF;border-radius:18px;overflow:hidden;">
<tr><td style="background-color:#0F6E68;padding:22px 32px;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:bold;color:#FFFFFF;">✉️ Papeles</td></tr>
<tr><td style="padding:28px 32px 6px 32px;font-family:Arial,Helvetica,sans-serif;font-size:19px;font-weight:bold;color:#16201F;">${escapeHtml(title)}</td></tr>
<tr><td style="padding:4px 32px 0 32px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:23px;color:#5E6B69;">${escapeHtml(body)}</td></tr>
<tr><td style="padding:24px 32px 30px 32px;">
<a href="${link.url}" target="_blank" style="display:inline-block;background-color:#0F6E68;padding:14px 26px;border-radius:30px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;">${link.label} →</a>
</td></tr>
<tr><td style="border-top:1px solid #DDE3E2;padding:16px 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#8A9694;">Papeles · gratuit, bénévole et sans publicité 💚</td></tr>
</table></td></tr></table></body></html>`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 });

  let id: unknown;
  try {
    ({ id } = await req.json());
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  if (typeof id !== 'string' || !UUID.test(id)) return new Response('Bad request', { status: 400 });

  const { data: n } = await admin
    .from('notifications')
    .select('id, user_id, kind, request_id, title, body, send_email, emailed_at')
    .eq('id', id)
    .maybeSingle();
  if (!n || !n.send_email || n.emailed_at) return Response.json({ skipped: true });

  if (!GMAIL_APP_PASSWORD) {
    console.error('GMAIL_APP_PASSWORD manquant : e-mail non envoyé');
    return Response.json({ skipped: 'no_smtp' });
  }

  // Marque d'abord « envoyé » pour éviter tout doublon si la fonction est rappelée
  const { data: claimed } = await admin
    .from('notifications')
    .update({ emailed_at: new Date().toISOString() })
    .eq('id', id)
    .is('emailed_at', null)
    .select('id');
  if (!claimed?.length) return Response.json({ skipped: true });

  const { data: user } = await admin.auth.admin.getUserById(n.user_id);
  const to = user?.user?.email;
  if (!to) return Response.json({ skipped: 'no_email' });

  const transport = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD },
  });

  try {
    await transport.sendMail({
      from: `Papeles <${GMAIL_USER}>`,
      to,
      subject: n.title,
      text: `${n.title}\n\n${n.body}\n\n${linkFor(n.kind, n.request_id).url}`,
      html: emailHtml(n.title, n.body, linkFor(n.kind, n.request_id)),
    });
  } catch (e) {
    // On libère la notification pour une nouvelle tentative éventuelle
    await admin.from('notifications').update({ emailed_at: null }).eq('id', id);
    console.error('Échec SMTP', e);
    return new Response('SMTP error', { status: 502 });
  }

  return Response.json({ sent: true });
});
