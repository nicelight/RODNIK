package kinship

import (
	"reflect"
	"testing"
)

func TestNearestRolesFT003(t *testing.T) {
	genders := map[string]string{"father": "male", "mother": "female", "sister": "female", "brother": "male", "unknown": ""}
	links := []LinkFact{
		{Parent: "father", Child: "anchor", Role: "primary", Confirmed: true},
		{Parent: "father", Child: "sister", Role: "primary", Confirmed: true},
		{Parent: "father", Child: "brother", Role: "primary", Confirmed: false},
		{Parent: "father", Child: "unknown", Role: "primary", Confirmed: false},
		{Parent: "mother", Child: "anchor", Role: "primary", Confirmed: true},
		{Parent: "mother", Child: "brother", Role: "primary", Confirmed: true},
		{Parent: "elsewhere", Child: "other", Role: "primary", Confirmed: true},
	}
	want := []NearRole{
		{"brother", "brother", true},
		{"father", "father", true},
		{"mother", "mother", true},
		{"sister", "sister", true},
		{"unknown", "sibling", false},
	}
	if got := Nearest("anchor", genders, links); !reflect.DeepEqual(got, want) {
		t.Fatalf("roles=%+v, want %+v", got, want)
	}
	// Different mothers and unknown gender do not erase the common-parent link.
	if got := Nearest("father", genders, links); !reflect.DeepEqual(got, []NearRole{
		{"anchor", "child", true}, {"brother", "son", false}, {"sister", "daughter", true}, {"unknown", "child", false},
	}) {
		t.Fatalf("children=%+v", got)
	}
}

func TestAdditionalBiologicalEdgesAreTerminalFT003(t *testing.T) {
	genders := map[string]string{"girl": "female", "mother": "female", "grandmother": "female", "bio": "female", "bioGrand": "male", "bioSister": "female", "child": "male", "another": ""}
	links := []LinkFact{
		{Parent: "mother", Child: "girl", Role: "primary", Confirmed: true},
		{Parent: "grandmother", Child: "mother", Role: "primary", Confirmed: true},
		{Parent: "bio", Child: "girl", Role: "additionalBiological", Confirmed: true},
		{Parent: "another", Child: "girl", Role: "additionalBiological", Confirmed: false},
		{Parent: "bio", Child: "bioSister", Role: "primary", Confirmed: true},
		{Parent: "bioGrand", Child: "bio", Role: "primary", Confirmed: true},
		{Parent: "girl", Child: "child", Role: "primary", Confirmed: true},
	}
	want := []NearRole{
		{"another", "biologicalParent", false}, {"bio", "biologicalMother", true}, {"child", "son", true},
		{"grandmother", "grandmother", true}, {"mother", "mother", true},
	}
	if got := Nearest("girl", genders, links); !reflect.DeepEqual(got, want) {
		t.Fatalf("girl roles: %+v", got)
	}
	wantBio := []NearRole{{"bioGrand", "father", true}, {"bioSister", "daughter", true}, {"girl", "biologicalDaughter", true}}
	if got := Nearest("bio", genders, links); !reflect.DeepEqual(got, wantBio) {
		t.Fatalf("biological mother roles: %+v", got)
	}
	checkAbsent := func(anchor, person string) {
		t.Helper()
		for _, role := range Nearest(anchor, genders, links) {
			if role.Person == person {
				t.Fatalf("forbidden %s→%s role %s", anchor, person, role.Role)
			}
		}
	}
	checkAbsent("bioGrand", "girl")
	checkAbsent("bioSister", "girl")
	checkAbsent("child", "bio")
	checkAbsent("girl", "bioGrand")
	// An alternative primary path proves an actual sibling; the additional
	// edge cannot suppress an independent valid relation.
	links = append(links, LinkFact{Parent: "mother", Child: "bioSister", Role: "primary", Confirmed: true})
	got := Nearest("girl", genders, links)
	found := false
	for _, role := range got {
		if role == (NearRole{"bioSister", "sister", true}) {
			found = true
		}
	}
	if !found {
		t.Fatalf("valid primary alternative missing: %+v", got)
	}
}
