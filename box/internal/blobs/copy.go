package blobs

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"os"
	"path/filepath"
)

// ErrCopyBad means a copy did not match the blob's recorded SHA-256.
var ErrCopyBad = errors.New("copy does not match")

// CopyVerified copies one blob from mainRoot to the same place under
// destRoot (the backup drive, or an export on an external drive): into
// <destRoot>/tmp while hashing, fsynced, renamed into place and read back
// from the drive. On any mismatch the copy is removed (ErrCopyBad).
func CopyVerified(mainRoot, destRoot, blobID, sha256Hex string) error {
	src, err := os.Open(BlobPath(mainRoot, blobID))
	if err != nil {
		return err
	}
	defer src.Close()
	DropCache(src) // hash the main drive's bytes, not memory
	tmpDir := filepath.Join(destRoot, "tmp")
	if err := os.MkdirAll(tmpDir, 0o700); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(tmpDir, "copy-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name()) // no-op after a successful rename
	h := sha256.New()
	if _, err := io.Copy(io.MultiWriter(tmp, h), src); err != nil {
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
	if hex.EncodeToString(h.Sum(nil)) != sha256Hex {
		return ErrCopyBad // the main copy is damaged; M4's scrub reports it
	}
	dest := BlobPath(destRoot, blobID)
	if err := os.MkdirAll(filepath.Dir(dest), 0o700); err != nil {
		return err
	}
	if err := os.Rename(tmp.Name(), dest); err != nil {
		return err
	}
	if d, err := os.Open(filepath.Dir(dest)); err == nil {
		_ = d.Sync()
		d.Close()
	}
	if got, err := HashFileUncached(dest); err != nil || got != sha256Hex {
		_ = os.Remove(dest)
		if err == nil {
			err = ErrCopyBad
		}
		return err
	}
	return nil
}
