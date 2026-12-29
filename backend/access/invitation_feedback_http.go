package access

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"unicode/utf8"
)

func invitationFeedbackBody(r *http.Request) (SubmitInvitationFeedbackJSONRequestBody, bool) {
	var body SubmitInvitationFeedbackJSONRequestBody
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if media != "application/json" {
		return body, false
	}
	raw, err := io.ReadAll(http.MaxBytesReader(nil, r.Body, 65536))
	if err != nil || !utf8.Valid(raw) {
		return body, false
	}
	d := json.NewDecoder(bytes.NewReader(raw))
	opening, err := d.Token()
	if err != nil || opening != json.Delim('{') {
		return body, false
	}
	fields := map[string]*string{"feedbackKey": &body.FeedbackKey, "phone": &body.Phone, "message": &body.Message}
	for d.More() {
		k, err := d.Token()
		if err != nil {
			return body, false
		}
		key, ok := k.(string)
		if !ok {
			return body, false
		}
		dest := fields[key]
		if dest == nil {
			return body, false
		}
		var value *string
		if d.Decode(&value) != nil || value == nil {
			return body, false
		}
		*dest = *value
		delete(fields, key)
	}
	end, err := d.Token()
	return body, err == nil && end == json.Delim('}') && len(fields) == 0 && d.Decode(new(any)) == io.EOF && validInvitationFeedback(body)
}
func (h site) SubmitInvitationFeedback(w http.ResponseWriter, r *http.Request, _ SubmitInvitationFeedbackParams) {
	body, ok := invitationFeedbackBody(r)
	if !ok {
		w.WriteHeader(400)
		return
	}
	err := h.service.submitInvitationFeedback(r.Context(), body)
	switch {
	case err == nil:
		w.WriteHeader(204)
	case errors.Is(err, feedbackInvalid):
		w.WriteHeader(400)
	case errors.Is(err, feedbackDenied):
		w.WriteHeader(403)
	case errors.Is(err, feedbackConflict):
		w.WriteHeader(409)
	default:
		w.WriteHeader(503)
	}
}
