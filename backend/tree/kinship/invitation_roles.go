package kinship

import "strings"

// InvitationRoles returns both roles or neither. Only one unambiguous,
// confirmed relationship with explicitly known genders gets a phrase.
func InvitationRoles(sender, recipient, senderGender, recipientGender string, links []LinkFact, spouses [][2]string) (string, string) {
	if sender == recipient || (senderGender != "male" && senderGender != "female") || (recipientGender != "male" && recipientGender != "female") {
		return "", ""
	}
	genders := map[string]string{sender: senderGender, recipient: recipientGender}
	confirmed := make([]LinkFact, 0, len(links))
	for _, link := range links {
		if link.Confirmed {
			confirmed = append(confirmed, link)
		}
	}
	roles := func(anchor, target string) map[string]bool {
		result := make(map[string]bool)
		for _, item := range Nearest(anchor, genders, confirmed) {
			if item.Person != target {
				continue
			}
			// FT-002 has established gendered labels. The new direct-only
			// biological relation retains these labels for invitation preview;
			// the tree itself exposes its distinct biological role.
			role := strings.ToLower(strings.TrimPrefix(item.Role, "biological"))
			result[role] = true
		}
		for _, pair := range spouses {
			if (pair[0] == anchor && pair[1] == target) || (pair[1] == anchor && pair[0] == target) {
				if genders[target] == "male" {
					result["husband"] = true
				} else {
					result["wife"] = true
				}
			}
		}
		return result
	}
	a, b := roles(recipient, sender), roles(sender, recipient)
	if len(a) != 1 || len(b) != 1 {
		return "", ""
	}
	for senderRole := range a {
		for recipientRole := range b {
			return senderRole, recipientRole
		}
	}
	return "", ""
}
