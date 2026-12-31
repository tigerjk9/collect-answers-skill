-- collect-answers: 여섯 자리 코드로 들어와 답을 내면 선생님 화면에 모이는 방. Supabase(PostgreSQL)용. MIT License.
--
-- 담는 것: 접은 문제 한 벌, 기기마다 무작위 표 하나와 접은 답 하나. 이름·계정·접속 주소는 담지 않는다.
-- 방은 정한 시간(1~72시간)이 지나면 열리지 않고 지워진다. 선생님이 닫으면 바로 지워진다.
-- 브라우저는 표를 직접 읽거나 쓸 수 없고 아래 함수 다섯 개로만 드나든다. 두 번 돌려도 된다.
-- 되돌리기: drop table public.collect_answers, public.collect_rooms; 와 collect_ 함수 다섯 개 drop.

create table if not exists public.collect_rooms (
  code       text primary key check (code ~ '^[0-9]{6}$'),
  key_hash   text not null,
  question   text not null check (length(question) <= 24000),
  seq        int  not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists collect_rooms_expires_idx on public.collect_rooms (expires_at);
create index if not exists collect_rooms_created_idx on public.collect_rooms (created_at);

create table if not exists public.collect_answers (
  room   text not null references public.collect_rooms (code) on delete cascade,
  by_id  text not null,
  n      int  not null,
  answer text not null check (length(answer) <= 2000),
  seq    int  not null,
  primary key (room, by_id)
);
create index if not exists collect_answers_seq_idx on public.collect_answers (room, seq);

alter table public.collect_rooms   enable row level security;
alter table public.collect_answers enable row level security;
-- 정책을 일부러 두지 않는다: 표에 바로 닿는 길을 모두 막는다.
revoke all on public.collect_rooms, public.collect_answers from public, anon, authenticated;

-- 1. 방 열기(선생님)
create or replace function public.collect_open(p_question text, p_hours int default 12)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c_per_hour constant int := 120;  -- 한 시간에 열 수 있는 방(모든 사람을 더해)
  c_alive    constant int := 500;  -- 한꺼번에 살아 있는 방. 가득 차면 70MB 남짓
  v_code text; v_exp timestamptz;
  v_key text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if p_question is null or p_question !~ '^[jz][A-Za-z0-9_-]+$' or length(p_question) > 24000
     or p_hours is null or p_hours not between 1 and 72 then
    raise exception 'collect:bad_input';
  end if;
  delete from public.collect_rooms where expires_at < now();
  if (select count(*) from public.collect_rooms where created_at > now() - interval '1 hour') >= c_per_hour
     or (select count(*) from public.collect_rooms) >= c_alive then
    raise exception 'collect:busy';
  end if;
  for i in 1..20 loop
    v_code := lpad(floor(random() * 1000000)::int::text, 6, '0');
    insert into public.collect_rooms (code, key_hash, question, expires_at)
    values (v_code, encode(sha256(convert_to(v_key, 'UTF8')), 'hex'), p_question, now() + make_interval(hours => p_hours))
    on conflict (code) do nothing
    returning expires_at into v_exp;
    if found then return jsonb_build_object('code', v_code, 'key', v_key, 'expires', v_exp); end if;
  end loop;
  raise exception 'collect:busy';
end $$;

-- 2. 문제 받기(학생)
create or replace function public.collect_get(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.collect_rooms;
begin
  select * into v from public.collect_rooms where code = p_code and expires_at > now();
  if not found then raise exception 'collect:not_found'; end if;
  return jsonb_build_object('question', v.question, 'expires', v.expires_at);
end $$;

-- 3. 답 내기(학생). 같은 기기가 다시 내면 나중 것만 남고, 늦게 닿은 옛 답은 버린다
create or replace function public.collect_submit(p_code text, p_by text, p_n int, p_answer text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c_people constant int := 60;  -- 한 방에 낼 수 있는 기기
  v_seq int;
begin
  if p_by is null or p_by !~ '^[A-Za-z0-9_-]{16,40}$' or p_n is null or p_n < 1
     or p_answer is null or p_answer !~ '^[jz][A-Za-z0-9_-]+$' or length(p_answer) > 2000 then
    raise exception 'collect:bad_input';
  end if;
  -- 방 줄을 잠그고 차례를 하나 올린다. 한꺼번에 내도 한 명씩 세고, 선생님 화면이 답을 건너뛰지 않는다
  update public.collect_rooms set seq = seq + 1 where code = p_code and expires_at > now() returning seq into v_seq;
  if not found then raise exception 'collect:not_found'; end if;
  if not exists (select 1 from public.collect_answers where room = p_code and by_id = p_by)
     and (select count(*) from public.collect_answers where room = p_code) >= c_people then
    raise exception 'collect:full';
  end if;
  insert into public.collect_answers as a (room, by_id, n, answer, seq) values (p_code, p_by, p_n, p_answer, v_seq)
  on conflict (room, by_id) do update set n = excluded.n, answer = excluded.answer, seq = excluded.seq where excluded.n >= a.n;
  return jsonb_build_object('sent', true);
end $$;

-- 4. 답 받기(선생님 열쇠가 있어야 한다). p_after 뒤에 바뀐 것만 준다
create or replace function public.collect_results(p_code text, p_key text, p_after int default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.collect_rooms;
begin
  select * into v from public.collect_rooms where code = p_code and expires_at > now();
  if not found then raise exception 'collect:not_found'; end if;
  if p_key is null or v.key_hash <> encode(sha256(convert_to(p_key, 'UTF8')), 'hex') then raise exception 'collect:forbidden'; end if;
  return jsonb_build_object('seq', v.seq, 'expires', v.expires_at, 'answers', coalesce(
    (select jsonb_agg(answer order by by_id) from public.collect_answers where room = p_code and seq > coalesce(p_after, 0) and seq <= v.seq), '[]'::jsonb));
end $$;

-- 5. 방 닫기(선생님 열쇠가 있어야 한다)
create or replace function public.collect_close(p_code text, p_key text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.collect_rooms;
begin
  select * into v from public.collect_rooms where code = p_code;
  if not found then raise exception 'collect:not_found'; end if;
  if p_key is null or v.key_hash <> encode(sha256(convert_to(p_key, 'UTF8')), 'hex') then raise exception 'collect:forbidden'; end if;
  delete from public.collect_rooms where code = p_code;
  return jsonb_build_object('closed', true);
end $$;

revoke execute on function public.collect_open(text, int), public.collect_get(text), public.collect_submit(text, text, int, text),
  public.collect_results(text, text, int), public.collect_close(text, text) from public;
grant execute on function public.collect_open(text, int), public.collect_get(text), public.collect_submit(text, text, int, text),
  public.collect_results(text, text, int), public.collect_close(text, text) to anon, authenticated;

-- 지난 방은 새 방을 열 때마다 지운다. pg_cron 을 켜 두었으면 매시간에도 지운다.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('collect-purge', '17 * * * *', 'delete from public.collect_rooms where expires_at < now()');
  end if;
end $$;
