package tree

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"

	"rodnik/access"
)

func (s Service) AddRelative(ctx context.Context, key string, input AddRelativeJSONRequestBody) (RelativeAdded, error) {
	if strings.TrimSpace(input.TreeId) == "" {
		return RelativeAdded{}, invalidName
	}
	return s.addCard(ctx, key, input, false)
}

func (s Service) addCard(ctx context.Context, key string, input AddRelativeJSONRequestBody, firstParent bool) (RelativeAdded, error) {
	var name, relative string
	if input.Name != nil {
		name = *input.Name
	}
	if input.ChildId != nil && input.ParentId != nil {
		return RelativeAdded{}, invalidName
	}
	for _, id := range []*string{input.ChildId, input.ParentId} {
		if id != nil {
			if !validName(*id) {
				return RelativeAdded{}, invalidName
			}
			relative = *id
		}
	}
	if strings.TrimSpace(name) == "" && relative != "" {
		name = ""
	} else if !validName(name) {
		return RelativeAdded{}, invalidName
	}
	variants := []string{}
	if input.Variants != nil {
		for _, v := range *input.Variants {
			if !validName(v) {
				return RelativeAdded{}, invalidName
			}
			variants = append(variants, v)
		}
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return RelativeAdded{}, err
	}
	defer tx.Rollback()
	owner, err := s.access.ForAddRelative(ctx, tx, key)
	if err != nil {
		return RelativeAdded{}, err
	}
	q := New(tx)
	if (firstParent && relative != owner.PersonID) || (!firstParent && input.TreeId != owner.TreeID) {
		return RelativeAdded{}, access.ErrTreeAccess
	}
	if relative != "" {
		_, err = q.OwnerCard(ctx, OwnerCardParams{TreeID: owner.TreeID, PersonID: relative})
		if errors.Is(err, sql.ErrNoRows) {
			return RelativeAdded{}, access.ErrTreeAccess
		}
		if err != nil {
			return RelativeAdded{}, err
		}
	}
	person, err := q.CreatePerson(ctx)
	if err != nil {
		return RelativeAdded{}, err
	}
	encoded, err := json.Marshal(variants)
	if err != nil {
		return RelativeAdded{}, err
	}
	id, err := q.CreateRelativeCard(ctx, CreateRelativeCardParams{TreeID: owner.TreeID, PersonID: person, Name: name, Variants: encoded})
	if err != nil {
		return RelativeAdded{}, err
	}
	saved := RelativeAdded{Card: FamilyCard{Id: id, PersonId: person, Name: name, Variants: variants, Revision: 1}}
	if relative != "" {
		link := ParentLink{ParentId: person, ChildId: relative}
		if input.ParentId != nil {
			link = ParentLink{ParentId: relative, ChildId: person}
		}
		err = q.CreateParentLink(ctx, CreateParentLinkParams{TreeID: owner.TreeID, ParentID: link.ParentId, ChildID: link.ChildId})
		if err != nil {
			return RelativeAdded{}, err
		}
		saved.Link = &link
	}
	if err := tx.Commit(); err != nil {
		return RelativeAdded{}, err
	}
	return saved, nil
}
