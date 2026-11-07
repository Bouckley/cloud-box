package export

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/Bouckley/cloud-box/box/internal/auth"
	"github.com/Bouckley/cloud-box/box/internal/blobs"
	"github.com/Bouckley/cloud-box/box/internal/hal"
	"github.com/Bouckley/cloud-box/box/internal/hal/sim"
	"github.com/Bouckley/cloud-box/box/internal/library"
	"github.com/Bouckley/cloud-box/box/internal/store"
	"github.com/Bouckley/cloud-box/box/internal/trash"
)

type fixture struct {
	svc   *Service
	lib   *library.Service
	blobs *blobs.Service
	trash *trash.Service
	db    *store.Store
	sim   *sim.Sim
	dir   string
	sess  auth.Session
	col   library.Collection
}

func randBytes(n int) []byte {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return b
}

func newID() string { return hex.EncodeToString(randBytes(16)) }

func newFixture(t *testing.T) *fixture {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "with space")
	db, err := store.Open(context.Background(), filepath.Join(dir, "db", "box.sqlite"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = db.Close() })
	s := sim.New(dir)
	lib := library.New(db, s.HAL().Clock)
	f := &fixture{svc: New(db, s.HAL(), lib), lib: lib, blobs: blobs.New(db, s.HAL()),
		trash: trash.New(db, s.HAL(), blobs.New(db, s.HAL())), db: db, sim: s, dir: dir}
	f.sess = f.user(t)
	f.col = f.collection(t, f.sess)
	return f
}

func (f *fixture) user(t *testing.T) auth.Session {
	t.Helper()
	sess := auth.Session{UserID: newID(), DeviceID: newID()}
	if _, err := f.db.DB().Exec(`INSERT INTO users (id, role, kdf_salt, kdf_ops, kdf_mem, master_key_password,
		master_key_recovery, identity_public_key, identity_key_enc, dedupe_key_enc, created_at)
		VALUES (?, 'owner', x'00', 2, 1, x'00', x'00', x'00', x'00', x'00', 0)`, sess.UserID); err != nil {
		t.Fatal(err)
	}
	if _, err := f.db.DB().Exec(`INSERT INTO devices (id, user_id, name_enc, sign_public_key, created_at, last_seen)
		VALUES (?, ?, x'00', x'00', 0, 0)`, sess.DeviceID, sess.UserID); err != nil {
		t.Fatal(err)
	}
	return sess
}

func (f *fixture) collection(t *testing.T, sess auth.Session) library.Collection {
	t.Helper()
	c, err := f.lib.CreateCollection(context.Background(), sess.UserID, library.Collection{
		ID: newID(), Kind: "album", NameEnc: randBytes(50), KeyEnc: randBytes(72)})
	if err != nil {
		t.Fatal(err)
	}
	return c
}

func (f *fixture) upload(t *testing.T, sess auth.Session, data []byte) string {
	t.Helper()
	ctx := context.Background()
	sum := sha256.Sum256(data)
	up, err := f.blobs.CreateUpload(ctx, sess, int64(len(data)), hex.EncodeToString(sum[:]))
	if err != nil {
		t.Fatal(err)
	}
	if err := f.blobs.PutPart(ctx, sess.UserID, up.ID, 0, bytes.NewReader(data)); err != nil {
		t.Fatal(err)
	}
	b, _, err := f.blobs.Complete(ctx, sess.UserID, up.ID, "")
	if err != nil {
		t.Fatal(err)
	}
	return b.ID
}

func (f *fixture) item(t *testing.T, sess auth.Session, col string, original []byte) library.Item {
	t.Helper()
	it, err := f.lib.CreateItem(context.Background(), sess, library.Item{
		ID: newID(), CollectionID: col, FileKeyEnc: randBytes(72), MetadataEnc: randBytes(60),
		DedupeHash: newID() + newID(),
		Blobs: []library.ItemBlob{
			{Role: "original", BlobID: f.upload(t, sess, original)},
			{Role: "thumb", BlobID: f.upload(t, sess, randBytes(50))},
		},
	})
	if err != nil {
		t.Fatal(err)
	}
	return it
}

func (f *fixture) root() string { return filepath.Join(f.dir, "sim-external", Folder) }

func TestCopyNeedsAnExternalDrive(t *testing.T) {
	f := newFixture(t)
	it := f.item(t, f.sess, f.col.ID, randBytes(100))
	if _, err := f.svc.Drive(context.Background()); !errors.Is(err, hal.ErrDriveMissing) {
		t.Errorf("Drive = %v, want ErrDriveMissing", err)
	}
	if _, err := f.svc.Copy(context.Background(), f.sess.UserID, []string{it.ID}); !errors.Is(err, hal.ErrDriveMissing) {
		t.Errorf("Copy = %v, want ErrDriveMissing", err)
	}
}

