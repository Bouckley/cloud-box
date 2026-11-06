package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/Bouckley/cloud-box/box/migrations"
)

func open(t *testing.T) (*Store, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "with space", "db", "box.sqlite")
	s, err := Open(context.Background(), path)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { _ = s.Close() })
	return s, path
}

func TestOpenCreatesAndMigrates(t *testing.T) {
	s, path := open(t)
	if _, err := os.Stat(path); err != nil {
		t.Fatalf("db file: %v", err)
	}
	fi, err := os.Stat(filepath.Dir(path))
	if err != nil {
		t.Fatal(err)
	}
	if fi.Mode().Perm() != 0o700 {
		t.Errorf("db dir mode = %v, want 0700", fi.Mode().Perm())
	}

	ctx := context.Background()
	var mode string
	if err := s.DB().QueryRowContext(ctx, "PRAGMA journal_mode").Scan(&mode); err != nil || mode != "wal" {
		t.Errorf("journal_mode = %q (%v), want wal", mode, err)
	}
	var fk int
	if err := s.DB().QueryRowContext(ctx, "PRAGMA foreign_keys").Scan(&fk); err != nil || fk != 1 {
		t.Errorf("foreign_keys = %d (%v), want 1", fk, err)
	}

	for _, table := range []string{
		"counters", "users", "devices", "sessions", "pairing_codes", "collections",
		"collection_keys", "blobs", "uploads", "upload_parts", "items", "item_blobs",
		"replicas", "tombstones", "schema_migrations",
	} {
		var n int
		err := s.DB().QueryRowContext(ctx,
			"SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = ?", table).Scan(&n)
		if err != nil || n != 1 {
			t.Errorf("table %s missing (%v)", table, err)
		}
	}
	if n := migrationCount(t, s); n != 1 {
		t.Errorf("schema_migrations rows = %d, want 1", n)
	}
}

