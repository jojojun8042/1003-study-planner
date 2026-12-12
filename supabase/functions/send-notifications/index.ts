// 5분마다 실행되어, 보낼 시간이 된 알림을 각 사용자의 기기로 보낸다.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { dueNotifications, wallNow } from '../_shared/schedule.js';

const WINDOW_MS = 6 * 60 * 1000;

Deno.serve(async (req) => {
  const secret = Deno.env.get('CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) {
    return new Response('forbidden', { status: 403 });
  }

  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com',
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!,
  );

  const { data: subs, error: subErr } = await supabase
    .from('push_subscriptions')
    .select('endpoint, user_id, subscription');
  if (subErr) return Response.json({ error: subErr.message }, { status: 500 });

  const byUser = new Map<string, { endpoint: string; subscription: unknown }[]>();
  for (const s of subs ?? []) {
    if (!byUser.has(s.user_id)) byUser.set(s.user_id, []);
    byUser.get(s.user_id)!.push(s);
  }
  if (byUser.size === 0) return Response.json({ sent: 0 });

  const { data: states, error: stErr } = await supabase
    .from('planner_state')
    .select('user_id, data')
    .in('user_id', [...byUser.keys()]);
  if (stErr) return Response.json({ error: stErr.message }, { status: 500 });

  const now = new Date();
  let sent = 0;

  for (const st of states ?? []) {
    const tz = st.data?.settings?.timezone || 'Asia/Seoul';
    const to = wallNow(tz, now);
    const list = dueNotifications(st.data, to - WINDOW_MS, to);
    for (const n of list) {
      // 이미 보낸 알림이면 건너뛴다
      const { error } = await supabase.from('sent_notifications').insert({ user_id: st.user_id, key: n.key });
      if (error) continue;
      for (const s of byUser.get(st.user_id) ?? []) {
        try {
          await webpush.sendNotification(
            s.subscription as webpush.PushSubscription,
            JSON.stringify({ title: n.title, body: n.body, tag: n.key }),
          );
          sent++;
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) {
            await supabase.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
          }
        }
      }
    }
  }

  // 3일 지난 기록 정리
  await supabase
    .from('sent_notifications')
    .delete()
    .lt('created_at', new Date(now.getTime() - 3 * 86400000).toISOString());

  return Response.json({ sent });
});
