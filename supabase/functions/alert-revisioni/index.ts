// ============================================================
//  Supabase Edge Function — email di alert scadenza revisioni
//  Invia una email quando un mezzo ha la revisione in scadenza.
//
//  Deploy:
//    supabase functions deploy alert-revisioni
//  Segreti da impostare:
//    supabase secrets set RESEND_API_KEY=...            (resend.com, piano gratuito)
//    supabase secrets set ALERT_EMAIL_TO=flotta@cri.it  (destinatari, separati da virgola)
//    supabase secrets set ALERT_EMAIL_FROM=alert@tuodominio.it
//  Schedulazione (giornaliera) — vedi supabase/cron.sql
// ============================================================
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const GIORNI_PREAVVISO = 30; // avvisa entro N giorni dalla scadenza

Deno.serve(async () => {
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const oggi = new Date();
  const limite = new Date(oggi.getTime() + GIORNI_PREAVVISO * 86400000).toISOString().slice(0, 10);

  const { data: mezzi, error } = await sb.from('mezzi')
    .select('identificativo, marca, modello, parco, scadenza_revisione')
    .eq('attivo', true)
    .not('scadenza_revisione', 'is', null)
    .lte('scadenza_revisione', limite)
    .order('scadenza_revisione');
  if (error) return new Response(error.message, { status: 500 });
  if (!mezzi || mezzi.length === 0) return new Response('Nessuna scadenza imminente', { status: 200 });

  const righe = mezzi.map(m => {
    const gg = Math.round((new Date(m.scadenza_revisione).getTime() - oggi.getTime()) / 86400000);
    const stato = gg < 0 ? `SCADUTA da ${Math.abs(gg)} gg` : `scade tra ${gg} gg`;
    return `<tr><td><b>${m.identificativo}</b></td><td>${m.marca ?? ''} ${m.modello ?? ''}</td><td>${m.parco ?? ''}</td><td>${m.scadenza_revisione}</td><td>${stato}</td></tr>`;
  }).join('');

  const html = `<h2>Revisioni in scadenza — Mezzi CRI</h2>
    <p>${mezzi.length} mezzi da controllare entro ${GIORNI_PREAVVISO} giorni:</p>
    <table border="1" cellpadding="6" cellspacing="0" style="border-collapse:collapse">
    <tr><th>Mezzo</th><th>Veicolo</th><th>Sede</th><th>Scadenza</th><th>Stato</th></tr>${righe}</table>`;

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('ALERT_EMAIL_FROM'),
      to: (Deno.env.get('ALERT_EMAIL_TO') ?? '').split(','),
      subject: `⚠️ ${mezzi.length} revisioni in scadenza — Mezzi CRI`,
      html,
    }),
  });
  return new Response(await resp.text(), { status: resp.ok ? 200 : 500 });
});
