package kinship

import "sort"

// MarriageFact preserves the identity and status of one historical union.
type MarriageFact struct {
	ID, First, Second string
	Active            bool
}

// PathStep is directed from the previous person to the next.
type PathStep struct {
	From, To, Direction, Type, Role, RoleCode, MarriageID string
	Confirmed, Active                                     bool
}

// Path is the single shortest admissible chain. A zero value means unknown.
type Path struct {
	Nodes    []string
	Steps    []PathStep
	RoleCode string
}

// ShortestPath searches the given immutable snapshot. A supplementary
// biological parent connects only the two ends themselves, never other kin.
func ShortestPath(first, second string, genders map[string]string, links []LinkFact, marriages []MarriageFact) Path {
	_, firstOK := genders[first]
	_, secondOK := genders[second]
	if first == second || !firstOK || !secondOK {
		return Path{}
	}
	adjacency := make(map[string][]PathStep, len(genders))
	add := func(step PathStep) {
		if _, ok := genders[step.From]; !ok {
			return
		}
		if _, ok := genders[step.To]; !ok {
			return
		}
		adjacency[step.From] = append(adjacency[step.From], step)
	}
	for _, link := range links {
		if link.Role == "additionalBiological" && !((link.Parent == first && link.Child == second) || (link.Child == first && link.Parent == second)) {
			continue
		}
		if link.Role != "primary" && link.Role != "additionalBiological" {
			continue
		}
		up, down := "parent", "child"
		if link.Role == "additionalBiological" {
			up, down = "biologicalParent", "biologicalChild"
		}
		add(PathStep{From: link.Child, To: link.Parent, Direction: "parent", Type: "parent", Role: link.Role, Confirmed: link.Confirmed, RoleCode: genderRole(up, genders[link.Parent])})
		add(PathStep{From: link.Parent, To: link.Child, Direction: "child", Type: "parent", Role: link.Role, Confirmed: link.Confirmed, RoleCode: genderRole(down, genders[link.Child])})
	}
	for _, marriage := range marriages {
		role := "spouse"
		if !marriage.Active {
			role = "formerSpouse"
		}
		add(PathStep{From: marriage.First, To: marriage.Second, Direction: "spouse", Type: "marriage", Confirmed: true, Active: marriage.Active, MarriageID: marriage.ID, RoleCode: genderRole(role, genders[marriage.Second])})
		add(PathStep{From: marriage.Second, To: marriage.First, Direction: "spouse", Type: "marriage", Confirmed: true, Active: marriage.Active, MarriageID: marriage.ID, RoleCode: genderRole(role, genders[marriage.First])})
	}
	// Sort only a visited adjacency list. Stable person IDs decide equal
	// shortest paths; when a pair remarried, the active union describes them.
	previous := make(map[string]PathStep)
	seen := map[string]bool{first: true}
	queue := []string{first}
	for i := 0; i < len(queue); i++ {
		next := adjacency[queue[i]]
		sort.Slice(next, func(i, j int) bool {
			a, b := next[i], next[j]
			if a.To != b.To {
				return a.To < b.To
			}
			if a.Type != b.Type {
				return a.Type < b.Type
			}
			if a.Active != b.Active {
				return a.Active
			}
			if a.MarriageID != b.MarriageID {
				return a.MarriageID < b.MarriageID
			}
			if a.Role != b.Role {
				return a.Role < b.Role
			}
			return a.Direction < b.Direction
		})
		for _, step := range next {
			if seen[step.To] {
				continue
			}
			seen[step.To] = true
			previous[step.To] = step
			if step.To == second {
				return reconstructPath(first, second, previous, genders[second])
			}
			queue = append(queue, step.To)
		}
	}
	return Path{}
}

func reconstructPath(first, second string, previous map[string]PathStep, gender string) Path {
	result := Path{Nodes: []string{second}}
	for person := second; person != first; {
		step := previous[person]
		result.Steps = append(result.Steps, step)
		result.Nodes = append(result.Nodes, step.From)
		person = step.From
	}
	for i, j := 0, len(result.Nodes)-1; i < j; i, j = i+1, j-1 {
		result.Nodes[i], result.Nodes[j] = result.Nodes[j], result.Nodes[i]
	}
	for i, j := 0, len(result.Steps)-1; i < j; i, j = i+1, j-1 {
		result.Steps[i], result.Steps[j] = result.Steps[j], result.Steps[i]
	}
	result.RoleCode = "chain"
	if len(result.Steps) == 1 {
		result.RoleCode = result.Steps[0].RoleCode
	}
	if len(result.Steps) == 2 && result.Steps[0].Role == "primary" && result.Steps[1].Role == "primary" {
		switch result.Steps[0].Direction + "/" + result.Steps[1].Direction {
		case "parent/parent":
			result.RoleCode = genderRole("grandparent", gender)
		case "child/child":
			result.RoleCode = genderRole("grandchild", gender)
		case "parent/child":
			result.RoleCode = genderRole("sibling", gender)
		}
	}
	return result
}

func genderRole(neutral, gender string) string {
	var female, male string
	switch neutral {
	case "parent":
		female, male = "mother", "father"
	case "child":
		female, male = "daughter", "son"
	case "grandparent":
		female, male = "grandmother", "grandfather"
	case "grandchild":
		female, male = "granddaughter", "grandson"
	case "sibling":
		female, male = "sister", "brother"
	case "biologicalParent":
		female, male = "biologicalMother", "biologicalFather"
	case "biologicalChild":
		female, male = "biologicalDaughter", "biologicalSon"
	case "spouse":
		female, male = "wife", "husband"
	case "formerSpouse":
		female, male = "formerWife", "formerHusband"
	default:
		return neutral
	}
	switch gender {
	case "female":
		return female
	case "male":
		return male
	}
	return neutral
}
