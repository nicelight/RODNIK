package access

import (
	"encoding/json"
	"net/http"
)

func (h site) ReadPalette(w http.ResponseWriter, r *http.Request) {
	if r.URL.RawQuery != "" || r.ContentLength != 0 {
		h.rejectPalette(w, r)
		return
	}
	value, err := h.service.readPalette(r.Context(), cookie(r, sessionCookie))
	writePalette(w, value, err)
}

func (h site) UpdatePalette(w http.ResponseWriter, r *http.Request, _ UpdatePaletteParams) {
	value := AccountPalettePalette(stringField(r, "palette"))
	if r.URL.RawQuery != "" || (value != Honey && value != Spring && value != Leaf) {
		h.rejectPalette(w, r)
		return
	}
	saved, err := h.service.updatePalette(r.Context(), cookie(r, sessionCookie), value)
	writePalette(w, saved, err)
}

func (h site) rejectPalette(w http.ResponseWriter, r *http.Request) {
	_, err := h.service.CurrentAccount(r.Context(), cookie(r, sessionCookie))
	if !fail(w, err) {
		w.WriteHeader(http.StatusBadRequest)
	}
}

func writePalette(w http.ResponseWriter, value string, err error) {
	if !fail(w, err) {
		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(AccountPalette{Palette: AccountPalettePalette(value)})
	}
}
