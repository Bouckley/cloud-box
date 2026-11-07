package api

import (
	"net/http"
	"os"
	"path/filepath"
	"testing"
)

func TestExternalDriveAPI(t *testing.T) {
	e := newEnv(t)
	o := e.setUpOwner()
	album := e.createCollection(o.token, newCollectionBody("album", nil))
	it := e.createItem(o.token, newItemBody(album.ID, map[string]string{"original": e.uploadBlob(o.token, randBytes(40))}))
	copyBody := map[string]any{"itemIds": []string{it.ID}}

	// None plugged in.
	assertCode(t, e.call(http.MethodGet, "/v1/drives/external", o.plain, nil), http.StatusNotFound, "drive_missing")
	assertCode(t, e.call(http.MethodPost, "/v1/drives/external/copy", o.token, copyBody), http.StatusNotFound, "drive_missing")

	e.sim.SetExternalPresent(true)
	rec := e.call(http.MethodGet, "/v1/drives/external", o.plain, nil)
	var d struct {
		Model                string
		SizeBytes, FreeBytes uint64
	}
	decodeInto(t, rec, &d)
	if rec.Code != http.StatusOK || d.Model == "" || d.SizeBytes == 0 {
		t.Fatalf("drive = %d %s", rec.Code, rec.Body)
	}

	// Copying writes to the drive: owner only.
	assertCode(t, e.call(http.MethodPost, "/v1/drives/external/copy", o.plain, copyBody), http.StatusForbidden, "owner_required")
	rec = e.call(http.MethodPost, "/v1/drives/external/copy", o.token,
		map[string]any{"itemIds": []string{it.ID, newID()}})
	var res struct{ Copied, Skipped int }
	decodeInto(t, rec, &res)
	if rec.Code != http.StatusOK || res.Copied != 1 || res.Skipped != 1 {
		t.Fatalf("copy = %d %s", rec.Code, rec.Body)
	}
	if _, err := os.Stat(filepath.Join(e.dir, "sim-external", "Cloud Box", "items", it.ID+".json")); err != nil {
		t.Errorf("item record: %v", err)
	}

	// The request is checked like any other.
	for _, bad := range []any{
		map[string]any{"itemIds": []string{}},
		map[string]any{"itemIds": []string{"not-an-id"}},
		map[string]any{"itemIds": make([]string, 1001)},
		map[string]any{"ids": []string{it.ID}},
	} {
		if rec := e.call(http.MethodPost, "/v1/drives/external/copy", o.token, bad); rec.Code != http.StatusBadRequest {
			t.Errorf("copy %v = %d, want 400", bad, rec.Code)
		}
	}
}
