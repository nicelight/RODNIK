package tree

import "context"

// The original first-parent operation only accepts the member's own ID.
func (s Service) AddParent(ctx context.Context, key, childID, name string) (ParentAdded, error) {
	if !validName(name) || childID == "" {
		return ParentAdded{}, invalidName
	}
	saved, err := s.addCard(ctx, key, AddRelativeJSONRequestBody{Name: &name, ChildId: &childID}, true)
	if err != nil {
		return ParentAdded{}, err
	}
	return ParentAdded{Card: saved.Card, Link: *saved.Link}, nil
}
