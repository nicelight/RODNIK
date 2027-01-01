package access

//go:generate go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.5.1 -generate types,std-http-server -include-tags access -package access -o access_http.gen.go ../rodnik.openapi.yaml

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
)

const (
	sessionCookie = "__Host-rodnik-session"
	deviceCookie  = "__Host-rodnik-device"
	attemptCookie = "__Host-rodnik-attempt"
)

type site struct{ service *Service }

func Register(mux *http.ServeMux, service *Service) {
	HandlerWithOptions(site{service}, StdHTTPServerOptions{
		BaseRouter: mux,
		ErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, _ error) {
			w.Header().Set("Cache-Control", "no-store")
			if step := invitationStep(r); step != "" {
				site{service}.writeInvitationFailure(w, r, step, ErrTreeAccess)
				return
			}
			if r.Method == "GET" {
				w.WriteHeader(400)
				return
			}
			w.WriteHeader(403)
		},
		Middlewares: []MiddlewareFunc{func(next http.Handler) http.Handler {
			return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.Header().Set("Cache-Control", "no-store")
				if (r.Method == "POST" || r.Method == "PATCH") && r.Header.Get("X-Rodnik") != "1" {
					if step := invitationStep(r); step != "" {
						site{service}.writeInvitationFailure(w, r, step, ErrTreeAccess)
						return
					}
					w.WriteHeader(403)
					return
				}
				if r.Header.Get("Authorization") != "" {
					if step := invitationStep(r); step != "" {
						site{service}.writeInvitationFailure(w, r, step, ErrSession)
						return
					}
					w.WriteHeader(401)
					return
				}
				next.ServeHTTP(w, r)
			})
		}},
	})
}

func cookie(r *http.Request, name string) string {
	c, err := r.Cookie(name)
	if err != nil {
		return ""
	}
	return c.Value
}

func setCookie(w http.ResponseWriter, name, value string, seconds int) {
	http.SetCookie(w, &http.Cookie{Name: name, Value: value, MaxAge: seconds, Secure: true, HttpOnly: true, SameSite: http.SameSiteLaxMode, Path: "/"})
}

func fail(w http.ResponseWriter, err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, denied) || errors.Is(err, sql.ErrNoRows) {
		w.WriteHeader(401)
	} else {
		w.WriteHeader(503)
	}
	return true
}

func (h site) BeginTelegram(w http.ResponseWriter, r *http.Request, _ BeginTelegramParams) {
	attempt, nonce, err := h.service.begin(r.Context(), cookie(r, attemptCookie))
	if h.loginFailure(w, r, err) {
		return
	}
	setCookie(w, attemptCookie, attempt, int(attemptTTL.Seconds()))
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]any{"nonce": nonce, "clientId": h.service.clientID})
}

func (h site) CancelTelegram(w http.ResponseWriter, r *http.Request, _ CancelTelegramParams) {
	if h.loginFailure(w, r, h.service.cancel(r.Context(), cookie(r, attemptCookie))) {
		return
	}
	setCookie(w, attemptCookie, "", -1)
	w.WriteHeader(204)
}

func stringField(r *http.Request, key string) string {
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if media != "application/json" {
		return ""
	}
	d := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 16384))
	open, _ := d.Token()
	name, _ := d.Token()
	var value string
	if open != json.Delim('{') || name != key || d.Decode(&value) != nil || len(value) > 8192 {
		return ""
	}
	closeToken, _ := d.Token()
	if closeToken != json.Delim('}') || d.Decode(new(any)) != io.EOF {
		return ""
	}
	return value
}

func (h site) ConfirmTelegram(w http.ResponseWriter, r *http.Request, _ ConfirmTelegramParams) {
	body := ConfirmTelegramJSONRequestBody{IdToken: stringField(r, "idToken")}
	if body.IdToken == "" {
		h.loginFailure(w, r, ErrInvitationInvalidRequest)
		return
	}
	result, err := h.service.confirm(r.Context(), cookie(r, attemptCookie), body.IdToken, cookie(r, deviceCookie))
	if !h.loginFailure(w, r, err) {
		writeSession(w, result)
	}
}

// Registration has two required fields. Reject additional and duplicate keys,
// malformed data and non-boolean age confirmations before using the attempt.
func registrationBody(r *http.Request) (RegisterTelegramJSONRequestBody, bool) {
	var body RegisterTelegramJSONRequestBody
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if media != "application/json" {
		return body, false
	}
	d := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 16384))
	open, err := d.Token()
	if err != nil || open != json.Delim('{') {
		return body, false
	}
	var nonceSeen, ageSeen bool
	for d.More() {
		key, err := d.Token()
		if err != nil {
			return body, false
		}
		switch key {
		case "nonce":
			if nonceSeen || d.Decode(&body.Nonce) != nil || len(body.Nonce) == 0 || len(body.Nonce) > 8192 {
				return body, false
			}
			nonceSeen = true
		case "ageConfirmed":
			var age *bool
			if ageSeen || d.Decode(&age) != nil || age == nil {
				return body, false
			}
			body.AgeConfirmed = *age
			ageSeen = true
		default:
			return body, false
		}
	}
	closeToken, err := d.Token()
	return body, nonceSeen && ageSeen && err == nil && closeToken == json.Delim('}') && d.Decode(new(any)) == io.EOF
}

func (h site) RegisterTelegram(w http.ResponseWriter, r *http.Request, _ RegisterTelegramParams) {
	body, valid := registrationBody(r)
	if !valid {
		h.loginFailure(w, r, ErrInvitationInvalidRequest)
		return
	}
	result, err := h.service.register(r.Context(), cookie(r, attemptCookie), body.Nonce, cookie(r, deviceCookie), body.AgeConfirmed)
	if !h.loginFailure(w, r, err) {
		writeSession(w, result)
	}
}

func writeSession(w http.ResponseWriter, result *session) {
	if result == nil {
		w.WriteHeader(202)
		return
	}
	setCookie(w, attemptCookie, "", -1)
	setCookie(w, sessionCookie, result.key, 92*86400)
	setCookie(w, deviceCookie, result.device, 365*86400)
	w.WriteHeader(204)
}

func (h site) ReadSession(w http.ResponseWriter, r *http.Request) {
	_, err := h.service.CurrentAccount(r.Context(), cookie(r, sessionCookie))
	if !fail(w, err) {
		w.WriteHeader(204)
	}
}

func (h site) EndSession(w http.ResponseWriter, r *http.Request, _ EndSessionParams) {
	if fail(w, h.service.logout(r.Context(), cookie(r, sessionCookie))) {
		return
	}
	setCookie(w, sessionCookie, "", -1)
	w.WriteHeader(204)
}
