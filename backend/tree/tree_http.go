package tree

//go:generate go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.5.1 -config openapi-codegen.yaml ../rodnik.openapi.yaml

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"

	"rodnik/access"
)

type site struct {
	service Service
	photos  *ProfilePhotos
}

func Register(mux *http.ServeMux, db *sql.DB, accounts *access.Service) {
	RegisterWithThumbnailSigner(mux, db, accounts, nil)
}

func RegisterWithThumbnailSigner(mux *http.ServeMux, db *sql.DB, accounts *access.Service, signer ThumbnailSigner) {
	registerTree(mux, db, accounts, signer, nil)
}

func RegisterWithProfilePhotos(mux *http.ServeMux, db *sql.DB, accounts *access.Service, storage ProfilePhotoStorage) *ProfilePhotos {
	return registerTree(mux, db, accounts, storage, storage)
}

func registerTree(mux *http.ServeMux, db *sql.DB, accounts *access.Service, signer ThumbnailSigner, storage ProfilePhotoStorage) *ProfilePhotos {
	photos := NewProfilePhotos(db, accounts, storage)
	handler := site{service: Service{db: db, access: accounts, thumbnailSigner: signer}, photos: photos}
	HandlerWithOptions(handler, StdHTTPServerOptions{
		BaseRouter: mux,
		ErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, _ error) {
			if step := treeInvitationStep(r); step != "" {
				handler.writeInvitationFailure(w, r, step, access.ErrTreeAccess)
				return
			}
			if r.Method == http.MethodPost || r.Method == http.MethodPatch {
				w.WriteHeader(403)
			} else {
				w.WriteHeader(400)
			}
		},
	})
	return photos
}

func session(r *http.Request) string {
	cookies := r.CookiesNamed("__Host-rodnik-session")
	if len(cookies) != 1 || r.Header.Get("Authorization") != "" {
		return ""
	}
	return cookies[0].Value
}

func reply(w http.ResponseWriter, result any, err error) {
	w.Header().Set("Cache-Control", "no-store")
	switch {
	case errors.Is(err, invalidName), errors.Is(err, invalidLink):
		w.WriteHeader(400)
	case errors.Is(err, access.ErrSession):
		w.WriteHeader(401)
	case errors.Is(err, access.ErrAlreadyMember):
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(409)
		json.NewEncoder(w).Encode(map[string]string{"code": "already_member"})
	case errors.Is(err, additionalParentLimit):
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(409)
		json.NewEncoder(w).Encode(map[string]string{"code": "additional_parent_limit"})
	case errors.Is(err, linkFactsConflict):
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(409)
		json.NewEncoder(w).Encode(map[string]string{"code": "link_facts_conflict"})
	case errors.Is(err, revisionConflict):
		w.WriteHeader(409)
	case errors.Is(err, access.ErrApprovalRequired):
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(403)
		json.NewEncoder(w).Encode(map[string]string{"code": "approval_required"})
	case errors.Is(err, access.ErrTreeAccess):
		w.WriteHeader(403)
	case err != nil:
		w.WriteHeader(503)
	default:
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(result)
	}
}

func (h site) ReadTree(w http.ResponseWriter, r *http.Request, p ReadTreeParams) {
	var id string
	if p.TreeId != nil {
		id = *p.TreeId
		if id == "" || len(r.URL.Query()["treeId"]) != 1 {
			w.WriteHeader(400)
			return
		}
	}
	family, err := h.service.Read(r.Context(), session(r), id)
	reply(w, map[string]*FamilyTree{"tree": family}, err)
}

