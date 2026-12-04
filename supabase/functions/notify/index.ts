// Fonction Edge « notify » : envoie la notification push (téléphone) et,
// si besoin, l'e-mail correspondant à une notification.
// Appelée par la base (pg_net) juste après la création d'une notification,
// avec seulement { id }. Elle relit tout dans la base avec la clé service :
// un appel extérieur ne peut donc pas inventer de contenu, et chaque
// notification n'est envoyée qu'une fois (pushed_at, emailed_at).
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

// Chemin dans l'app (sert au lien de l'e-mail et à l'ouverture de la push)
function pathFor(kind: string, requestId: string | null) {
  if (requestId && ['message', 'rdv_propose', 'rdv_confirme', 'rappel_rdv', 'relance_livraison', 'demande_acceptee', 'document_remis', 'document_livre'].includes(kind)) {
    return { path: `/conversation/${requestId}`, label: 'Ouvrir la conversation' };
  }
  if (kind.startsWith('identite') || kind === 'avis_recu') return { path: '/profil', label: 'Voir mon profil' };
  if (kind === 'alerte_trajet') return { path: '/', label: 'Voir le trajet' };
  return { path: '/demandes', label: 'Voir la demande' };
}
function linkFor(kind: string, requestId: string | null) {
  const { path, label } = pathFor(kind, requestId);
  return { url: `${APP_URL}${path}`, label };
}

type Notif = { id: string; user_id: string; kind: string; request_id: string | null; title: string; body: string };

// Push via le service Expo (qui relaie à FCM pour Android, APNs pour iOS)
async function sendPush(n: Notif) {
  const { data: claimed } = await admin
    .from('notifications')
    .update({ pushed_at: new Date().toISOString() })
    .eq('id', n.id)
    .is('pushed_at', null)
    .select('id');
  if (!claimed?.length) return 'already';

  const { data: tokens } = await admin.from('push_tokens').select('token').eq('user_id', n.user_id);
  if (!tokens?.length) return 'no_device';

  const { path } = pathFor(n.kind, n.request_id);
  const messages = tokens.map(({ token }) => ({
    to: token,
    title: n.title,
    body: n.body,
    sound: 'default',
    channelId: 'default',
    priority: 'high',
    data: { url: path, notificationId: n.id, requestId: n.request_id },
  }));
  try {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(messages),
    });
    const json = await res.json();
    const tickets: { status: string; details?: { error?: string } }[] = json?.data ?? [];
    // Téléphones désinstallés / jetons périmés : on les oublie
    const dead = tickets
      .map((t, i) => (t.status === 'error' && t.details?.error === 'DeviceNotRegistered' ? tokens[i].token : null))
      .filter((t): t is string => !!t);
    if (dead.length) await admin.from('push_tokens').delete().in('token', dead);
    const failed = tickets.filter((t) => t.status !== 'ok');
    if (!res.ok || failed.length) console.error('Expo push', res.status, JSON.stringify(json));
    const errs = failed
      .map((t) => `${t.details?.error ?? 'error'}: ${((t as { message?: string }).message ?? '').slice(0, 160)}`)
      .join(' | ');
    if (!tickets.length) return `http:${res.status} ${JSON.stringify(json).slice(0, 240)}`;
    return `sent:${tickets.length - failed.length}${errs ? ` errors:${errs}` : ''}`;
  } catch (e) {
    console.error('Échec push', e);
    return 'error';
  }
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
<tr><td style="border-top:1px solid #DDE3E2;padding:16px 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#8A9694;">Papeles · gratuit, bénévole et sans publicité</td></tr>
</table></td></tr></table></body></html>`;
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

  let id: unknown;
  try {
    ({ id } = await req.json());
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  if (typeof id !== 'string' || !UUID.test(id)) return new Response('Bad request', { status: 400 });

  const { data: n } = await admin
    .from('notifications')
    .select('id, user_id, kind, request_id, title, body, send_email, emailed_at, pushed_at')
    .eq('id', id)
    .maybeSingle();
  if (!n) return Response.json({ skipped: true });

  const push = n.pushed_at ? 'already' : await sendPush(n);

  if (!n.send_email || n.emailed_at) return Response.json({ push, email: 'skipped' });
  // Messages : si la notification est bien arrivée sur un téléphone, pas d'e-mail en plus.
  // Les étapes importantes (demande, rendez-vous, remise, livraison) gardent leur e-mail.
  if (n.kind === 'message' && /^sent:[1-9]/.test(push)) {
    // Arrivé sur le téléphone : pas d'e-mail, même si la fonction est rappelée ensuite
    await admin.from('notifications').update({ send_email: false }).eq('id', n.id);
    return Response.json({ push, email: 'push_only' });
  }
  const { data: prefs } = await admin.from('profiles').select('email_notifications').eq('id', n.user_id).maybeSingle();
  if (prefs && prefs.email_notifications === false) return Response.json({ push, email: 'off' });

  // Quotas : Gmail accepte ~500 e-mails / 24 h. Au-delà de 300 au total ou de 20 pour
  // une même personne, on n'envoie plus d'e-mail (la notification dans l'app reste).
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [{ count: total }, { count: mine }] = await Promise.all([
    admin.from('notifications').select('id', { count: 'exact', head: true }).gte('emailed_at', since),
    admin.from('notifications').select('id', { count: 'exact', head: true }).gte('emailed_at', since).eq('user_id', n.user_id),
  ]);
  if ((total ?? 0) >= 300 || (mine ?? 0) >= 20) {
    console.error('Quota e-mail atteint', { total, mine });
    return Response.json({ push, email: 'quota' });
  }

  if (!GMAIL_APP_PASSWORD) {
    console.error('GMAIL_APP_PASSWORD manquant : e-mail non envoyé');
    return Response.json({ push, email: 'no_smtp' });
  }

  // Marque d'abord « envoyé » pour éviter tout doublon si la fonction est rappelée
  const { data: claimed } = await admin
    .from('notifications')
    .update({ emailed_at: new Date().toISOString() })
    .eq('id', id)
    .is('emailed_at', null)
    .select('id');
  if (!claimed?.length) return Response.json({ push, email: 'already' });

  const { data: user } = await admin.auth.admin.getUserById(n.user_id);
  const to = user?.user?.email;
  if (!to) return Response.json({ push, email: 'no_email' });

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
    return Response.json({ push, email: 'smtp_error' }, { status: 502 });
  }

  return Response.json({ push, email: 'sent' });
});
