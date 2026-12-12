-- Supabase 대시보드 > SQL Editor 에 붙여넣고 실행한다.

-- 1) 사용자별 플래너 데이터 (전체를 JSON 하나로 저장)
create table if not exists public.planner_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.planner_state enable row level security;

drop policy if exists "own state select" on public.planner_state;
drop policy if exists "own state insert" on public.planner_state;
drop policy if exists "own state update" on public.planner_state;
create policy "own state select" on public.planner_state for select using (auth.uid() = user_id);
create policy "own state insert" on public.planner_state for insert with check (auth.uid() = user_id);
create policy "own state update" on public.planner_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2) 기기별 푸시 알림 구독 정보
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  subscription jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "own subs all" on public.push_subscriptions;
create policy "own subs all" on public.push_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 3) 이미 보낸 알림 기록 (같은 알림을 두 번 보내지 않기 위해). 서버 함수만 사용한다.
create table if not exists public.sent_notifications (
  user_id uuid not null,
  key text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.sent_notifications enable row level security;