func migrationCount(t *testing.T, s *Store) int {
	t.Helper()
	var n int
	if err := s.DB().QueryRow("SELECT count(*) FROM schema_migrations WHERE version = 1").Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func TestOpenTwiceIsIdempotent(t *testing.T) {
	s, path := open(t)
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	s2, err := Open(context.Background(), path)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer s2.Close()
	if n := migrationCount(t, s2); n != 1 {
		t.Errorf("schema_migrations rows = %d, want 1", n)
	}
}

func TestEditedMigrationIsRefused(t *testing.T) {
	s, path := open(t)
	if _, err := s.DB().Exec("UPDATE schema_migrations SET sha256 = 'x' WHERE version = 1"); err != nil {
		t.Fatal(err)
	}
	if err := s.Close(); err != nil {
		t.Fatal(err)
	}
	s2, err := Open(context.Background(), path)
	if err == nil {
		s2.Close()
		t.Fatal("Open succeeded with an edited migration")
	}
	if want := "migration 0001 was edited"; !strings.Contains(err.Error(), want) {
		t.Errorf("error = %q, want it to contain %q", err, want)
	}
}

func TestNextSeqIncrements(t *testing.T) {
	s, _ := open(t)
	ctx := context.Background()
	next := func() int64 {
		var v int64
		if err := s.Tx(ctx, func(tx *sql.Tx) (err error) { v, err = NextSeq(ctx, tx); return }); err != nil {
			t.Fatal(err)
		}
		return v
	}
	if a := next(); a != 1 {
		t.Fatalf("first seq = %d, want 1", a)
	}
	rollback := errors.New("rollback")
	err := s.Tx(ctx, func(tx *sql.Tx) error {
		if _, err := NextSeq(ctx, tx); err != nil {
			return err
		}
		return rollback
	})
	if !errors.Is(err, rollback) {
		t.Fatalf("Tx error = %v, want rollback", err)
	}
	if b := next(); b != 2 {
		t.Fatalf("seq after rollback = %d, want 2", b)
	}
}

func TestIsUniqueViolation(t *testing.T) {
	s, _ := open(t)
	insert := func() error {
		_, err := s.DB().Exec(`INSERT INTO users (id, role, kdf_salt, kdf_ops, kdf_mem,
			master_key_password, master_key_recovery, identity_public_key, identity_key_enc,
			dedupe_key_enc, created_at) VALUES ('u1', 'owner', x'00', 2, 1, x'00', x'00', x'00', x'00', x'00', 0)`)
		return err
	}
	if err := insert(); err != nil {
		t.Fatal(err)
	}
	if err := insert(); !IsUniqueViolation(err) {
		t.Errorf("IsUniqueViolation(%v) = false, want true", err)
	}
	if IsUniqueViolation(errors.New("plain")) || IsUniqueViolation(nil) {
		t.Error("IsUniqueViolation true for a non-constraint error")
	}
}

// A commit the box acknowledged (for example a 201 for a new blob) must
// survive a power cut: synchronous=FULL.
func TestSynchronousFull(t *testing.T) {
	s, _ := open(t)
	var mode int
	if err := s.DB().QueryRow("PRAGMA synchronous").Scan(&mode); err != nil || mode != 2 {
		t.Errorf("synchronous = %d (%v), want 2 (FULL)", mode, err)
	}
}

// An M2 database (migrations 0001-0003) with three-role items keeps every
// item_blobs row through 0004, which rebuilds the table to allow `live`.
func TestMigration0004KeepsBlobs(t *testing.T) {
	ctx := context.Background()
	m2 := fstest.MapFS{}
	for _, name := range []string{"0001_init.sql", "0002_m2.sql", "0003_owner.sql"} {
		body, err := migrations.FS.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		m2[name] = &fstest.MapFile{Data: body}
	}
	path := filepath.Join(t.TempDir(), "box.sqlite")
	old, err := openWith(ctx, path, m2)
	if err != nil {
		t.Fatalf("open M2 db: %v", err)
	}
	stmts := []string{
		`INSERT INTO users (id, role, kdf_salt, kdf_ops, kdf_mem, master_key_password, master_key_recovery,
			identity_public_key, identity_key_enc, dedupe_key_enc, created_at)
			VALUES ('u1', 'owner', x'00', 2, 1, x'00', x'00', x'00', x'00', x'00', 0)`,
		`INSERT INTO devices (id, user_id, name_enc, sign_public_key, created_at, last_seen) VALUES ('d1', 'u1', x'00', x'00', 0, 0)`,
		`INSERT INTO collections (id, owner_id, kind, name_enc, seq, created_at) VALUES ('c1', 'u1', 'album', x'00', 1, 0)`,
	}
	for i := range 3 {
		for _, item := range []string{"i1", "i2"} {
			stmts = append(stmts, fmt.Sprintf(
				`INSERT INTO blobs (id, owner_id, size, sha256, stored_at) VALUES ('%s-%d', 'u1', 1, 'h', 0)`, item, i))
		}
	}
	for _, item := range []string{"i1", "i2"} {
		stmts = append(stmts, fmt.Sprintf(`INSERT INTO items (id, owner_id, device_id, collection_id, file_key_enc,
			metadata_enc, dedupe_hash, seq, created_at) VALUES ('%s', 'u1', 'd1', 'c1', x'00', x'00', '%s', 1, 0)`, item, item))
		for i, role := range []string{"original", "preview", "thumb"} {
			stmts = append(stmts, fmt.Sprintf(
				`INSERT INTO item_blobs (item_id, blob_id, role) VALUES ('%s', '%s-%d', '%s')`, item, item, i, role))
		}
	}
	for _, q := range stmts {
		if _, err := old.DB().Exec(q); err != nil {
			t.Fatalf("%s: %v", q, err)
		}
	}
	if err := old.Close(); err != nil {
		t.Fatal(err)
	}

	s, err := Open(ctx, path)
	if err != nil {
		t.Fatalf("migrate to 0004: %v", err)
	}
	defer s.Close()
	rows, err := s.DB().Query("SELECT item_id, blob_id, role FROM item_blobs ORDER BY item_id, blob_id")
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for rows.Next() {
		var a, b, c string
		if err := rows.Scan(&a, &b, &c); err != nil {
			t.Fatal(err)
		}
		got = append(got, a+"/"+b+"/"+c)
	}
	rows.Close()
	want := []string{"i1/i1-0/original", "i1/i1-1/preview", "i1/i1-2/thumb", "i2/i2-0/original", "i2/i2-1/preview", "i2/i2-2/thumb"}
	if strings.Join(got, ",") != strings.Join(want, ",") {
		t.Errorf("item_blobs after 0004 = %v, want %v", got, want)
	}

	// The new role is accepted; an unknown one still is not; the constraints survive.
	if _, err := s.DB().Exec(`INSERT INTO blobs (id, owner_id, size, sha256, stored_at) VALUES ('l1', 'u1', 1, 'h', 0)`); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB().Exec(`INSERT INTO item_blobs (item_id, blob_id, role) VALUES ('i1', 'l1', 'live')`); err != nil {
		t.Errorf("live role refused: %v", err)
	}
	if _, err := s.DB().Exec(`INSERT INTO item_blobs (item_id, blob_id, role) VALUES ('i2', 'l1', 'poster')`); err == nil {
		t.Error("unknown role accepted")
	}
	if _, err := s.DB().Exec(`INSERT INTO item_blobs (item_id, blob_id, role) VALUES ('i2', 'l1', 'live')`); !IsUniqueViolation(err) {
		t.Errorf("reused blob: err = %v, want unique violation", err)
	}
	if _, err := s.DB().Exec(`INSERT INTO item_blobs (item_id, blob_id, role) VALUES ('nope', 'i1-0', 'live')`); err == nil {
		t.Error("foreign key to items not enforced")
	}
	// Deleting an item still cascades to its blobs.
	if _, err := s.DB().Exec(`DELETE FROM items WHERE id = 'i2'`); err != nil {
		t.Fatal(err)
	}
	var n int
	if err := s.DB().QueryRow(`SELECT count(*) FROM item_blobs WHERE item_id = 'i2'`).Scan(&n); err != nil || n != 0 {
		t.Errorf("cascade: %d rows left (%v)", n, err)
	}
}
