package api

import (
	"net/http"

	"github.com/Bouckley/cloud-box/box/internal/auth"
	"github.com/Bouckley/cloud-box/box/internal/export"
)

// getExternalDrive answers the drive plugged in to copy onto (ADR 0013).
func (h *handlers) getExternalDrive(w http.ResponseWriter, r *http.Request, _ auth.Session) {
	d, err := h.d.Export.Drive(r.Context())
	if err != nil {
		h.serviceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"model": d.Model, "sizeBytes": d.SizeBytes, "freeBytes": d.FreeBytes,
	})
}

// copyToExternalDrive copies the caller's items onto it, still encrypted.
func (h *handlers) copyToExternalDrive(w http.ResponseWriter, r *http.Request, sess auth.Session) {
	var req struct {
		ItemIDs []string `json:"itemIds"`
	}
	if !readJSON(w, r, &req) {
		return
	}
	if len(req.ItemIDs) == 0 || len(req.ItemIDs) > export.MaxItems {
		badRequest(w, "send between 1 and 1000 itemIds")
		return
	}
	for _, id := range req.ItemIDs {
		if !validID(id) {
			badRequest(w, "each itemId must be 32 lowercase hex characters")
			return
		}
	}
	res, err := h.d.Export.Copy(r.Context(), sess.UserID, req.ItemIDs)
	if err != nil {
		h.serviceError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}
