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
	certainty, parentRole, err := parentFacts(input.Certainty, input.Role)
	if err != nil || (relative == "" && (input.Certainty != nil || input.Role != nil)) {
		return RelativeAdded{}, invalidLink
	}
	if input.Gender != nil && *input.Gender != "male" && *input.Gender != "female" {
		return RelativeAdded{}, invalidName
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
	gender := sql.NullString{}
	if input.Gender != nil {
		gender = sql.NullString{String: string(*input.Gender), Valid: true}
	}
	id, err := q.CreateRelativeCard(ctx, CreateRelativeCardParams{TreeID: owner.TreeID, PersonID: person, Name: name, Variants: encoded, Gender: gender})
	if err != nil {
		return RelativeAdded{}, err
	}
	saved := RelativeAdded{Card: FamilyCard{Id: id, PersonId: person, Name: name, Variants: variants, Revision: 1}}
	if relative != "" {
		link := ParentLink{ParentId: person, ChildId: relative, Certainty: certainty, Role: parentRole}
		if input.ParentId != nil {
			link.ParentId, link.ChildId = relative, person
		}
		if parentRole == "additionalBiological" {
			if err = ensureAdditionalParentCapacity(ctx, q, owner.TreeID, link.ParentId, link.ChildId); err != nil {
				return RelativeAdded{}, err
			}
		}
		err = q.CreateParentLinkWithFacts(ctx, CreateParentLinkWithFactsParams{TreeID: owner.TreeID, ParentID: link.ParentId, ChildID: link.ChildId, Certainty: string(certainty), Role: string(parentRole)})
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
