-- Evaluasi tanpa data wajib dicatat sebagai NOT_EVALUATED, bukan COMPLIANT.
-- Hanya melonggarkan CHECK; baris lama tidak berubah dan aman dijalankan ulang.
alter table condition_evaluations
  drop constraint if exists condition_evaluations_condition_status_check;
alter table condition_evaluations
  add constraint condition_evaluations_condition_status_check
  check (condition_status in ('NOT_EVALUATED','COMPLIANT','AT_RISK'));