func TestCopyWritesCiphertextAndRecords(t *testing.T) {
	f := newFixture(t)
	f.sim.SetExternalPresent(true)
	original := randBytes(5000)
	it := f.item(t, f.sess, f.col.ID, original)
	res, err := f.svc.Copy(context.Background(), f.sess.UserID, []string{it.ID})
	if err != nil || res != (Result{Copied: 1}) {
		t.Fatalf("Copy = %+v, %v; want 1 copied", res, err)
	}
	// The blobs are the box's ciphertext, byte for byte.
	for _, b := range it.Blobs {
		if b.Role != "original" {
			continue
		}
		got, err := os.ReadFile(blobs.BlobPath(f.root(), b.BlobID))
		if err != nil || !bytes.Equal(got, original) {
			t.Errorf("original on the drive differs (%v)", err)
		}
	}
	var rec struct {
		V            int    `json:"v"`
		ID           string `json:"id"`
		CollectionID string `json:"collectionId"`
		FileKeyEnc   []byte `json:"fileKeyEnc"`
		MetadataEnc  []byte `json:"metadataEnc"`
		Blobs        []struct {
			Role, ID, SHA256 string
		} `json:"blobs"`
	}
	raw, err := os.ReadFile(filepath.Join(f.root(), "items", it.ID+".json"))
	if err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal(raw, &rec); err != nil {
		t.Fatal(err)
	}
	if rec.V != 1 || rec.ID != it.ID || rec.CollectionID != f.col.ID ||
		!bytes.Equal(rec.FileKeyEnc, it.FileKeyEnc) || !bytes.Equal(rec.MetadataEnc, it.MetadataEnc) ||
		len(rec.Blobs) != 2 || rec.Blobs[0].SHA256 == "" {
		t.Errorf("item record = %s", raw)
	}
	var col struct {
		ID     string `json:"id"`
		KeyEnc []byte `json:"keyEnc"`
	}
	raw, err = os.ReadFile(filepath.Join(f.root(), "collections", f.col.ID+".json"))
	if err != nil || json.Unmarshal(raw, &col) != nil || !bytes.Equal(col.KeyEnc, f.col.KeyEnc) {
		t.Errorf("collection record = %s (%v)", raw, err)
	}
	if _, err := os.Stat(filepath.Join(f.root(), "README.txt")); err != nil {
		t.Errorf("README: %v", err)
	}
	// No temporary files left behind.
	if left, _ := os.ReadDir(filepath.Join(f.root(), "tmp")); len(left) != 0 {
		t.Errorf("tmp holds %d files", len(left))
	}
}

func TestCopySkipsOtherUsersTrashedAndUnknown(t *testing.T) {
	f := newFixture(t)
	f.sim.SetExternalPresent(true)
	other := f.user(t)
	theirs := f.item(t, other, f.collection(t, other).ID, randBytes(10))
	gone := f.item(t, f.sess, f.col.ID, randBytes(10))
	if err := f.trash.Trash(context.Background(), f.sess.UserID, gone.ID); err != nil {
		t.Fatal(err)
	}
	mine := f.item(t, f.sess, f.col.ID, randBytes(10))
	res, err := f.svc.Copy(context.Background(), f.sess.UserID, []string{theirs.ID, gone.ID, newID(), mine.ID})
	if err != nil || res != (Result{Copied: 1, Skipped: 3}) {
		t.Fatalf("Copy = %+v, %v; want 1 copied, 3 skipped", res, err)
	}
	for _, id := range []string{theirs.ID, gone.ID} {
		if _, err := os.Stat(filepath.Join(f.root(), "items", id+".json")); !os.IsNotExist(err) {
			t.Errorf("item %s written (%v)", id, err)
		}
	}
	if _, err := os.Stat(blobs.BlobPath(f.root(), theirs.Blobs[0].BlobID)); !os.IsNotExist(err) {
		t.Error("another user's blob was written")
	}
}

func TestCopyTwiceIsHarmless(t *testing.T) {
	f := newFixture(t)
	f.sim.SetExternalPresent(true)
	it := f.item(t, f.sess, f.col.ID, randBytes(300))
	for range 2 {
		if res, err := f.svc.Copy(context.Background(), f.sess.UserID, []string{it.ID}); err != nil || res.Copied != 1 {
			t.Fatalf("Copy = %+v, %v", res, err)
		}
	}
}

func TestDriveDescribesIt(t *testing.T) {
	f := newFixture(t)
	f.sim.SetExternalPresent(true)
	d, err := f.svc.Drive(context.Background())
	if err != nil || d.Model == "" || d.SizeBytes == 0 || d.FreeBytes == 0 {
		t.Errorf("Drive = %+v, %v", d, err)
	}
}
