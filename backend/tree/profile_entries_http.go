package tree

import (
	"bytes"
	"encoding/json"
	"io"
)

func isEntrySection(field string) bool {
	switch field {
	case "education", "work", "residence", "interests", "socialLinks":
		return true
	default:
		return false
	}
}

func entryObject(raw []byte, keys ...string) (map[string]json.RawMessage, bool) {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	open, err := decoder.Token()
	if err != nil || open != json.Delim('{') {
		return nil, false
	}
	allowed := make(map[string]bool, len(keys))
	for _, key := range keys {
		allowed[key] = true
	}
	fields := make(map[string]json.RawMessage)
	for decoder.More() {
		token, err := decoder.Token()
		key, ok := token.(string)
		if err != nil || !ok || !allowed[key] {
			return nil, false
		}
		if _, exists := fields[key]; exists {
			return nil, false
		}
		var value json.RawMessage
		if err = decoder.Decode(&value); err != nil {
			return nil, false
		}
		fields[key] = value
	}
	close, err := decoder.Token()
	return fields, err == nil && close == json.Delim('}') && decoder.Decode(new(any)) == io.EOF
}

// Validate exact property names and distinguish explicit clears at nested
// fields. Generated nullable/date types alone accept extra or duplicate JSON keys.
func validEntryOperationsJSON(raw []byte) bool {
	groups, ok := entryObject(raw, "add", "update", "remove", "order")
	if !ok {
		return false
	}
	for operation, value := range groups {
		if bytes.Equal(value, []byte("null")) {
			return false
		}
		if operation == "remove" {
			var ids []string
			if json.Unmarshal(value, &ids) != nil {
				return false
			}
			continue
		}
		var items []json.RawMessage
		if json.Unmarshal(value, &items) != nil {
			return false
		}
		for _, item := range items {
			if operation == "order" {
				descriptor, ok := entryObject(item, "id", "added")
				if !ok || len(descriptor) != 1 {
					return false
				}
				for _, v := range descriptor {
					if bytes.Equal(v, []byte("null")) {
						return false
					}
				}
				continue
			}
			fields, ok := entryObject(item, "id", "institution", "specialty", "organization", "position", "country", "city", "village", "name", "url", "startDate", "endDate")
			if !ok {
				return false
			}
			if id, exists := fields["id"]; exists && (operation == "add" || bytes.Equal(id, []byte("null"))) {
				return false
			}
			for _, key := range []string{"startDate", "endDate"} {
				date, exists := fields[key]
				if !exists || bytes.Equal(date, []byte("null")) {
					continue
				}
				parts, valid := entryObject(date, "precision", "value", "end")
				if !valid {
					return false
				}
				for _, v := range parts {
					if bytes.Equal(v, []byte("null")) {
						return false
					}
				}
			}
		}
	}
	return true
}
