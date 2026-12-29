package access

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// The HTTP form checks run independently of PostgreSQL.
func TestInvitationRevokeHTTPFormat(t *testing.T) {
	mux := http.NewServeMux()
	Register(mux, nil)
	for _, path := range []string{
		"/api/access/invitations",
		"/api/access/invitations?treeId=t",
		"/api/access/invitations?treeId=t&cardId=",
		"/api/access/invitations?treeId=t&treeId=u&cardId=c",
		"/api/access/invitations?treeId=t&cardId=c&extra=x",
	} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		if w.Code != 400 {
			t.Fatalf("malformed list returned %d", w.Code)
		}
	}
	for _, body := range []string{
		`{}`, `{"id":""}`, `{"id":2}`, `{"id":"x","id":"y"}`,
		`{"id":"x","token":"y"}`, `{"id":"x"}{}`,
	} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest(http.MethodPost, "/api/access/invitations/revoke", strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Rodnik", "1")
		mux.ServeHTTP(w, r)
		if w.Code != 400 {
			t.Fatalf("malformed revoke returned %d", w.Code)
		}
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/access/invitations/revoke", strings.NewReader(`{"id":"x"}`)))
	if w.Code != 403 {
		t.Fatalf("missing X-Rodnik accepted: %d", w.Code)
	}
}
