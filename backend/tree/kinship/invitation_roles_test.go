package kinship

import "testing"

func TestInvitationRoles(t *testing.T) {
	links := []Link{{Parent: "grand", Child: "parent"}, {Parent: "parent", Child: "lola"}}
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
	ambiguousLinks := []Link{{Parent: "p", Child: "s"}, {Parent: "p", Child: "r"}}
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
