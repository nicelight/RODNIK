-- name: SelectInvitationIssuePage :many
WITH selected AS NOT MATERIALIZED (
    SELECT i.id, i.occurred_at, i.step, i.reason, i.account_id, a.telegram_username, i.feedback_phone, i.feedback_message
    FROM invitation_issues i LEFT JOIN accounts a ON a.id=i.account_id
    WHERE (sqlc.narg(account_id)::bigint IS NULL OR i.account_id=sqlc.narg(account_id)::bigint)
      AND (sqlc.narg(reason)::text IS NULL OR i.reason=sqlc.narg(reason)::text)
      AND (sqlc.narg(from_time)::timestamptz IS NULL OR i.occurred_at>=sqlc.narg(from_time)::timestamptz)
      AND (sqlc.narg(to_time)::timestamptz IS NULL OR i.occurred_at<sqlc.narg(to_time)::timestamptz)
), page_rows AS (
    SELECT * FROM selected ORDER BY occurred_at DESC,id DESC LIMIT 50 OFFSET sqlc.arg(skip_rows)::bigint
)
SELECT totals.total,COALESCE(p.id::text,'')::text AS issue_id,p.occurred_at,p.step,p.reason,p.account_id,p.telegram_username,p.feedback_phone,p.feedback_message
FROM (SELECT count(*) AS total FROM selected) totals
LEFT JOIN page_rows p ON true
ORDER BY p.occurred_at DESC,p.id DESC;
