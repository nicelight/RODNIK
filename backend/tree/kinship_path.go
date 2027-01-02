package tree

import (
	"context"
	"database/sql"

	"rodnik/access"
	"rodnik/tree/kinship"
)

func validKinshipPair(treeID, firstID, secondID string) bool {
	return validName(treeID) && validName(firstID) && validName(secondID) && firstID != secondID
}

// ReadKinshipPath only uses facts from the same authorized read-only snapshot.
// The response contains the selected path, never the source graph.
func (s Service) ReadKinshipPath(ctx context.Context, key, treeID, firstID, secondID string) (KinshipPath, error) {
	if !validKinshipPair(treeID, firstID, secondID) {
		return KinshipPath{}, invalidLink
	}
	if key == "" {
		return KinshipPath{}, access.ErrSession
	}
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return KinshipPath{}, err
	}
	defer tx.Rollback()
	member, err := s.access.ForTreeRead(ctx, tx, key, treeID)
	if err != nil {
		return KinshipPath{}, err
	}
	q := New(tx)
	people, err := q.KinshipPeople(ctx, member.TreeID)
	if err != nil {
		return KinshipPath{}, err
	}
	names, genders := make(map[string]string, len(people)), make(map[string]string, len(people))
	for _, person := range people {
		names[person.PersonID] = person.Name
		genders[person.PersonID] = person.Gender.String
	}
	_, firstOK := names[firstID]
	_, secondOK := names[secondID]
	if !firstOK || !secondOK {
		return KinshipPath{}, access.ErrTreeAccess
	}
	rows, err := q.FamilyLinks(ctx, member.TreeID)
	if err != nil {
		return KinshipPath{}, err
	}
	links := make([]kinship.LinkFact, len(rows))
	for i, row := range rows {
		links[i] = kinship.LinkFact{Parent: row.ParentID, Child: row.ChildID, Role: row.Role, Confirmed: row.Certainty == "confirmed"}
	}
	unions, err := q.FamilyMarriages(ctx, member.TreeID)
	if err != nil {
		return KinshipPath{}, err
	}
	marriages := make([]kinship.MarriageFact, len(unions))
	for i, union := range unions {
		marriages[i] = kinship.MarriageFact{ID: union.ID, First: union.FirstID, Second: union.SecondID, Active: union.Active}
	}
	return kinshipResponse(kinship.ShortestPath(firstID, secondID, genders, links, marriages), names), nil
}

func kinshipResponse(path kinship.Path, names map[string]string) KinshipPath {
	result := KinshipPath{Kind: "unknown", Nodes: []KinshipNode{}, Steps: []KinshipStep{}}
	if len(path.Nodes) == 0 {
		return result
	}
	result.Kind = "found"
	role := KinshipRole(path.RoleCode)
	result.RoleCode = &role
	for _, person := range path.Nodes {
		result.Nodes = append(result.Nodes, KinshipNode{PersonId: person, Name: names[person]})
	}
	for _, step := range path.Steps {
		certainty := LinkCertainty("unconfirmed")
		if step.Confirmed {
			certainty = "confirmed"
		}
		item := KinshipStep{FromId: step.From, ToId: step.To, Direction: KinshipStepDirection(step.Direction), Type: KinshipStepType(step.Type), Certainty: certainty, RoleCode: KinshipRole(step.RoleCode)}
		if step.Type == "marriage" {
			id, active := step.MarriageID, step.Active
			item.MarriageId = &id
			item.Active = &active
		} else {
			role := ParentRole(step.Role)
			item.Role = &role
		}
		result.Steps = append(result.Steps, item)
	}
	return result
}
