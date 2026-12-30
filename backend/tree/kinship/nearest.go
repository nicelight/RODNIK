package kinship

import "sort"

// LinkFact includes the edge's confidence, not a claim about either person.
type LinkFact struct {
	Parent, Child, Role string
	Confirmed           bool
}

// NearRole describes Person relative to the requested anchor.
type NearRole struct {
	Person, Role string
	Confirmed    bool
}

// Nearest computes direct and two-generation roles and shared-parent siblings.
// The additional biological edge is direct-only in either direction. Gender
// is used only when explicitly known; names are not evidence.
func Nearest(anchor string, genders map[string]string, links []LinkFact) []NearRole {
	type key struct{ person, role string }
	roles := make(map[key]bool)
	parents := make(map[string]bool)
	children := make(map[string]bool)
	add := func(person, neutral, female, male string, confirmed bool) {
		if person == anchor {
			return
		}
		role := neutral
		switch genders[person] {
		case "female":
			role = female
		case "male":
			role = male
		}
		k := key{person, role}
		roles[k] = roles[k] || confirmed
	}
	for _, link := range links {
		switch link.Role {
		case "primary":
			if link.Child == anchor {
				add(link.Parent, "parent", "mother", "father", link.Confirmed)
				parents[link.Parent] = link.Confirmed
			}
			if link.Parent == anchor {
				add(link.Child, "child", "daughter", "son", link.Confirmed)
				children[link.Child] = link.Confirmed
			}
		case "additionalBiological":
			if link.Child == anchor {
				add(link.Parent, "biologicalParent", "biologicalMother", "biologicalFather", link.Confirmed)
			}
			if link.Parent == anchor {
				add(link.Child, "biologicalChild", "biologicalDaughter", "biologicalSon", link.Confirmed)
			}
		}
	}
	for _, link := range links {
		if link.Role != "primary" {
			continue
		}
		if certainty, ok := parents[link.Parent]; ok {
			add(link.Child, "sibling", "sister", "brother", certainty && link.Confirmed)
		}
		if certainty, ok := parents[link.Child]; ok {
			add(link.Parent, "grandparent", "grandmother", "grandfather", certainty && link.Confirmed)
		}
		if certainty, ok := children[link.Parent]; ok {
			add(link.Child, "grandchild", "granddaughter", "grandson", certainty && link.Confirmed)
		}
	}
	result := make([]NearRole, 0, len(roles))
	for k, confirmed := range roles {
		result = append(result, NearRole{k.person, k.role, confirmed})
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].Person == result[j].Person {
			return result[i].Role < result[j].Role
		}
		return result[i].Person < result[j].Person
	})
	return result
}
