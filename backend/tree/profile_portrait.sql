-- name: ApplyPortraitBinding :exec
UPDATE cards SET portrait_manual=true, portrait_material_id=sqlc.narg(material_id), thumbnail_key=sqlc.narg(thumbnail_key),revision=revision+1 WHERE id=sqlc.arg(card_id);

-- name: ApplyPortraitReceipt :exec
UPDATE profile_photo_uploads SET state='ready', applied_revision=$2, next_check_at=now() WHERE id=$1 AND state='pending' AND purpose='profilePortrait';

-- name: ReadCurrentPortraitOriginal :one
SELECT p.object_key,p.content_type FROM cards c JOIN profile_photo_uploads p ON p.id=c.portrait_material_id AND p.card_id=c.id AND p.tree_id=c.tree_id
WHERE c.id=$1 AND c.tree_id=$2 AND c.portrait_manual AND p.purpose='profilePortrait' AND p.state='ready';
