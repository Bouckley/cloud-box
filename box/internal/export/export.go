// Package export copies the user's items onto an external drive plugged
// into the box (ADR 0013). The box holds only ciphertext, so that is what
// it writes: each blob byte for byte (verified like the backup copy), and
// each item's and collection's encrypted record. Only Cloud Box, with the
// owner's keys, can read it back.
package export

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"time"

	"github.com/Bouckley/cloud-box/box/internal/blobs"
	"github.com/Bouckley/cloud-box/box/internal/hal"
	"github.com/Bouckley/cloud-box/box/internal/library"
	"github.com/Bouckley/cloud-box/box/internal/store"
)

// Folder is the export's folder at the top of the external drive.
const Folder = "Cloud Box"

// MaxItems is the most items one Copy takes (the API's limit too).
const MaxItems = 1000

const readme = `This folder was written by Cloud Box.

Everything in it is encrypted: photos, videos and their details. It can
only be read with Cloud Box and your box password.

blobs/        the encrypted files
items/        one encrypted record per photo or file
collections/  the encrypted keys of your albums and folders
`

// Service copies items to the external drive.
type Service struct {
	db  *store.Store
	hal hal.HAL
	lib *library.Service
}

// New returns the export service.
func New(db *store.Store, h hal.HAL, lib *library.Service) *Service {
	return &Service{db: db, hal: h, lib: lib}
}

// Result counts one Copy's items.
type Result struct {
	Copied  int `json:"copied"`
	Skipped int `json:"skipped"`
}

// Drive is the external drive plugged in now, or hal.ErrDriveMissing.
func (s *Service) Drive(ctx context.Context) (hal.Drive, error) {
	return s.hal.Drive(ctx, hal.RoleExternal)
}

type blobRecord struct {
	Role   string `json:"role"`
	ID     string `json:"id"`
	Size   int64  `json:"size"`
	SHA256 string `json:"sha256"`
}

type itemRecord struct {
	V            int          `json:"v"`
	ID           string       `json:"id"`
	CollectionID string       `json:"collectionId"`
	DedupeHash   string       `json:"dedupeHash"`
	CreatedAt    time.Time    `json:"createdAt"`
	FileKeyEnc   []byte       `json:"fileKeyEnc"`
	MetadataEnc  []byte       `json:"metadataEnc"`
	Blobs        []blobRecord `json:"blobs"`
}

type collectionRecord struct {
	V        int     `json:"v"`
	ID       string  `json:"id"`
	Kind     string  `json:"kind"`
	ParentID *string `json:"parentId"`
	NameEnc  []byte  `json:"nameEnc"`
	KeyEnc   []byte  `json:"keyEnc"`
}

// Copy writes the user's items (not in Trash) to the external drive. An
// item that isn't the user's, is in Trash, or doesn't exist is skipped, as
// is one whose copy fails. Copying an item again rewrites the same files.
func (s *Service) Copy(ctx context.Context, userID string, itemIDs []string) (Result, error) {
	var res Result
	drive, err := s.Drive(ctx)
	if err != nil {
		return res, err
	}
	main, err := s.hal.Drive(ctx, hal.RoleMain)
	if err != nil {
		return res, err
	}
	root := filepath.Join(drive.Path, Folder)
	if err := os.MkdirAll(root, 0o700); err != nil {
		return res, err
	}
	if err := writeFile(root, "README.txt", []byte(readme)); err != nil {
		return res, err
	}
	cols, err := s.lib.Collections(ctx, userID)
	if err != nil {
		return res, err
	}
	byID := map[string]library.Collection{}
	for _, c := range cols {
		byID[c.ID] = c
	}
	for _, id := range itemIDs {
		if err := ctx.Err(); err != nil {
			return res, err
		}
		it, err := s.lib.GetItem(ctx, userID, id)
		if errors.Is(err, store.ErrNotFound) || (err == nil && it.TrashedAt != nil) {
			res.Skipped++
			continue
		}
		if err != nil {
			return res, err
		}
		if err := s.copyItem(ctx, main.Path, root, it, byID[it.CollectionID]); err != nil {
			res.Skipped++
			continue
		}
		res.Copied++
	}
	return res, nil
}

func (s *Service) copyItem(ctx context.Context, mainRoot, root string, it library.Item, col library.Collection) error {
	rec := itemRecord{V: 1, ID: it.ID, CollectionID: it.CollectionID, DedupeHash: it.DedupeHash,
		CreatedAt: it.CreatedAt, FileKeyEnc: it.FileKeyEnc, MetadataEnc: it.MetadataEnc}
	for _, b := range it.Blobs {
		var sum string
		err := s.db.DB().QueryRowContext(ctx, "SELECT sha256 FROM blobs WHERE id = ?", b.BlobID).Scan(&sum)
		if errors.Is(err, sql.ErrNoRows) {
			return store.ErrNotFound
		}
		if err != nil {
			return err
		}
		if err := blobs.CopyVerified(mainRoot, root, b.BlobID, sum); err != nil {
			return err
		}
		rec.Blobs = append(rec.Blobs, blobRecord{Role: b.Role, ID: b.BlobID, Size: b.Size, SHA256: sum})
	}
	if col.ID != "" {
		c, err := json.Marshal(collectionRecord{V: 1, ID: col.ID, Kind: col.Kind, ParentID: col.ParentID,
			NameEnc: col.NameEnc, KeyEnc: col.KeyEnc})
		if err != nil {
			return err
		}
		if err := writeFile(filepath.Join(root, "collections"), col.ID+".json", c); err != nil {
			return err
		}
	}
	// The item's record last: present means its blobs are all there.
	data, err := json.Marshal(rec)
	if err != nil {
		return err
	}
	return writeFile(filepath.Join(root, "items"), it.ID+".json", data)
}

// writeFile writes through a temporary file, fsynced, then renamed.
func writeFile(dir, name string, data []byte) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(dir, ".tmp-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name()) // no-op after the rename
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Sync(); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmp.Name(), filepath.Join(dir, name))
}
