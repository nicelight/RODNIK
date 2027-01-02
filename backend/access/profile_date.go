package access

import (
	"bytes"
	"encoding/json"
	"errors"
	"time"
)

// DateFacts are computed from the published date. The original value remains
// unchanged; bounds are only used to answer the age question.
type DateFacts struct {
	Earliest time.Time
	Latest   time.Time
	Known    bool
}

func dateBounds(value string) (time.Time, time.Time, error) {
	var layout string
	switch len(value) {
	case 4:
		layout = "2006"
	case 7:
		layout = "2006-01"
	case 10:
		layout = "2006-01-02"
	default:
		return time.Time{}, time.Time{}, errors.New("invalid date")
	}
	start, err := time.Parse(layout, value)
	if err != nil || start.Year() < 1 || start.Format(layout) != value {
		return time.Time{}, time.Time{}, errors.New("invalid date")
	}
	end := start
	switch len(value) {
	case 4:
		end = start.AddDate(1, 0, -1)
	case 7:
		end = start.AddDate(0, 1, -1)
	}
	return start, end, nil
}

// parseProfileDate uses calendar bounds, never an invented birthday. An
// unbounded approximation has no proven age bounds.
func parseProfileDate(raw []byte) (DateFacts, error) {
	if len(raw) == 0 || bytes.Equal(raw, []byte("null")) {
		return DateFacts{}, nil
	}
	var d struct {
		Precision string  `json:"precision"`
		Value     string  `json:"value"`
		End       *string `json:"end"`
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&d); err != nil {
		return DateFacts{}, err
	}
	lo, hi, err := dateBounds(d.Value)
	if err != nil {
		return DateFacts{}, err
	}
	invalid := errors.New("invalid date precision")
	if d.Precision != "range" && d.End != nil {
		return DateFacts{}, invalid
	}
	switch d.Precision {
	case "day":
		if len(d.Value) != 10 {
			return DateFacts{}, invalid
		}
	case "month":
		if len(d.Value) != 7 {
			return DateFacts{}, invalid
		}
	case "year":
		if len(d.Value) != 4 {
			return DateFacts{}, invalid
		}
	case "approximateYear":
		if len(d.Value) != 4 {
			return DateFacts{}, invalid
		}
		return DateFacts{}, nil
	case "range":
		if d.End == nil {
			return DateFacts{}, invalid
		}
		endStart, end, err := dateBounds(*d.End)
		if err != nil || endStart.Before(lo) || end.Before(hi) {
			return DateFacts{}, invalid
		}
		hi = end
	default:
		return DateFacts{}, invalid
	}
	return DateFacts{Earliest: lo, Latest: hi, Known: true}, nil
}

func knownChild(raw []byte, now time.Time) (bool, error) {
	date, err := parseProfileDate(raw)
	if err != nil {
		return false, err
	}
	// On the earliest possible 14th birthday the whole range no longer
	// establishes a known child; the rest of the access rules still apply.
	return date.Known && now.Before(date.Earliest.AddDate(14, 0, 0)), nil
}

// ValidateProfileDate checks the same published date representation used by
// the permission operations; callers never need a second calendar calculator.
func (s *Service) ValidateProfileDate(raw []byte) error { _, err := parseProfileDate(raw); return err }

// ValidateProfilePeriod shares the calendar bounds of the published date type.
// Reject only an impossible ordering; unknown or approximate endpoints remain valid.
func (s *Service) ValidateProfilePeriod(start, end []byte) error {
	lo, err := parseProfileDate(start)
	if err != nil {
		return err
	}
	hi, err := parseProfileDate(end)
	if err != nil {
		return err
	}
	if lo.Known && hi.Known && lo.Earliest.After(hi.Latest) {
		return errors.New("invalid period")
	}
	return nil
}
