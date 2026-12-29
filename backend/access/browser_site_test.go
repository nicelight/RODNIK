package access_test

import (
	"rodnik/access"
	"rodnik/tree"
	"testing"
)

// Wire the real tree routes to the same local login fixture.
func TestBrowserSite(t *testing.T) {
	access.RunBrowserSite(t, tree.Register)
}
