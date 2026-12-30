package access

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

func knownInvitationReason(reason string) bool {
	switch reason {
	case "invalid_request", "no_session", "forbidden", "unknown_token", "wrong_purpose", "revoked", "used", "occupied", "already_member", "age_restricted", "technical", "client_network", "cancelled", "closed":
		return true
	}
	return false
}

func invitationIssueFilters(raw string) (SelectInvitationIssuePageParams, int64, bool) {
	var filters SelectInvitationIssuePageParams
	page := int64(1)
	query, err := url.ParseQuery(raw)
	if err != nil {
		return filters, 0, false
	}
	for name, values := range query {
		if len(values) != 1 || values[0] == "" {
			return filters, 0, false
		}
		value := values[0]
		switch name {
		case "accountId", "page":
			id, e := strconv.ParseInt(value, 10, 64)
			if e != nil || id <= 0 || strconv.FormatInt(id, 10) != value {
				return filters, 0, false
			}
			if name == "page" {
				page = id
			} else {
				filters.AccountID = sql.NullInt64{Int64: id, Valid: true}
			}
		case "reason":
			if !knownInvitationReason(value) {
				return filters, 0, false
			}
			filters.Reason = sql.NullString{String: value, Valid: true}
		case "from", "to":
			at, e := time.Parse(time.RFC3339Nano, value)
			if e != nil {
				return filters, 0, false
			}
			v := sql.NullTime{Time: at.UTC(), Valid: true}
			if name == "from" {
				filters.FromTime = v
			} else {
				filters.ToTime = v
			}
		default:
			return filters, 0, false
		}
	}
	if filters.FromTime.Valid && filters.ToTime.Valid && filters.FromTime.Time.After(filters.ToTime.Time) {
		return filters, 0, false
	}
	return filters, page, true
}

func (h site) ListInvitationIssues(w http.ResponseWriter, r *http.Request, _ ListInvitationIssuesParams) {
	filters, page, ok := invitationIssueFilters(r.URL.RawQuery)
	if !ok {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.listInvitationIssues(r.Context(), cookie(r, sessionCookie), filters, page)
	if err == notAdmin {
		w.WriteHeader(403)
		return
	}
	if !fail(w, err) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(result)
	}
}
