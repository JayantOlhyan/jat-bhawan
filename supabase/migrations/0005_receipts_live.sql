-- Off: receipts carry the "SAMPLE: NOT VALID" watermark (demo). Turn on at launch.
alter table public.trust_settings add column receipts_live boolean not null default false;
