package tree

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"rodnik/access"
)

func profileFromRow(row PersonProfileCardRow) (PersonProfile, error) {
	var profile PersonProfile
	if err := json.Unmarshal(row.ProfileDetails, &profile); err != nil {
		return PersonProfile{}, err
	}
	profile.Card = FamilyCard{Id: row.ID, PersonId: row.PersonID, Name: row.Name, Revision: row.Revision, Portrait: portraitDescriptor(row.PortraitManual, row.PortraitMaterialID, row.ThumbnailKey)}
	if err := json.Unmarshal(row.Variants, &profile.Card.Variants); err != nil {
		return PersonProfile{}, err
	}
	if row.Gender.Valid {
		gender := PersonProfileGender(row.Gender.String)
		profile.Gender = &gender
	}
	if err := json.Unmarshal(row.BirthDate, &profile.BirthDate); err != nil {
		return PersonProfile{}, err
	}
	return profile, nil
}

func (s Service) ReadPersonProfile(ctx context.Context, key, treeID, viewerID, cardID string) (PersonProfile, error) {
	tx, err := s.db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true, Isolation: sql.LevelRepeatableRead})
	if err != nil {
		return PersonProfile{}, err
	}
	defer tx.Rollback()
	viewer, err := s.access.ForTreeRead(ctx, tx, key, treeID)
	if err != nil {
		return PersonProfile{}, err
	}
	if viewer.TreeID == "" || viewer.PersonID != viewerID {
		return PersonProfile{}, access.ErrTreeAccess
	}
	row, err := New(tx).PersonProfileCard(ctx, PersonProfileCardParams{TreeID: viewer.TreeID, ID: cardID})
	if errors.Is(err, sql.ErrNoRows) {
		return PersonProfile{}, access.ErrTreeAccess
	}
	if err != nil {
		return PersonProfile{}, err
	}
	profile, err := readProfileWithEntries(ctx, New(tx), row)
	if err == nil {
		s.signCardPortrait(ctx, &profile.Card, row.ThumbnailKey)
	}
	return profile, err
}
