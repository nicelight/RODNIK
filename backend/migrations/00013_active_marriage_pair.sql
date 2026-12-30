-- +goose Up
-- Legacy rows, including duplicate active pairs written before the product
-- operation existed, keep their IDs, endpoints, and status. The write service
-- serializes new unions on the tree row; this index supports its pair lookup.
CREATE INDEX marriages_active_pair_lookup
ON marriages(tree_id, (LEAST(first_id,second_id)), (GREATEST(first_id,second_id)), id)
WHERE active;
