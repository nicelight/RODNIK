package tree

import (
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"

	"github.com/oapi-codegen/nullable"

	"rodnik/access"
)

var revisionConflict = errors.New("revision conflict")

// applyNullable preserves absent, explicit null, and value as distinct intents.
func applyNullable[T any](target **T, input nullable.Nullable[T]) {
	if input.IsSpecified() {
		if input.IsNull() {
			*target = nil
		} else {
			value := input.MustGet()
			*target = &value
		}
	}
}

func profileHasExtendedInput(input UpdatePersonNameJSONRequestBody) bool {
	return input.Biography.IsSpecified() || input.BirthDate.IsSpecified() || input.BirthPlace.IsSpecified() || input.DeathDate.IsSpecified() || input.DeathPlace.IsSpecified() || input.FirstName.IsSpecified() || input.Gender.IsSpecified() || input.LastName.IsSpecified() || input.MaidenName.IsSpecified() || input.MiddleName.IsSpecified() || input.Nickname.IsSpecified()
}

func (s Service) validateProfileInput(input UpdatePersonNameJSONRequestBody) bool {
	extended := profileHasExtendedInput(input) || hasEntryOperations(input)
	if input.Revision < 1 || (input.Name == nil && input.Variants == nil && !extended) || (extended && (input.TreeId == nil || input.ViewerPersonId == nil)) {
		return false
	}
	if input.Name != nil && !validName(*input.Name) {
		return false
	}
	if input.Variants != nil {
		for _, v := range *input.Variants {
			if !validName(v) {
				return false
			}
		}
	}
	for _, field := range []nullable.Nullable[string]{input.Biography, input.BirthPlace, input.DeathPlace, input.FirstName, input.LastName, input.MaidenName, input.MiddleName, input.Nickname} {
		if field.IsSpecified() && !field.IsNull() && !validName(field.MustGet()) {
			return false
		}
	}
	if input.Gender.IsSpecified() && !input.Gender.IsNull() {
		switch input.Gender.MustGet() {
		case "male", "female":
		default:
			return false
		}
	}
	for _, field := range []nullable.Nullable[ProfileDate]{input.BirthDate, input.DeathDate} {
		if field.IsSpecified() && !field.IsNull() {
			raw, err := json.Marshal(field.MustGet())
			if err != nil {
				return false
			}
			if err = s.access.ValidateProfileDate(raw); err != nil {
				return false
			}
		}
	}
	return true
}

func applyProfileInput(profile *PersonProfile, input UpdatePersonNameJSONRequestBody) {
	if input.Name != nil {
		profile.Card.Name = *input.Name
	}
	if input.Variants != nil {
		profile.Card.Variants = *input.Variants
	}
	if input.Gender.IsSpecified() {
		if input.Gender.IsNull() {
			profile.Gender = nil
		} else {
			value := PersonProfileGender(input.Gender.MustGet())
			profile.Gender = &value
		}
	}
	applyNullable(&profile.Biography, input.Biography)
	applyNullable(&profile.BirthPlace, input.BirthPlace)
	applyNullable(&profile.DeathPlace, input.DeathPlace)
	applyNullable(&profile.FirstName, input.FirstName)
	applyNullable(&profile.LastName, input.LastName)
	applyNullable(&profile.MaidenName, input.MaidenName)
	applyNullable(&profile.MiddleName, input.MiddleName)
	applyNullable(&profile.Nickname, input.Nickname)
	applyNullable(&profile.BirthDate, input.BirthDate)
	applyNullable(&profile.DeathDate, input.DeathDate)
}

// profileFields keeps the canonical field identifiers and exact JSON values
// in the history. Unset optional fields are represented by JSON null.
func profileFields(p PersonProfile) (map[string]json.RawMessage, error) {
	raw, err := json.Marshal(p)
	if err != nil {
		return nil, err
	}
	fields := make(map[string]json.RawMessage)
	if err = json.Unmarshal(raw, &fields); err != nil {
		return nil, err
	}
	// Only these scalar fields belong to profile_details. Repeated rows,
	// media and subsequent read-only fields must not become scalar history.
	scalar := make(map[string]json.RawMessage)
	for _, field := range []string{"gender", "firstName", "middleName", "lastName", "nickname", "maidenName", "birthPlace", "deathPlace", "biography", "birthDate", "deathDate"} {
		if value, ok := fields[field]; ok {
			scalar[field] = value
		}
	}
	fields = scalar
	for k, v := range map[string]any{"name": p.Card.Name, "variants": p.Card.Variants} {
		fields[k], err = json.Marshal(v)
		if err != nil {
			return nil, err
		}
	}
	return fields, nil
}

func fieldValue(fields map[string]json.RawMessage, field string) json.RawMessage {
	if v, ok := fields[field]; ok {
		return v
	}
	return json.RawMessage("null")
}

type profileChange struct {
	FieldID            string
	OldValue, NewValue json.RawMessage
}

