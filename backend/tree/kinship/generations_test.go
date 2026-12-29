package kinship

import (
	"reflect"
	"testing"
)

func TestOlderOnSide(t *testing.T) {
	links := []Link{{"father", "me"}, {"mother", "me"}, {"grand", "father"}, {"grand", "aunt"}, {"aunt", "cousin"}, {"me", "child"}, {"mother", "sibling"}}
	for _, id := range []string{"grand", "aunt"} {
		if got := OlderOnSide("me", id, links); !reflect.DeepEqual(got, map[string]bool{"father": true, "grand": true, "aunt": true}) {
			t.Fatal(got)
		}
	}
	for _, id := range []string{"child", "me", "sibling", "cousin"} {
		if len(OlderOnSide("me", id, links)) != 0 {
			t.Fatal(id)
		}
	}
}
