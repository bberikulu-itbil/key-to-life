-- 0095 (1.32.0): notes written together for several students share a `batch`, so the list shows them as one
-- group; each student's row keeps its own parameters (5 min late for one, 10 for another; who hit whom).
alter table conduct_notes add column if not exists batch uuid;
create index if not exists conduct_notes_batch on conduct_notes (batch) where batch is not null;
