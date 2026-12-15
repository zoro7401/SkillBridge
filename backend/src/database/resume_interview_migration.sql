-- Migration for AI Resume & Interview features
-- Table: resumes

create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  file_url text,
  parsed_text text,
  score int,
  analysis_json jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_resumes_user_id on public.resumes(user_id);

alter table public.resumes enable row level security;

drop policy if exists "Users can view their own resumes" on public.resumes;
create policy "Users can view their own resumes"
  on public.resumes for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own resumes" on public.resumes;
create policy "Users can insert their own resumes"
  on public.resumes for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own resumes" on public.resumes;
create policy "Users can update their own resumes"
  on public.resumes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own resumes" on public.resumes;
create policy "Users can delete their own resumes"
  on public.resumes for delete
  using (auth.uid() = user_id);

-- Table: interview_sessions
create table if not exists public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  resume_id uuid references public.resumes(id) on delete set null,
  target_role text not null,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists idx_interview_sessions_user_id on public.interview_sessions(user_id);

alter table public.interview_sessions enable row level security;

drop policy if exists "Users can view their own interview sessions" on public.interview_sessions;
create policy "Users can view their own interview sessions"
  on public.interview_sessions for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own interview sessions" on public.interview_sessions;
create policy "Users can insert their own interview sessions"
  on public.interview_sessions for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own interview sessions" on public.interview_sessions;
create policy "Users can update their own interview sessions"
  on public.interview_sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete their own interview sessions" on public.interview_sessions;
create policy "Users can delete their own interview sessions"
  on public.interview_sessions for delete
  using (auth.uid() = user_id);

-- Table: interview_answers
create table if not exists public.interview_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  question_text text not null,
  question_type text not null check (question_type in ('technical', 'hr')),
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  answer_text text,
  score int,
  feedback_json jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_interview_answers_session_id on public.interview_answers(session_id);

alter table public.interview_answers enable row level security;

drop policy if exists "Users can view their own interview answers" on public.interview_answers;
create policy "Users can view their own interview answers"
  on public.interview_answers for select
  using (
    exists (
      select 1 from public.interview_sessions s
      where s.id = interview_answers.session_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users can insert their own interview answers" on public.interview_answers;
create policy "Users can insert their own interview answers"
  on public.interview_answers for insert
  with check (
    exists (
      select 1 from public.interview_sessions s
      where s.id = interview_answers.session_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users can update their own interview answers" on public.interview_answers;
create policy "Users can update their own interview answers"
  on public.interview_answers for update
  using (
    exists (
      select 1 from public.interview_sessions s
      where s.id = interview_answers.session_id and s.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.interview_sessions s
      where s.id = interview_answers.session_id and s.user_id = auth.uid()
    )
  );

drop policy if exists "Users can delete their own interview answers" on public.interview_answers;
create policy "Users can delete their own interview answers"
  on public.interview_answers for delete
  using (
    exists (
      select 1 from public.interview_sessions s
      where s.id = interview_answers.session_id and s.user_id = auth.uid()
    )
  );

-- Performance indexes
create index if not exists idx_resumes_user_id on public.resumes(user_id);
create index if not exists idx_interview_sessions_user_created on public.interview_sessions(user_id, created_at desc);
