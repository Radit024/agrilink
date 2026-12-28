-- ============================================================
-- AGRICHAIN MIGRATION 004 — pusat peringatan & tindak lanjut
-- (REKOMENDASI-FITUR §4.3). Status penanganan peringatan disimpan
-- off-chain, TERPISAH dari hasil evaluasi kondisi batch: menandai
-- peringatan selesai tidak pernah mengubah condition_status/
-- data_quality_status pada tabel batches.
-- ============================================================

-- Satu tugas penanganan per (batch, kategori, tanda tangan peringatan):
-- gangguan berulang tidak membuat banyak tugas identik.
create table alert_followups (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  category text not null check (category in ('AT_RISK', 'DATA_UNAVAILABLE', 'OPERATIONAL')),
  -- tanda tangan peringatan: alasan evaluasi (dinormalisasi) atau kode peringatan operasional
  alert_key text not null default '',
  parameter_code text not null default ''
    check (parameter_code in ('', 'TEMPERATURE', 'HUMIDITY', 'SHOCK_LEVEL', 'DOOR_OPEN_DURATION')),
  status text not null check (status in ('BARU', 'DITINJAU', 'SELESAI')) default 'BARU',
  latest_note text,
  handled_by_app_user uuid references app_users(id) on delete set null,
  first_alert_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, category, alert_key)
);

create index alert_followups_batch_idx on alert_followups (batch_id, updated_at desc);
create index alert_followups_status_idx on alert_followups (status, updated_at desc);

-- Riwayat perubahan status penanganan (append-only): aktor + waktu + catatan.
create table alert_followup_history (
  id uuid primary key default gen_random_uuid(),
  followup_id uuid not null references alert_followups(id) on delete cascade,
  from_status text check (from_status in ('BARU', 'DITINJAU', 'SELESAI')),
  to_status text not null check (to_status in ('BARU', 'DITINJAU', 'SELESAI')),
  note text,
  actor_user_id uuid references app_users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index alert_followup_history_followup_idx
  on alert_followup_history (followup_id, created_at desc);

alter table alert_followups enable row level security;
alter table alert_followup_history enable row level security;
