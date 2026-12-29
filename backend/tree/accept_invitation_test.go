package tree

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAcceptInvitationHTTPFormat(t *testing.T) {
	mux := http.NewServeMux()
	Register(mux, nil, nil)
	for _, body := range []string{
		`{}`, `{"token":null}`, `{"token":1}`, `{"token":""}`, `{"token":" "}`,
		`{"token":"x","token":"y"}`, `{"token":"x","treeId":"f"}`,
		`{"token":"x","cardId":"c"}`, `{"token":"x"}{}`,
		`{"token":"` + strings.Repeat("a", 257) + `"}`,
	} {
		r := httptest.NewRequest(http.MethodPost, "/api/tree/invitations/accept", strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Rodnik", "1")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != 400 {
			t.Fatalf("malformed acceptance returned %d", w.Code)
		}
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, httptest.NewRequest(http.MethodPost, "/api/tree/invitations/accept", strings.NewReader(`{"token":"x"}`)))
	if w.Code != 403 {
		t.Fatalf("acceptance missing X-Rodnik: %d", w.Code)
	}
}
