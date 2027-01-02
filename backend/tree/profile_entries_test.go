package tree

import (
	"encoding/json"
	"testing"
)

func str(value string) *string { return &value }

func operations(t *testing.T, raw string) ProfileEntryOperations {
	t.Helper()
	if !validEntryOperationsJSON([]byte(raw)) {
		t.Fatalf("invalid fixture %s", raw)
	}
	var result ProfileEntryOperations
	if err := json.Unmarshal([]byte(raw), &result); err != nil {
		t.Fatal(err)
	}
	return result
}

func TestProfileEntryPlanStableIDsFT005(t *testing.T) {
	s := Service{}
	before := []ProfileEntry{{Id: "a", Organization: str("Одна компания")}, {Id: "b", Organization: str("Одна компания")}}
	p, err := s.planEntrySection("work", before, operations(t, `{"update":[{"id":"a","position":"Инженер","startDate":{"precision":"year","value":"2000"}}],"add":[{"organization":"Завод"}],"order":[{"id":"b"},{"added":0},{"id":"a"}]}`))
	if err != nil {
		t.Fatal(err)
	}
	if len(p.after) != 3 || p.after[0].Id != "b" || p.after[1].Id != "" || p.after[2].Id != "a" ||
		*p.after[2].Organization != "Одна компания" || *p.after[2].Position != "Инженер" || p.after[2].StartDate.Value != "2000" ||
		before[0].Position != nil || before[0].StartDate != nil || !p.changed() {
		t.Fatal(p)
	}
	for _, bad := range []string{
		`{"remove":["foreign"]}`, `{"update":[{"id":"foreign","position":"X"}]}`,
		`{"update":[{"id":"a","position":"X"}],"remove":["a"]}`,
		`{"order":[{"id":"a"},{"id":"a"}]}`, `{"order":[{"id":"a"}]}`,
		`{"add":[{"organization":"X"}],"order":[{"id":"a"},{"id":"b"},{"added":1}]}`,
		`{"add":[{"organization":"X"},{"organization":"Y"}],"order":[{"id":"a"},{"id":"b"},{"added":0},{"added":0}]}`,
		`{"update":[{"id":"a","organization":null}]}`,
		`{"add":[{"institution":"not work"}]}`,
		`{"add":[{"organization":"X","startDate":{"precision":"day","value":"2000-02-30"}}]}`,
		`{"add":[{"organization":"X","startDate":{"precision":"year","value":"2001"},"endDate":{"precision":"year","value":"2000"}}]}`,
	} {
		if _, err := s.planEntrySection("work", before, operations(t, bad)); err == nil {
			t.Fatalf("accepted %s", bad)
		}
	}
	p, err = s.planEntrySection("work", before, operations(t, `{"update":[{"id":"a","position":null}],"order":[{"id":"a"},{"id":"b"}]}`))
	if err != nil || p.changed() {
		t.Fatal("no-op", p, err)
	}
	p, err = s.planEntrySection("work", before, operations(t, `{"remove":["b"],"update":[{"id":"a","startDate":{"precision":"approximateYear","value":"1900"},"endDate":{"precision":"range","value":"1880","end":"1895"}}]}`))
	if err != nil || len(p.after) != 1 || p.after[0].Id != "a" || p.after[0].StartDate.Value != "1900" || p.after[0].EndDate.End == nil {
		t.Fatal(p, err)
	}
}

func TestProfileEntrySocialURLFT005(t *testing.T) {
	s := Service{}
	raw := `{"add":[{"url":"https://example.org/Али?x=1"}]}`
	p, err := s.planEntrySection("socialLinks", nil, operations(t, raw))
	if err != nil || len(p.after) != 1 || *p.after[0].Url != "https://example.org/Али?x=1" {
		t.Fatal(p, err)
	}
	for _, value := range []string{"javascript:alert(1)", "file:///tmp/private", "https://", "//example.org", "https://user:pass@example.org", "data:text/html,test"} {
		raw, _ := json.Marshal(map[string]any{"add": []map[string]string{{"url": value}}})
		if _, err = s.planEntrySection("socialLinks", nil, operations(t, string(raw))); err == nil {
			t.Fatalf("accepted %s", value)
		}
	}
}

func TestProfileEntryJSONStrictFT005(t *testing.T) {
	for _, raw := range []string{
		`null`, `{"add":null}`, `{"add":[null]}`, `{"add":[{"id":null,"name":"A"}]}`,
		`{"add":[{"name":"A","name":"B"}]}`, `{"add":[{"Name":"A"}]}`,
		`{"add":[{"startDate":{"precision":"year","value":"1900","extra":3}}]}`,
		`{"add":[{"startDate":{"precision":"year","value":"1900","end":null}}]}`,
		`{"order":[{"id":"x","added":0}]}`, `{"order":[{"added":null}]}`,
		`{"update":[],"update":[]}`,
	} {
		if validEntryOperationsJSON([]byte(raw)) {
			t.Fatalf("accepted invalid shape %s", raw)
		}
	}
}
