// Package tree owns people, cards and family relationships.
package tree

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"unicode/utf8"

	"rodnik/access"
)

type Service struct {
	db              *sql.DB
	access          *access.Service
	thumbnailSigner ThumbnailSigner
}

var invalidName = errors.New("invalid name")

func validName(name string) bool {
	return strings.TrimSpace(name) != "" && !strings.ContainsRune(name, 0) && utf8.RuneCountInString(name) <= 8192
}

func (s Service) Start(ctx context.Context, key, name string) (TreeStarted, error) {
	if !validName(name) {
		return TreeStarted{}, invalidName
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return TreeStarted{}, err
	}
	defer tx.Rollback()
	owner, err := s.access.ForTreeStart(ctx, tx, key)
	if err != nil {
		return TreeStarted{}, err
	}
	q := New(tx)
	if owner.TreeID != "" {
		id, err := q.OwnerCard(ctx, OwnerCardParams{TreeID: owner.TreeID, PersonID: owner.PersonID})
		if err != nil {
			return TreeStarted{}, err
		}
		return TreeStarted{TreeId: owner.TreeID, CardId: id}, nil
	}
	id, err := q.CreateTree(ctx)
	if err != nil {
		return TreeStarted{}, err
	}
	person, err := q.CreatePerson(ctx)
	if err != nil {
		return TreeStarted{}, err
	}
	card, err := q.CreateCard(ctx, CreateCardParams{TreeID: id, PersonID: person, Name: name})
	if err != nil {
		return TreeStarted{}, err
	}
	if err = s.access.JoinNewTree(ctx, tx, key, id, person); err != nil {
		return TreeStarted{}, err
	}
	if err = tx.Commit(); err != nil {
		return TreeStarted{}, err
	}
	return TreeStarted{TreeId: id, CardId: card}, nil
}

func (s Service) Read(ctx context.Context, key, requested string) (*FamilyTree, error) {
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	owner, err := s.access.ForTreeRead(ctx, tx, key, requested)
	if err != nil || owner.TreeID == "" {
		return nil, err
	}
	q := New(tx)
	cards, err := q.FamilyCards(ctx, owner.TreeID)
	if err != nil {
		return nil, err
	}
	links, err := q.FamilyLinks(ctx, owner.TreeID)
	if err != nil {
		return nil, err
	}
	marriages, err := q.FamilyMarriages(ctx, owner.TreeID)
	if err != nil {
		return nil, err
	}
	family := &FamilyTree{TreeId: owner.TreeID, PersonId: owner.PersonID,
		Links: make([]ParentLink, len(links)), Marriages: make([]Marriage, len(marriages))}
	for _, c := range cards {
		card := FamilyCard{Id: c.ID, PersonId: c.PersonID, Name: c.Name, Revision: c.Revision, Portrait: portraitDescriptor(c.PortraitManual, c.PortraitMaterialID, c.ThumbnailKey)}
		if err := json.Unmarshal(c.Variants, &card.Variants); err != nil {
			return nil, err
		}
		s.signCardPortrait(ctx, &card, c.ThumbnailKey)
		family.Cards = append(family.Cards, card)
	}
	for i, l := range links {
		family.Links[i] = ParentLink{ParentId: l.ParentID, ChildId: l.ChildID, Certainty: LinkCertainty(l.Certainty), Role: ParentRole(l.Role)}
	}
	for i, m := range marriages {
		family.Marriages[i] = Marriage{Id: m.ID, FirstId: m.FirstID, SecondId: m.SecondID, Active: m.Active}
	}
	return family, nil
}
