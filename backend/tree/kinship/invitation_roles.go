package kinship

// InvitationRoles returns both roles or neither. Only certain supported
// relationships with explicitly known genders get a gendered phrase.
func InvitationRoles(sender, recipient, senderGender, recipientGender string, links []Link, spouses [][2]string) (string, string) {
	if sender == recipient || (senderGender != "male" && senderGender != "female") || (recipientGender != "male" && recipientGender != "female") {
		return "", ""
	}
	parents := map[string][]string{}
	for _, l := range links {
		parents[l.Child] = append(parents[l.Child], l.Parent)
	}
	ancestor := func(child, parent string) int {
		for _, p := range parents[child] {
			if p == parent {
				return 1
			}
		}
		for _, p := range parents[child] {
			for _, g := range parents[p] {
				if g == parent {
					return 2
				}
			}
		}
		return 0
	}
	pick := func(g, m, f string) string {
		if g == "male" {
			return m
		}
		return f
	}
	type pair struct{ a, b string }
	var candidates []pair
	add := func(a, b string) {
		for _, p := range candidates {
			if p.a == a && p.b == b {
				return
			}
		}
		candidates = append(candidates, pair{a, b})
	}
	switch ancestor(sender, recipient) {
	case 1:
		add(pick(senderGender, "son", "daughter"), pick(recipientGender, "father", "mother"))
	case 2:
		add(pick(senderGender, "grandson", "granddaughter"), pick(recipientGender, "grandfather", "grandmother"))
	}
	switch ancestor(recipient, sender) {
	case 1:
		add(pick(senderGender, "father", "mother"), pick(recipientGender, "son", "daughter"))
	case 2:
		add(pick(senderGender, "grandfather", "grandmother"), pick(recipientGender, "grandson", "granddaughter"))
	}
	for _, a := range parents[sender] {
		for _, b := range parents[recipient] {
			if a == b {
				add(pick(senderGender, "brother", "sister"), pick(recipientGender, "brother", "sister"))
			}
		}
	}
	for _, s := range spouses {
		if (s[0] == sender && s[1] == recipient) || (s[1] == sender && s[0] == recipient) {
			add(pick(senderGender, "husband", "wife"), pick(recipientGender, "husband", "wife"))
		}
	}
	if len(candidates) != 1 {
		return "", ""
	}
	return candidates[0].a, candidates[0].b
}
