-- 「わが家計」の記録を、1つのJSONにして出す。何も書き込まない。
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
-- 行の権限で一部だけが見えるときは、足りないまま出さずに失敗させる。
SET LOCAL row_security = off;

SELECT jsonb_build_object(
  'exported_at', to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'groups', (
    SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id), '[]')
    FROM (SELECT id, name FROM public.groups) r
  ),
  'members', (
    SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.id), '[]')
    FROM (
      SELECT m.id, m.group_id, p.display_name, m.status
      FROM public.group_members m
      JOIN public.profiles p ON p.user_id = m.user_id
    ) r
  ),
  'categories', (
    SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.sort_order, r.id), '[]')
    FROM (
      SELECT id, group_id, type, name, color, sort_order, archived_at
      FROM public.categories
    ) r
  ),
  'transactions', (
    SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.created_at, r.id), '[]')
    FROM (
      SELECT id, group_id, type, amount_minor, transaction_date, category_id,
        recipient_member_id, memo, created_at
      FROM public.transactions
      WHERE deleted_at IS NULL
    ) r
  ),
  'transaction_allocations', (
    SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.transaction_id, r.member_id), '[]')
    FROM (
      SELECT a.transaction_id, a.member_id, a.amount_minor
      FROM public.transaction_allocations a
      JOIN public.transactions t ON t.id = a.transaction_id
      WHERE t.deleted_at IS NULL
    ) r
  ),
  'recurring_transactions', (
    SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.created_at, r.id), '[]')
    FROM (
      SELECT id, group_id, type, name, amount_minor, day_of_month, start_month,
        end_month, category_id, memo, created_at
      FROM public.recurring_transactions
    ) r
  ),
  'recurring_transaction_allocations', (
    SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.recurring_transaction_id, r.member_id), '[]')
    FROM (
      SELECT recurring_transaction_id, member_id, amount_minor
      FROM public.recurring_transaction_allocations
    ) r
  )
);

ROLLBACK;
