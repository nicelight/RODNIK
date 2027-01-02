package tree

import "net/http"

func (h site) StartPortraitUpload(w http.ResponseWriter, r *http.Request, cardID string, _ StartPortraitUploadParams) {
	if !photoMutation(w, r) {
		return
	}
	var in ProfilePhotoStart
	var revision int32
	if !readFields(w, r, true, map[string]any{"treeId": &in.TreeID, "viewerPersonId": &in.ViewerID, "uploadId": &in.UploadID, "size": &in.Size, "sha256": &in.SHA256, "contentType": &in.ContentType, "revision": &revision}) {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	result, err := h.photos.StartPortrait(r.Context(), session(r), cardID, in, revision)
	photoReply(w, result, err)
}
func (h site) ConfirmPortraitUpload(w http.ResponseWriter, r *http.Request, cardID, uploadID string, _ ConfirmPortraitUploadParams) {
	if !photoMutation(w, r) {
		return
	}
	var scope ProfilePhotoScope
	if !readFields(w, r, true, map[string]any{"treeId": &scope.TreeID, "viewerPersonId": &scope.ViewerID}) {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	result, err := h.photos.ConfirmPortrait(r.Context(), session(r), cardID, uploadID, scope)
	photoReply(w, result, err)
}
func (h site) ClearPortrait(w http.ResponseWriter, r *http.Request, cardID string, _ ClearPortraitParams) {
	if !photoMutation(w, r) {
		return
	}
	var scope ProfilePhotoScope
	var revision int32
	if !readFields(w, r, true, map[string]any{"treeId": &scope.TreeID, "viewerPersonId": &scope.ViewerID, "revision": &revision}) || revision < 1 {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	card, err := h.photos.ClearPortrait(r.Context(), session(r), cardID, scope, revision)
	photoReply(w, map[string]FamilyCard{"card": card}, err)
}
func (h site) ReadPortrait(w http.ResponseWriter, r *http.Request, cardID string, _ ReadPortraitParams) {
	scope, ok := photoScope(r)
	if !ok {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	card, err := h.photos.ReadPortrait(r.Context(), session(r), cardID, scope)
	photoReply(w, struct {
		Revision int32         `json:"revision"`
		Portrait *CardPortrait `json:"portrait,omitempty"`
	}{card.Revision, card.Portrait}, err)
}
func (h site) ReadPortraitOriginal(w http.ResponseWriter, r *http.Request, cardID string, _ ReadPortraitOriginalParams) {
	scope, ok := photoScope(r)
	if !ok {
		photoReply(w, nil, errPhotoInvalid)
		return
	}
	link, err := h.photos.OriginalPortrait(r.Context(), session(r), cardID, scope)
	photoReply(w, map[string]string{"url": link}, err)
}
