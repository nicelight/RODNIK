package tree

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"rodnik/tree/kinship"
)

// Routing-only proof: no database, no authenticated-session or ACL claim.
func TestKinshipRouteRegistrationFT004(t *testing.T) {
	mux := http.NewServeMux()
	Register(mux, nil, nil)
	request := httptest.NewRequest("GET", "/api/tree/kinship?treeId=home&firstId=ali&secondId=father", nil)
	_, pattern := mux.Handler(request)
	if pattern != "GET /api/tree/kinship" {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, request)
		t.Fatalf("route absent: pattern=%q status=%d (routing only; no DB/session check)", pattern, w.Code)
	}
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, request)
	if w.Code != 401 || w.Body.Len() != 0 {
		t.Fatalf("anonymous request: status=%d body=%s", w.Code, w.Body)
	}

	for _, query := range []string{"treeId=home&firstId=ali&secondId=ali", "treeId=home&firstId=ali&firstId=father&secondId=father", "treeId=home&firstId=ali", "treeId=home&firstId=ali&secondId="} {
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, httptest.NewRequest("GET", "/api/tree/kinship?"+query, nil))
		if w.Code != 400 || w.Body.Len() != 0 {
			t.Fatalf("invalid query %q status=%d body=%s", query, w.Code, w.Body)
		}
	}
}

// Wire conversion preserves uncertainty and ended unions; this is a pure
// serialization check, not a PostgreSQL or membership test.
func TestKinshipResponseFT004(t *testing.T) {
	names := map[string]string{"ali": "Али", "former": "Бывшая жена", "other": "Не относится к пути"}
	path := kinship.ShortestPath("ali", "former", map[string]string{"ali": "male", "former": "female", "other": ""}, nil, []kinship.MarriageFact{{ID: "ended", First: "ali", Second: "former", Active: false}})
	got := kinshipResponse(path, names)
	if got.Kind != "found" || got.RoleCode == nil || *got.RoleCode != "formerWife" || len(got.Steps) != 1 || got.Steps[0].Active == nil || *got.Steps[0].Active || got.Steps[0].MarriageId == nil || *got.Steps[0].MarriageId != "ended" || len(got.Nodes) != 2 {
		t.Fatalf("wire: %+v", got)
	}
	uncertain := kinshipResponse(kinship.ShortestPath("ali", "former", map[string]string{"ali": "male", "former": ""}, []kinship.LinkFact{{Parent: "former", Child: "ali", Role: "primary"}}, nil), names)
	if len(uncertain.Steps) != 1 || uncertain.Steps[0].Certainty != "unconfirmed" || uncertain.Steps[0].RoleCode != "parent" || uncertain.Steps[0].Role == nil || *uncertain.Steps[0].Role != "primary" || uncertain.Steps[0].MarriageId != nil {
		t.Fatalf("uncertain wire: %+v", uncertain)
	}
	unknown, err := json.Marshal(kinshipResponse(kinship.Path{}, names))
	if err != nil || string(unknown) != "{\"kind\":\"unknown\",\"nodes\":[],\"steps\":[]}" {
		t.Fatalf("unknown: %s (%v)", unknown, err)
	}
}
