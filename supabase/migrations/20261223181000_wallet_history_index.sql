-- Bounded wallet receipt reads are ordered within an account. This index also
-- supports existing owner-only wallet sums without changing any transaction.
create index if not exists coin_ledger_owner_recent_idx on public.coin_ledger(user_id,created_at desc,id desc);
