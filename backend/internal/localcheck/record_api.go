package localcheck

import (
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
	"unicode/utf8"
)

//go:generate go run github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen@v2.5.1 -generate types,std-http-server -include-tags localcheck -package localcheck -o record_http.gen.go ../../rodnik.openapi.yaml
//go:generate sqlc generate -f ../../sqlc.yaml

type records struct{ queries *Queries }

func Register(mux *http.ServeMux, db *sql.DB) {
	HandlerWithOptions(records{New(db)}, StdHTTPServerOptions{
		BaseRouter: mux,
		ErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			if _, ok := err.(*RequiredHeaderError); ok {
				w.WriteHeader(http.StatusForbidden)
				return
			}
			w.WriteHeader(http.StatusBadRequest)
		},
	})
}

func (s records) CreateRecord(w http.ResponseWriter, r *http.Request, params CreateRecordParams) {
	if params.XRodnik != "1" {
		w.WriteHeader(http.StatusForbidden)
		return
	}
	// Struct decoding folds case, but OpenAPI requires the exact key "value".
	media, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
	raw, err := io.ReadAll(r.Body)
	var fields map[string]string
	if media != "application/json" || err != nil || !utf8.Valid(raw) || json.Unmarshal(raw, &fields) != nil || len(fields) != 1 {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	body := CreateRecordJSONRequestBody{Value: fields["value"]}
	if body.Value == "" || strings.ContainsRune(body.Value, 0) {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	row, err := s.queries.InsertRecord(r.Context(), body.Value)
	writeRecord(w, http.StatusCreated, row, err)
}

func (s records) ReadRecord(w http.ResponseWriter, r *http.Request, id string) {
	row, err := s.queries.FindRecord(r.Context(), id)
	writeRecord(w, http.StatusOK, row, err)
}

func writeRecord(w http.ResponseWriter, status int, row ProbeRecord, err error) {
	if errors.Is(err, sql.ErrNoRows) {
		w.WriteHeader(http.StatusNotFound)
		return
	}
	if err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(TestRecord{Id: row.ID, Value: row.Value})
}
