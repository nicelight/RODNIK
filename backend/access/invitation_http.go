package access

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
)

func invitationFailure(w http.ResponseWriter, err error) bool {
	switch {
	case errors.Is(err, ErrSession):
		w.WriteHeader(401)
	case errors.Is(err, ErrTreeAccess):
		w.WriteHeader(403)
	case err != nil:
		w.WriteHeader(503)
	default:
		return false
	}
	return true
}

func (h site) ListInvitations(w http.ResponseWriter, r *http.Request, params ListInvitationsParams) {
	query, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil || len(query) != 2 || len(query["treeId"]) != 1 || len(query["cardId"]) != 1 || params.TreeId == "" || params.CardId == "" {
		w.WriteHeader(400)
		return
	}
	ids, err := h.service.listInvitations(r.Context(), cookie(r, sessionCookie), params.TreeId, params.CardId)
	if !invitationFailure(w, err) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(ids)
	}
}

func (h site) RevokeInvitation(w http.ResponseWriter, r *http.Request, _ RevokeInvitationParams) {
	id := stringField(r, "id")
	if id == "" {
		h.writeInvitationFailure(w, r, "revoke", ErrInvitationInvalidRequest)
		return
	}
	if err := h.service.revokeInvitation(r.Context(), invitationActorSession(r), id); err != nil {
		h.writeInvitationFailure(w, r, "revoke", err)
		return
	}
	w.WriteHeader(204)
}
