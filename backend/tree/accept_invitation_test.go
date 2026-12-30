package tree

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAcceptInvitationHTTPFormat(t *testing.T) {
	for _, body := range []string{
		`{}`, `{"token":null}`, `{"token":1}`, `{"token":""}`, `{"token":" "}`,
		`{"token":"x","token":"y"}`, `{"token":"x","treeId":"f"}`,
		`{"token":"x","cardId":"c"}`, `{"token":"x"}{}`,
		`{"token":"` + strings.Repeat("a", 257) + `"}`,
	} {
		r := httptest.NewRequest(http.MethodPost, "/api/tree/invitations/accept", strings.NewReader(body))
		r.Header.Set("Content-Type", "application/json")
		var input AcceptInvitationJSONRequestBody
		if readFields(httptest.NewRecorder(), r, true, map[string]any{"token": &input.Token}) {
			// A syntactically valid empty/blank/oversized token is rejected
			// before the operation opens a transaction. Full HTTP + durable
			// journal assertions run against the isolated integration fixture.
			if _, err := (Service{}).AcceptInvitation(t.Context(), "", input); !errors.Is(err, invalidName) {
				t.Fatal("malformed acceptance passed validation")
			}
		}
	}
}
