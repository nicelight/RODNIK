package kinship

import "testing"

func TestInvitationRoles(t *testing.T) {
	links := []LinkFact{{Parent: "grand", Child: "parent", Role: "primary", Confirmed: true}, {Parent: "parent", Child: "lola", Role: "primary", Confirmed: true}}
	a, b := InvitationRoles("lola", "grand", "female", "male", links, nil)
	if a != "granddaughter" || b != "grandfather" {
		t.Fatal("incorrect direct relationship")
	}
	a, b = InvitationRoles("grand", "lola", "male", "female", links, nil)
	if a != "grandfather" || b != "granddaughter" {
		t.Fatal("incorrect reversed relationship")
	}
	// The same two people have both a sibling and an active spouse relation.
	// Neither competing role pair may be presented as certain.
	ambiguousLinks := []LinkFact{{Parent: "p", Child: "s", Role: "primary", Confirmed: true}, {Parent: "p", Child: "r", Role: "primary", Confirmed: true}}
	a, b = InvitationRoles("s", "r", "female", "male", ambiguousLinks, [][2]string{{"s", "r"}})
	if a != "" || b != "" {
		t.Fatal("ambiguous relationship was presented as certain")
	}
	for _, x := range []struct{ sender, recipient, sg, rg string }{{"lola", "grand", "", "male"}, {"lola", "stranger", "female", "male"}} {
		a, b = InvitationRoles(x.sender, x.recipient, x.sg, x.rg, links, nil)
		if a != "" || b != "" {
			t.Fatal("invented relationship")
		}
	}
}

func TestInvitationRolesAdditionalBiologicalFT003(t *testing.T) {
	links := []LinkFact{
		{Parent: "adoptive", Child: "girl", Role: "primary", Confirmed: true},
		{Parent: "grand", Child: "adoptive", Role: "primary", Confirmed: true},
		{Parent: "bio", Child: "girl", Role: "additionalBiological", Confirmed: true},
		{Parent: "bio", Child: "other", Role: "primary", Confirmed: true},
		{Parent: "girl", Child: "child", Role: "primary", Confirmed: true},
		{Parent: "bioGrand", Child: "bio", Role: "primary", Confirmed: true},
		{Parent: "unknown", Child: "girl", Role: "additionalBiological", Confirmed: false},
	}
	for _, tc := range []struct{ s, r, sg, rg, a, b string }{
		{"bio", "girl", "female", "female", "mother", "daughter"},
		{"girl", "bio", "female", "female", "daughter", "mother"},
		{"girl", "grand", "female", "female", "granddaughter", "grandmother"},
		{"bio", "child", "female", "male", "", ""},
		{"child", "bio", "male", "female", "", ""},
		{"other", "girl", "female", "female", "", ""},
		{"girl", "bioGrand", "female", "male", "", ""},
		{"unknown", "girl", "male", "female", "", ""},
	} {
		a, b := InvitationRoles(tc.s, tc.r, tc.sg, tc.rg, links, nil)
		if a != tc.a || b != tc.b {
			t.Fatalf("%s→%s: %s/%s", tc.s, tc.r, a, b)
		}
	}
	links = append(links, LinkFact{Parent: "adoptive", Child: "other", Role: "primary", Confirmed: true})
	a, b := InvitationRoles("girl", "other", "female", "female", links, nil)
	if a != "sister" || b != "sister" {
		t.Fatal("primary alternative lost", a, b)
	}
}