func (h site) StartTree(w http.ResponseWriter, r *http.Request, p StartTreeParams) {
	if p.XRodnik != "1" {
		w.WriteHeader(403)
		return
	}
	var body StartTreeJSONRequestBody
	if !readFields(w, r, true, map[string]any{"name": &body.Name}) {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.Start(r.Context(), session(r), body.Name)
	reply(w, result, err)
}

func (h site) AddParent(w http.ResponseWriter, r *http.Request, p AddParentParams) {
	if p.XRodnik != "1" {
		w.WriteHeader(403)
		return
	}
	var body AddParentJSONRequestBody
	if !readFields(w, r, true, map[string]any{"name": &body.Name, "childId": &body.ChildId}) || body.ChildId == "" {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.AddParent(r.Context(), session(r), body.ChildId, body.Name)
	reply(w, result, err)
}

func (h site) AddRelative(w http.ResponseWriter, r *http.Request, p AddRelativeParams) {
	if p.XRodnik != "1" {
		w.WriteHeader(403)
		return
	}
	var body AddRelativeJSONRequestBody
	if !readFields(w, r, false, map[string]any{"treeId": &body.TreeId, "name": &body.Name, "variants": &body.Variants, "childId": &body.ChildId, "parentId": &body.ParentId, "certainty": &body.Certainty, "role": &body.Role, "gender": &body.Gender}) {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.AddRelative(r.Context(), session(r), body)
	reply(w, result, err)
}

// Only exact property names, at most once, in any order.
func readFields(w http.ResponseWriter, r *http.Request, required bool, fields map[string]any) bool {
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 131072))
	open, _ := d.Token()
	if media != "application/json" || open != json.Delim('{') {
		return false
	}
	for d.More() {
		token, _ := d.Token()
		field, _ := token.(string)
		dest := fields[field]
		var raw json.RawMessage
		_, nullableField := dest.(interface{ IsSpecified() bool })
		if dest == nil || d.Decode(&raw) != nil || (string(raw) == "null" && !nullableField) || json.Unmarshal(raw, dest) != nil {
			return false
		}
		if isEntrySection(field) && !validEntryOperationsJSON(raw) {
			return false
		}
		if field == "birthDate" || field == "deathDate" {
			decoder := json.NewDecoder(bytes.NewReader(raw))
			decoder.DisallowUnknownFields()
			if err := decoder.Decode(new(*ProfileDate)); err != nil {
				return false
			}
		}
		delete(fields, field)
	}
	end, _ := d.Token()
	return (!required || len(fields) == 0) && end == json.Delim('}') && d.Decode(new(any)) == io.EOF
}

func (h site) ReadPersonProfile(w http.ResponseWriter, r *http.Request, id string, p ReadPersonProfileParams) {
	query := r.URL.Query()
	if len(query["treeId"]) != 1 || len(query["viewerPersonId"]) != 1 || !validName(p.TreeId) || !validName(p.ViewerPersonId) {
		reply(w, nil, invalidName)
		return
	}
	profile, err := h.service.ReadPersonProfile(r.Context(), session(r), p.TreeId, p.ViewerPersonId, id)
	reply(w, profile, err)
}

func (h site) UpdatePersonName(w http.ResponseWriter, r *http.Request, id string, p UpdatePersonNameParams) {
	if p.XRodnik != "1" {
		w.WriteHeader(403)
		return
	}
	var body UpdatePersonNameJSONRequestBody
	if !readFields(w, r, false, map[string]any{"revision": &body.Revision, "name": &body.Name, "variants": &body.Variants, "treeId": &body.TreeId, "viewerPersonId": &body.ViewerPersonId, "biography": &body.Biography, "birthDate": &body.BirthDate, "birthPlace": &body.BirthPlace, "deathDate": &body.DeathDate, "deathPlace": &body.DeathPlace, "firstName": &body.FirstName, "gender": &body.Gender, "lastName": &body.LastName, "maidenName": &body.MaidenName, "middleName": &body.MiddleName, "nickname": &body.Nickname, "education": &body.Education, "work": &body.Work, "residence": &body.Residence, "interests": &body.Interests, "socialLinks": &body.SocialLinks}) {
		w.WriteHeader(400)
		return
	}
	profile, err := h.service.UpdatePersonName(r.Context(), session(r), id, body)
	if body.TreeId == nil && body.ViewerPersonId == nil {
		reply(w, map[string]int32{"revision": profile.Card.Revision}, err)
		return
	}
	reply(w, map[string]any{"revision": profile.Card.Revision, "card": profile.Card, "profile": profile}, err)
}

func (h site) FindRelative(w http.ResponseWriter, r *http.Request, p FindRelativeParams) {
	query := r.URL.Query()
	if len(query["treeId"]) != 1 || len(query["name"]) != 1 {
		w.WriteHeader(400)
		return
	}
	cards, err := h.service.FindRelative(r.Context(), session(r), p.TreeId, p.Name)
	reply(w, cards, err)
}

func (h site) ReadRelatives(w http.ResponseWriter, r *http.Request, p ReadRelativesParams) {
	query := r.URL.Query()
	if len(query["treeId"]) != 1 || len(query["personId"]) != 1 {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.ReadRelatives(r.Context(), session(r), p.TreeId, p.PersonId)
	reply(w, result, err)
}

func (h site) ReadKinshipPath(w http.ResponseWriter, r *http.Request, p ReadKinshipPathParams) {
	query := r.URL.Query()
	if len(query["treeId"]) != 1 || len(query["firstId"]) != 1 || len(query["secondId"]) != 1 {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.ReadKinshipPath(r.Context(), session(r), p.TreeId, p.FirstId, p.SecondId)
	reply(w, result, err)
}

func (h site) CreateMarriage(w http.ResponseWriter, r *http.Request, p CreateMarriageParams) {
	if p.XRodnik != "1" {
		w.WriteHeader(403)
		return
	}
	var body CreateMarriageJSONRequestBody
	if !readFields(w, r, true, map[string]any{"treeId": &body.TreeId, "firstId": &body.FirstId, "secondId": &body.SecondId}) {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.CreateMarriage(r.Context(), session(r), body)
	reply(w, result, err)
}

func (h site) DivorceMarriage(w http.ResponseWriter, r *http.Request, id string, p DivorceMarriageParams) {
	if p.XRodnik != "1" {
		w.WriteHeader(403)
		return
	}
	var body DivorceMarriageJSONRequestBody
	if !readFields(w, r, true, map[string]any{"treeId": &body.TreeId, "active": &body.Active}) {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.DivorceMarriage(r.Context(), session(r), id, body)
	reply(w, result, err)
}

func (h site) LinkRelatives(w http.ResponseWriter, r *http.Request, p LinkRelativesParams) {
	if p.XRodnik != "1" {
		w.WriteHeader(403)
		return
	}
	var body LinkRelativesJSONRequestBody
	if !readFields(w, r, false, map[string]any{"treeId": &body.TreeId, "parentId": &body.ParentId, "childId": &body.ChildId, "certainty": &body.Certainty, "role": &body.Role}) {
		w.WriteHeader(400)
		return
	}
	result, err := h.service.LinkRelatives(r.Context(), session(r), body)
	reply(w, result, err)
}

func (h site) CreateInvitation(w http.ResponseWriter, r *http.Request, p CreateInvitationParams) {
	w.Header().Set("Cache-Control", "no-store")
	if p.XRodnik != "1" {
		h.writeInvitationFailure(w, r, "issue", access.ErrTreeAccess)
		return
	}
	var body CreateInvitationJSONRequestBody
	if !readFields(w, r, true, map[string]any{"treeId": &body.TreeId, "cardId": &body.CardId}) {
		h.writeInvitationFailure(w, r, "issue", access.ErrInvitationInvalidRequest)
		return
	}
	result, err := h.service.CreateInvitation(r.Context(), session(r), body)
	if err != nil {
		h.writeInvitationFailure(w, r, "issue", err)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(201)
	json.NewEncoder(w).Encode(result)
}

func (h site) PreviewInvitation(w http.ResponseWriter, r *http.Request, p PreviewInvitationParams) {
	w.Header().Set("Cache-Control", "no-store")
	if p.XRodnik != "1" {
		h.writeInvitationFailure(w, r, "preview", access.ErrTreeAccess)
		return
	}
	var body PreviewInvitationJSONRequestBody
	if !readFields(w, r, true, map[string]any{"token": &body.Token}) {
		h.writeInvitationFailure(w, r, "preview", access.ErrInvitationInvalidRequest)
		return
	}
	result, err := h.service.PreviewInvitation(r.Context(), session(r), body)
	if err != nil {
		h.writeInvitationFailure(w, r, "preview", err)
		return
	}
	reply(w, result, nil)
}

func (h site) AcceptInvitation(w http.ResponseWriter, r *http.Request, p AcceptInvitationParams) {
	w.Header().Set("Cache-Control", "no-store")
	if p.XRodnik != "1" {
		h.writeInvitationFailure(w, r, "accept", access.ErrTreeAccess)
		return
	}
	var body AcceptInvitationJSONRequestBody
	if !readFields(w, r, true, map[string]any{"token": &body.Token}) {
		h.writeInvitationFailure(w, r, "accept", access.ErrInvitationInvalidRequest)
		return
	}
	result, err := h.service.AcceptInvitation(r.Context(), session(r), body)
	if err != nil {
		h.writeInvitationFailure(w, r, "accept", err)
		return
	}
	reply(w, result, nil)
}

func treeInvitationStep(r *http.Request) string {
	if r.Method != "POST" {
		return ""
	}
	switch r.URL.Path {
	case "/api/tree/invitations":
		return "issue"
	case "/api/tree/invitations/preview":
		return "preview"
	case "/api/tree/invitations/accept":
		return "accept"
	}
	return ""
}
func (h site) writeInvitationFailure(w http.ResponseWriter, r *http.Request, step string, err error) {
	if errors.Is(err, invalidName) || errors.Is(err, invalidLink) {
		err = access.ErrInvitationInvalidRequest
	}
	status := access.InvitationErrorStatus(err)
	key, saveErr := h.service.access.RecordInvitationFailure(r.Context(), session(r), step, err)
	if saveErr != nil {
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(503)
		return
	}
	body := map[string]string{}
	if key != "" {
		body["feedbackKey"] = key
	}
	if errors.Is(err, access.ErrAlreadyMember) {
		body["code"] = "already_member"
	}
	w.Header().Set("Cache-Control", "no-store")
	if len(body) > 0 {
		w.Header().Set("Content-Type", "application/json")
	}
	w.WriteHeader(status)
	if len(body) > 0 {
		json.NewEncoder(w).Encode(body)
	}
}
