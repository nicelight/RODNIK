package access

import (
	"context"
	"net/http"
)

func (s *Service) recordHeartbeat(ctx context.Context, key string) error {
	count, err := New(s.db).UpdateLastHeartbeat(ctx, UpdateLastHeartbeatParams{
		SessionHash: digest(key), NowAt: s.now(),
	})
	if err == nil && count == 0 {
		return denied
	}
	return err
}

func (h site) RecordHeartbeat(w http.ResponseWriter, r *http.Request, _ RecordHeartbeatParams) {
	if !fail(w, h.service.recordHeartbeat(r.Context(), cookie(r, sessionCookie))) {
		w.WriteHeader(http.StatusNoContent)
	}
}
