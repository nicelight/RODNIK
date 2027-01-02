package kinship

import (
	"fmt"
	"reflect"
	"testing"
)

// These tests exercise the domain search without database or HTTP machinery.
func TestShortestPathFT004(t *testing.T) {
	members := map[string]string{"a": "male", "b": "male", "c": "female", "d": "", "e": "", "bio": "female", "half": "", "isolated": ""}
	links := []LinkFact{
		{Parent: "b", Child: "a", Role: "primary", Confirmed: true},
		{Parent: "c", Child: "b", Role: "primary", Confirmed: false},
		{Parent: "d", Child: "a", Role: "primary", Confirmed: true},
		{Parent: "c", Child: "d", Role: "primary", Confirmed: true},
		{Parent: "e", Child: "d", Role: "primary", Confirmed: true},
		{Parent: "c", Child: "e", Role: "primary", Confirmed: true},
		{Parent: "a", Child: "e", Role: "primary", Confirmed: true},
		{Parent: "bio", Child: "a", Role: "additionalBiological", Confirmed: true},
		{Parent: "bio", Child: "half", Role: "primary", Confirmed: true},
	}
	cases := []struct {
		first, second, role string
		nodes               []string
	}{
		{"a", "c", "grandmother", []string{"a", "b", "c"}},
		{"c", "a", "grandson", []string{"c", "b", "a"}},
		{"a", "bio", "biologicalMother", []string{"a", "bio"}},
		{"bio", "a", "biologicalSon", []string{"bio", "a"}},
		{"a", "half", "", nil},
		{"half", "a", "", nil},
		{"a", "isolated", "", nil},
		{"a", "d", "parent", []string{"a", "d"}},
	}
	for _, tc := range cases {
		t.Run(tc.first+"→"+tc.second, func(t *testing.T) {
			got := ShortestPath(tc.first, tc.second, members, links, nil)
			if !reflect.DeepEqual(got.Nodes, tc.nodes) || got.RoleCode != tc.role {
				t.Fatalf("path=%+v want nodes=%v role=%s", got, tc.nodes, tc.role)
			}
			if len(tc.nodes) > 0 && len(got.Steps) != len(tc.nodes)-1 {
				t.Fatalf("steps: %+v", got.Steps)
			}
		})
	}
	p := ShortestPath("a", "c", members, links, nil)
	if len(p.Steps) != 2 || !p.Steps[0].Confirmed || p.Steps[1].Confirmed || p.Steps[1].RoleCode != "mother" {
		t.Fatalf("confidence: %+v", p)
	}
	for i, j := 0, len(links)-1; i < j; i, j = i+1, j-1 {
		links[i], links[j] = links[j], links[i]
	}
	if got := ShortestPath("a", "c", members, links, nil); !reflect.DeepEqual(got, p) {
		t.Fatalf("unstable result: %+v", got)
	}
}
func TestMarriagePathsFT004(t *testing.T) {
	members := map[string]string{"a": "male", "b": "female", "c": ""}
	marriages := []MarriageFact{
		{ID: "a-old", First: "a", Second: "b", Active: false},
		{ID: "z-active", First: "a", Second: "b", Active: true},
		{ID: "past", First: "a", Second: "c", Active: false},
	}
	p := ShortestPath("a", "b", members, nil, marriages)
	if p.RoleCode != "wife" || len(p.Steps) != 1 || p.Steps[0].MarriageID != "z-active" || !p.Steps[0].Active {
		t.Fatalf("active: %+v", p)
	}
	p = ShortestPath("a", "c", members, nil, marriages)
	if p.RoleCode != "formerSpouse" || len(p.Steps) != 1 || p.Steps[0].MarriageID != "past" || p.Steps[0].Active {
		t.Fatalf("ended: %+v", p)
	}
	p = ShortestPath("b", "c", members, nil, marriages)
	if p.RoleCode != "chain" || len(p.Steps) != 2 {
		t.Fatalf("chain: %+v", p)
	}
}
func BenchmarkShortestPathFT004(b *testing.B) {
	for _, size := range []int{1000, 10000, 100000} {
		b.Run(fmt.Sprint(size), func(b *testing.B) {
			id := func(i int) string { return fmt.Sprintf("%08d", i) }
			members := make(map[string]string, size)
			links := make([]LinkFact, 0, size*2)
			marriages := make([]MarriageFact, 0, size/2)
			for i := 0; i < size; i++ {
				members[id(i)] = ""
				if i > 0 {
					links = append(links, LinkFact{Parent: id(i / 2), Child: id(i), Role: "primary", Confirmed: true})
				}
				if i > 7 && i%13 == 0 {
					links = append(links, LinkFact{Parent: id(i / 4), Child: id(i), Role: "primary", Confirmed: false})
				}
				if i > 3 && i%7 == 0 {
					marriages = append(marriages, MarriageFact{ID: "old" + id(i), First: id(i - 2), Second: id(i), Active: false}, MarriageFact{ID: "new" + id(i), First: id(i - 2), Second: id(i), Active: true})
				}
			}
			first, second := id(size-1), id(size-2)
			b.ResetTimer()
			b.ReportAllocs()
			b.ReportMetric(float64(len(members)+len(links)+len(marriages)), "input_rows/op")
			for i := 0; i < b.N; i++ {
				if got := ShortestPath(first, second, members, links, marriages); len(got.Nodes) < 2 {
					b.Fatal("no path")
				}
			}
		})
	}
}
