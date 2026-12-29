// Package kinship operates on person IDs, independently of storage.
package kinship

type Link struct{ Parent, Child string }

// OlderOnSide finds relatives above the author on the target's side.
// Trace each parental line up to common ancestors and down to collateral
// relatives. Never climb from a descendant to their other parent.
func OlderOnSide(author, target string, links []Link) map[string]bool {
	parents, children := map[string][]string{}, map[string][]string{}
	for _, link := range links {
		parents[link.Child] = append(parents[link.Child], link.Parent)
		children[link.Parent] = append(children[link.Parent], link.Child)
	}
	result := map[string]bool{}
	for _, parent := range parents[author] {
		type step struct {
			id         string
			level      int
			descending bool
		}
		queue := []step{{parent, 1, false}}
		seen := map[string]bool{author: true}
		older := map[string]bool{}
		for len(queue) > 0 {
			current := queue[0]
			queue = queue[1:]
			if seen[current.id] {
				continue
			}
			seen[current.id] = true
			if current.level <= 0 {
				continue
			}
			older[current.id] = true
			if !current.descending {
				for _, id := range parents[current.id] {
					queue = append(queue, step{id, current.level + 1, false})
				}
			}
			if current.level > 1 {
				for _, id := range children[current.id] {
					queue = append(queue, step{id, current.level - 1, true})
				}
			}
		}
		if older[target] {
			for id := range older {
				result[id] = true
			}
		}
	}
	return result
}
