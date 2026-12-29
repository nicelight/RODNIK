package access

import (
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"net/url"
)

func (h site) SignInAdmin(w http.ResponseWriter, r *http.Request, _ SignInAdminParams) {
	login, password, ok := readCredentials(w, r)
	if !ok {
		return
	}
	result, err := h.service.signInAdmin(r.Context(), login, password)
	if !fail(w, err) {
		writeSession(w, result)
	}
}

func (h site) ReadAdminSession(w http.ResponseWriter, r *http.Request) {
	err := h.service.requireAdmin(r.Context(), cookie(r, sessionCookie), h.service.now())
	if err == notAdmin {
		w.WriteHeader(403)
		return
	}
	if !fail(w, err) {
		w.WriteHeader(204)
	}
}

func (h site) ReadAccountCounts(w http.ResponseWriter, r *http.Request) {
	counts, err := h.service.accountCounts(r.Context(), cookie(r, sessionCookie))
	if err == notAdmin {
		w.WriteHeader(403)
		return
	}
	if !fail(w, err) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(AccountCounts(counts))
	}
}

func (h site) ListAccounts(w http.ResponseWriter, r *http.Request, params ListAccountsParams) {
	query, err := url.ParseQuery(r.URL.RawQuery)
	if err != nil || len(query["group"]) != 1 || len(query["page"]) > 1 ||
		(query.Has("page") && query.Get("page") == "") ||
		(params.Group != Online && params.Group != Registered) {
		w.WriteHeader(400)
		return
	}
	page := int64(1)
	if params.Page != nil {
		page = *params.Page
	}
	if page < 1 {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.listAccounts(r.Context(), cookie(r, sessionCookie), params.Group == Online, page)
	if err == notAdmin {
		w.WriteHeader(403)
		return
	}
	if !fail(w, err) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(result)
	}
}

func readCredentials(w http.ResponseWriter, r *http.Request) (string, string, bool) {
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	var body Credentials
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384))
	decoder.DisallowUnknownFields()
	if media != "application/json" || decoder.Decode(&body) != nil || decoder.Decode(new(any)) != io.EOF || body.Login == "" || body.Password == "" {
		w.WriteHeader(400)
		return "", "", false
	}
	return body.Login, body.Password, true
}
