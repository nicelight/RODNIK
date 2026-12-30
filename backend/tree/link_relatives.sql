-- name: EnsureParentLink :exec
INSERT INTO parent_links(tree_id,parent_id,child_id,certainty,role)
VALUES ($1,$2,$3,$4,$5)
ON CONFLICT (tree_id,parent_id,child_id) DO NOTHING;

-- name: ReadParentLink :one
SELECT parent_id,child_id,certainty,role FROM parent_links
WHERE tree_id=$1 AND parent_id=$2 AND child_id=$3;

-- name: NearestLinkFacts :many
WITH anchor_parents AS (
    SELECT l.parent_id FROM parent_links l
    WHERE l.tree_id=sqlc.arg(tree_id) AND l.child_id=sqlc.arg(person_id) AND l.role='primary'
), anchor_children AS (
    SELECT l.child_id FROM parent_links l
    WHERE l.tree_id=sqlc.arg(tree_id) AND l.parent_id=sqlc.arg(person_id) AND l.role='primary'
), nearby AS (
    SELECT l.parent_id,l.child_id,l.certainty,l.role FROM parent_links l
    WHERE l.tree_id=sqlc.arg(tree_id) AND l.parent_id=sqlc.arg(person_id)
    UNION
    SELECT l.parent_id,l.child_id,l.certainty,l.role FROM parent_links l
    WHERE l.tree_id=sqlc.arg(tree_id) AND l.child_id=sqlc.arg(person_id)
    UNION
    SELECT l.parent_id,l.child_id,l.certainty,l.role FROM parent_links l JOIN anchor_parents a ON a.parent_id=l.parent_id
    WHERE l.tree_id=sqlc.arg(tree_id) AND l.role='primary'
    UNION
    SELECT l.parent_id,l.child_id,l.certainty,l.role FROM parent_links l JOIN anchor_parents a ON a.parent_id=l.child_id
    WHERE l.tree_id=sqlc.arg(tree_id) AND l.role='primary'
    UNION
    SELECT l.parent_id,l.child_id,l.certainty,l.role FROM parent_links l JOIN anchor_children a ON a.child_id=l.parent_id
    WHERE l.tree_id=sqlc.arg(tree_id) AND l.role='primary'
)
SELECT n.parent_id,n.child_id,n.certainty,n.role,p.gender AS parent_gender,c.gender AS child_gender
FROM nearby n
JOIN cards p ON p.tree_id=sqlc.arg(tree_id) AND p.person_id=n.parent_id
JOIN cards c ON c.tree_id=sqlc.arg(tree_id) AND c.person_id=n.child_id;

-- name: LockRelationshipChild :one
SELECT id FROM cards WHERE tree_id=$1 AND person_id=$2 FOR NO KEY UPDATE;

-- name: CountAdditionalParents :one
SELECT count(*) FROM parent_links WHERE tree_id=$1 AND child_id=$2 AND role='additionalBiological';
