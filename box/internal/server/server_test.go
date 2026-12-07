package server

import (
	"context"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/Bouckley/cloud-box/box/internal/config"
	"github.com/Bouckley/cloud-box/box/internal/hal"
	"github.com/Bouckley/cloud-box/box/internal/hal/pi"
)

func newServer(t *testing.T) (*Server, string) {
	t.Helper()
	dataDir := filepath.Join(t.TempDir(), "box data")
	cfg := config.Config{HAL: config.HALSim, DataDir: dataDir, Addr: "127.0.0.1:0"}
	srv, err := New(cfg, "test", slog.New(slog.NewTextHandler(io.Discard, nil)))
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	return srv, dataDir
}

// pinnedClient trusts only the certificate boxd wrote to disk.
func pinnedClient(t *testing.T, dataDir string, maxVersion uint16) *http.Client {
	t.Helper()
	pemBytes, err := os.ReadFile(filepath.Join(dataDir, "tls", "cert.pem"))
	if err != nil {
		t.Fatalf("read cert: %v", err)
	}
	pool := x509.NewCertPool()
	if !pool.AppendCertsFromPEM(pemBytes) {
		t.Fatal("cert.pem has no certificate")
	}
	return &http.Client{
		Timeout:   5 * time.Second,
		Transport: &http.Transport{TLSClientConfig: &tls.Config{RootCAs: pool, MaxVersion: maxVersion}},
	}
}

func serve(t *testing.T, srv *Server) (addr string, stop func()) {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() { done <- srv.Serve(ctx, ln) }()
	return ln.Addr().String(), func() {
		cancel()
		select {
		case err := <-done:
			if err != nil {
				t.Errorf("Serve returned %v, want nil", err)
			}
		case <-time.After(5 * time.Second):
			t.Error("Serve did not return within 5s of cancel")
		}
	}
}

func TestServeHealthOverTLS(t *testing.T) {
	srv, dataDir := newServer(t)
	addr, stop := serve(t, srv)
	defer stop()

	resp, err := pinnedClient(t, dataDir, 0).Get("https://" + addr + "/v1/health")
	if err != nil {
		t.Fatalf("GET /v1/health: %v", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	if resp.StatusCode != http.StatusOK || !strings.Contains(string(body), `"status":"ok"`) {
		t.Fatalf("got %d %s", resp.StatusCode, body)
	}
	if len(srv.Fingerprint()) != 64 {
		t.Errorf("Fingerprint() = %q, want 64 hex chars", srv.Fingerprint())
	}
}

func TestDataDirIsPrivate(t *testing.T) {
	_, dataDir := newServer(t)
	info, err := os.Stat(dataDir)
	if err != nil {
		t.Fatal(err)
	}
	if got := info.Mode().Perm(); got != 0o700 {
		t.Errorf("data dir mode = %o, want 700", got)
	}
}

func TestTLSMinVersion(t *testing.T) {
	srv, dataDir := newServer(t)
	addr, stop := serve(t, srv)
	defer stop()

	resp, err := pinnedClient(t, dataDir, tls.VersionTLS12).Get("https://" + addr + "/v1/health")
	if err == nil {
		resp.Body.Close()
		t.Fatal("a TLS 1.2 client connected; want TLS 1.3 minimum")
	}
}

// On the Pi, a data folder that isn't a mounted drive is the SD card: boxd
// refuses to start rather than fill it (ADR 0017).
func TestPiHALRefusesUnmountedData(t *testing.T) {
	dataDir := t.TempDir()
	cfg := config.Config{HAL: config.HALPi, DataDir: dataDir, Addr: ":0"}
	_, err := New(cfg, "test", slog.New(slog.NewTextHandler(io.Discard, nil)))
	if !errors.Is(err, pi.ErrMainNotMounted) {
		t.Fatalf("err = %v, want pi.ErrMainNotMounted", err)
	}
	if _, err := os.Stat(filepath.Join(dataDir, "db")); !os.IsNotExist(err) {
		t.Fatalf("created %s/db before checking the drive", dataDir)
	}
}

func TestNewOpensStoreAndServesAPI(t *testing.T) {
	srv, dataDir := newServer(t)
	if _, err := os.Stat(filepath.Join(dataDir, "db", "box.sqlite")); err != nil {
		t.Fatalf("db/box.sqlite: %v", err)
	}
	addr, stop := serve(t, srv)
	defer stop()
	// The real services are wired: setup is registered (400 for an empty body, not 404).
	resp, err := pinnedClient(t, dataDir, 0).Post("https://"+addr+"/v1/setup", "application/json", strings.NewReader("{}"))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusBadRequest {
		t.Errorf("POST /v1/setup {} = %d, want 400", resp.StatusCode)
	}
	resp, err = pinnedClient(t, dataDir, 0).Get("https://" + addr + "/v1/status")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Errorf("GET /v1/status = %d, want 401", resp.StatusCode)
	}
}

// closedButton is a power button whose driver has gone away.
type closedButton struct{ ch chan hal.PressEvent }

func (b closedButton) Presses() <-chan hal.PressEvent { return b.ch }

// A closed press channel is not a stream of short presses: the watcher stops
// and the setup window stays shut (a zero PressEvent's Kind is ShortPress).
func TestClosedButtonDoesNotOpenSetup(t *testing.T) {
	srv, _ := newServer(t)
	t.Cleanup(func() { srv.db.Close() })
	ch := make(chan hal.PressEvent)
	close(ch)
	srv.hal.Button = closedButton{ch}
	done := make(chan struct{})
	go func() { srv.watchButton(context.Background()); close(done) }()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
		t.Fatal("watchButton kept running on a closed channel")
	}
	if srv.auth.SetupOpen(srv.hal.Clock.Now()) {
		t.Fatal("setup window opened without a press")
	}
}

// /v1/info carries what the pairing QR needs: the fingerprint of the
// certificate actually served, and the port boxd is really listening on.
func TestInfoServesPairingDetails(t *testing.T) {
	srv, dataDir := newServer(t)
	addr, stop := serve(t, srv)
	defer stop()

	resp, err := pinnedClient(t, dataDir, 0).Get("https://" + addr + "/v1/info")
	if err != nil {
		t.Fatalf("GET /v1/info: %v", err)
	}
	defer resp.Body.Close()
	var info struct {
		CertSha256 string   `json:"certSha256"`
		Addresses  []string `json:"addresses"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&info); err != nil {
		t.Fatal(err)
	}
	if info.CertSha256 != srv.Fingerprint() {
		t.Errorf("certSha256 = %q, want %q", info.CertSha256, srv.Fingerprint())
	}
	sum := sha256.Sum256(resp.TLS.PeerCertificates[0].Raw)
	if info.CertSha256 != hex.EncodeToString(sum[:]) {
		t.Error("certSha256 is not the fingerprint of the certificate on the wire")
	}
	_, port, _ := net.SplitHostPort(addr)
	if n := len(info.Addresses); n == 0 || info.Addresses[n-1] != "cloudbox.local:"+port {
		t.Errorf("addresses = %v, want last cloudbox.local:%s", info.Addresses, port)
	}
}
