-- English spellings of a donor's name and village, set by the office when the
-- automatic transliteration of the Hindi entry is not how the family writes it.
-- Both optional: English pages show these first, else the transliteration.
-- Safe to run twice.
--
-- Rollback (drops only what this adds; the Hindi entries are untouched):
--   alter table public.donations drop column if exists donor_name_en, drop column if exists donor_village_en;

alter table public.donations add column if not exists donor_name_en text;
alter table public.donations add column if not exists donor_village_en text;

do $$ begin
  alter table public.donations add constraint donations_donor_name_en_len check (donor_name_en is null or char_length(donor_name_en) between 1 and 120);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.donations add constraint donations_donor_village_en_len check (donor_village_en is null or char_length(donor_village_en) between 1 and 120);
exception when duplicate_object then null; end $$;
