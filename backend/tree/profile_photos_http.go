package tree

import (
	"encoding/json"
	"errors"
	"net/http"
)

// Profile routes intentionally share the existing site session and strict JSON
// decoder. They are not available through Mini App bearer authentication.
func photoReply(w http.ResponseWriter, result any, err error) {
	w.Header().Set("Cache-Control", "no-store")
	switch {
	case errors.Is(err, errPhotoInvalid):
		photoError(w, 400, "photo_invalid")
	case errors.Is(err, errPhotoPending):
		photoError(w, 409, "photo_pending")
	case errors.Is(err, errPhotoConflict):
		photoError(w, 409, "photo_conflict")
	default:
		reply(w, result, err)
	}
}
func photoError(w http.ResponseWriter, status int, code string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{"code": code})
}
func photoScope(r *http.Request) (ProfilePhotoScope, bool) {
	q := r.URL.Query()
	scope := ProfilePhotoScope{TreeID: q.Get("treeId"), ViewerID: q.Get("viewerPersonId")}
	return scope, len(q["treeId"]) == 1 && len(q["viewerPersonId"]) == 1 && scope.TreeID != "" && scope.ViewerID != ""
}
func photoMutation(w http.ResponseWriter, r *http.Request) bool {
	w.Header().Set("Cache-Control", "no-store")
	if r.Header.Get("X-Rodnik") != "1" {
		w.WriteHeader(403)
		return false
	}
	return true
}
func (h site) ListPrivatePhotos(w http.ResponseWriter, r *http.Request, cardID string, _ ListPrivatePhotosParams) {
	scope, ok := photoScope(r)
	if !ok {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	photos, err := h.photos.List(r.Context(), session(r), cardID, scope)
	photoReply(w, map[string][]PrivatePhoto{"photos": photos}, err)
}
func (h site) StartPrivatePhotoUpload(w http.ResponseWriter, r *http.Request, cardID string, _ StartPrivatePhotoUploadParams) {
	if !photoMutation(w, r) {
		return
	}
	var in ProfilePhotoStart
	if !readFields(w, r, true, map[string]any{"treeId": &in.TreeID, "viewerPersonId": &in.ViewerID, "uploadId": &in.UploadID, "size": &in.Size, "sha256": &in.SHA256, "contentType": &in.ContentType}) {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	result, err := h.photos.Start(r.Context(), session(r), cardID, in)
	photoReply(w, result, err)
}
func (h site) ConfirmPrivatePhotoUpload(w http.ResponseWriter, r *http.Request, cardID, uploadID string, _ ConfirmPrivatePhotoUploadParams) {
	if !photoMutation(w, r) {
		return
	}
	var scope ProfilePhotoScope
	if !readFields(w, r, true, map[string]any{"treeId": &scope.TreeID, "viewerPersonId": &scope.ViewerID}) {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	id, err := h.photos.Confirm(r.Context(), session(r), cardID, uploadID, scope)
	photoReply(w, map[string]string{"materialId": id}, err)
}
func (h site) ReadPrivatePhotoOriginal(w http.ResponseWriter, r *http.Request, cardID, materialID string, _ ReadPrivatePhotoOriginalParams) {
	scope, ok := photoScope(r)
	if !ok {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	link, err := h.photos.Original(r.Context(), session(r), cardID, materialID, scope)
	if err != nil {
		photoReply(w, nil, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]string{"url": link})
}