func profileChanges(before, after map[string]json.RawMessage) []profileChange {
	keys := make(map[string]bool)
	for k := range before {
		keys[k] = true
	}
	for k := range after {
		keys[k] = true
	}
	var changes []profileChange
	for k := range keys {
		old, next := fieldValue(before, k), fieldValue(after, k)
		if !bytes.Equal(old, next) {
			changes = append(changes, profileChange{k, old, next})
		}
	}
	return changes
}

func recordProfileChanges(ctx context.Context, q *Queries, cardID, author string, revision int32, changes []profileChange) error {
	for _, c := range changes {
		if err := q.RecordProfileChange(ctx, RecordProfileChangeParams{CardID: cardID, Revision: revision, FieldID: c.FieldID, AuthorID: author, OldValue: c.OldValue, NewValue: c.NewValue}); err != nil {
			return err
		}
	}
	return nil
}

func (s Service) UpdatePersonName(ctx context.Context, key, id string, input UpdatePersonNameJSONRequestBody) (PersonProfile, error) {
	if !s.validateProfileInput(input) {
		return PersonProfile{}, invalidName
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return PersonProfile{}, err
	}
	defer tx.Rollback()
	author, err := s.access.ForNameEdit(ctx, tx, key)
	if err != nil {
		return PersonProfile{}, err
	}
	if (input.TreeId != nil || input.ViewerPersonId != nil) &&
		(input.TreeId == nil || input.ViewerPersonId == nil || *input.TreeId != author.TreeID || *input.ViewerPersonId != author.PersonID) {
		return PersonProfile{}, access.ErrTreeAccess
	}
	q := New(tx)
	card, err := q.LockNameCard(ctx, LockNameCardParams{TreeID: author.TreeID, ID: id})
	if errors.Is(err, sql.ErrNoRows) {
		return PersonProfile{}, access.ErrTreeAccess
	}
	if err != nil {
		return PersonProfile{}, err
	}
	permission := checkCardEdit(ctx, q, s.access, tx, author, card)
	if permission != nil && !errors.Is(permission, access.ErrApprovalRequired) {
		return PersonProfile{}, permission
	}
	if card.Revision != input.Revision {
		return PersonProfile{}, revisionConflict
	}
	if permission != nil {
		return PersonProfile{}, permission
	}
	current, err := q.PersonProfileCard(ctx, PersonProfileCardParams{TreeID: author.TreeID, ID: id})
	if err != nil {
		return PersonProfile{}, err
	}
	profile, err := profileFromRow(current)
	if err != nil {
		return PersonProfile{}, err
	}
	before, err := profileFields(profile)
	if err != nil {
		return PersonProfile{}, err
	}
	applyProfileInput(&profile, input)
	after, err := profileFields(profile)
	if err != nil {
		return PersonProfile{}, err
	}
	changes := profileChanges(before, after)
	entries, err := readProfileEntries(ctx, q, id)
	if err != nil {
		return PersonProfile{}, err
	}
	plans, err := s.planProfileEntries(entries, input)
	if err != nil {
		return PersonProfile{}, err
	}
	if len(changes) == 0 && len(plans) == 0 {
		attachProfileEntries(&profile, entries)
		s.signCardPortrait(ctx, &profile.Card, current.ThumbnailKey)
		return profile, nil
	}
	entryChanges, err := applyEntryPlans(ctx, q, id, plans)
	if err != nil {
		return PersonProfile{}, err
	}
	changes = append(changes, entryChanges...)
	gender := sql.NullString{}
	if profile.Gender != nil {
		gender = sql.NullString{Valid: true, String: string(*profile.Gender)}
	}
	birth := fieldValue(after, "birthDate")
	variants := fieldValue(after, "variants")
	for _, k := range []string{"name", "variants", "gender", "birthDate"} {
		delete(after, k)
	}
	details, err := json.Marshal(after)
	if err != nil {
		return PersonProfile{}, err
	}
	if err = q.ApplyPersonProfile(ctx, ApplyPersonProfileParams{CardID: id, Name: profile.Card.Name, Variants: variants, Gender: gender, BirthDate: birth, ProfileDetails: details}); err != nil {
		return PersonProfile{}, err
	}
	if err = recordProfileChanges(ctx, q, id, author.PersonID, card.Revision+1, changes); err != nil {
		return PersonProfile{}, err
	}
	current, err = q.PersonProfileCard(ctx, PersonProfileCardParams{TreeID: author.TreeID, ID: id})
	if err != nil {
		return PersonProfile{}, err
	}
	profile, err = readProfileWithEntries(ctx, q, current)
	if err != nil {
		return PersonProfile{}, err
	}
	if err = tx.Commit(); err != nil {
		return PersonProfile{}, err
	}
	s.signCardPortrait(ctx, &profile.Card, current.ThumbnailKey)
	return profile, nil
}
