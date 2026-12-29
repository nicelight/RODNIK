package access

import (
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
)

func invitationActorSession(r *http.Request) string {
	cookies := r.CookiesNamed(sessionCookie)
	if r.Header.Get("Authorization") != "" || len(cookies) != 1 {
		return ""
	}
	return cookies[0].Value
}
func invitationMarked(r *http.Request) bool {
	values := r.Header.Values("X-Rodnik-Invitation")
	return len(values) == 1 && values[0] == "1"
}
func invitationStep(r *http.Request) string {
	if r.Method != "POST" {
		return ""
	}
	switch r.URL.Path {
	case "/api/access/invitations/revoke":
		return "revoke"
	case "/api/access/telegram", "/api/access/telegram/confirm", "/api/access/telegram/register", "/api/access/telegram/cancel":
		if invitationMarked(r) {
			return "login"
		}
	}
	return ""
}
func (h site) writeInvitationFailure(w http.ResponseWriter, r *http.Request, step string, err error) {
	status := InvitationErrorStatus(err)
	key, saveErr := h.service.RecordInvitationFailure(r.Context(), invitationActorSession(r), step, err)
	if saveErr != nil {
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(503)
		return
	}
	body := map[string]string{}
	if key != "" {
		body["feedbackKey"] = key
	}
	if errors.Is(err, ErrAlreadyMember) {
		body["code"] = "already_member"
	}
	w.Header().Set("Cache-Control", "no-store")
	if len(body) > 0 {
		w.Header().Set("Content-Type", "application/json")
	}
	w.WriteHeader(status)
	if len(body) > 0 {
		json.NewEncoder(w).Encode(body)
	}
}
func (h site) loginFailure(w http.ResponseWriter, r *http.Request, err error) bool {
	if err == nil {
		return false
	}
	if invitationMarked(r) {
		h.writeInvitationFailure(w, r, "login", err)
		return true
	}
	if errors.Is(err, ErrInvitationInvalidRequest) || errors.Is(err, ageUnconfirmed) {
		w.WriteHeader(400)
		return true
	}
	return fail(w, err)
}
func clientIssueBody(r *http.Request) (string, string, bool) {
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	d := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 4096))
	opening, _ := d.Token()
	if media != "application/json" || opening != json.Delim('{') {
		return "", "", false
	}
	var step, reason string
	seen := map[string]bool{}
	for d.More() {
		k, err := d.Token()
		if err != nil {
			return "", "", false
		}
		field, ok := k.(string)
		if !ok || seen[field] {
			return "", "", false
		}
		seen[field] = true
		switch field {
		case "step":
			err = d.Decode(&step)
		case "reason":
			err = d.Decode(&reason)
		default:
			return "", "", false
		}
		if err != nil {
			return "", "", false
		}
	}
	end, err := d.Token()
	return step, reason, err == nil && end == json.Delim('}') && d.Decode(new(any)) == io.EOF && validClientIssue(step, reason)
}
func (h site) ReportInvitationIssue(w http.ResponseWriter, r *http.Request, _ ReportInvitationIssueParams) {
	step, reason, ok := clientIssueBody(r)
	if !ok {
		w.WriteHeader(400)
		return
	}
	feedback := reason == "client_network"
	key, err := h.service.recordInvitationIssue(r.Context(), invitationActorSession(r), step, reason, "client", feedback)
	if err != nil {
		w.WriteHeader(503)
		return
	}
	if !feedback {
		w.WriteHeader(204)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(201)
	json.NewEncoder(w).Encode(map[string]string{"feedbackKey": key})
}
