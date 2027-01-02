package access

import (
	"testing"
	"time"
)

func TestInvitationAcceptanceAge(t *testing.T) {
	now := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	for _, tc := range []struct {
		raw   string
		minor bool
	}{
		{`null`, false}, {`{"precision":"day","value":"2013-07-01"}`, true}, {`{"precision":"day","value":"2013-01-01"}`, false},
		{`{"precision":"month","value":"2014-01"}`, true}, {`{"precision":"month","value":"2013-01"}`, false}, {`{"precision":"year","value":"2014"}`, true},
		{`{"precision":"range","value":"2012","end":"2014"}`, false}, {`{"precision":"range","value":"2014","end":"2015"}`, true}, {`{"precision":"approximateYear","value":"2014"}`, false},
	} {
		t.Run(tc.raw, func(t *testing.T) {
			got, err := knownChild([]byte(tc.raw), now)
			if err != nil || got != tc.minor {
				t.Fatalf("minor=%v err=%v want %v", got, err, tc.minor)
			}
		})
	}
	for _, bad := range []string{`{"precision":"day","value":"2013-02-29"}`, `{"precision":"year","value":"2013-01"}`, `{"precision":"range","value":"2015","end":"2014"}`, `{"precision":"day","value":"2015-01-01","x":1}`, `{"precision":"range","value":"2014"}`} {
		if _, err := parseProfileDate([]byte(bad)); err == nil {
			t.Errorf("accepted %s", bad)
		}
	}
	birth := []byte(`{"precision":"day","value":"2013-01-01"}`)
	if got, err := knownChild(birth, now.Add(-time.Second)); err != nil || !got {
		t.Fatal("under 14 not blocked", got, err)
	}
}
