package api

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net"
	"net/http"
	"strconv"
	"strings"
	"testing"
)

type infoJSON struct {
	SetUp     bool   `json:"setUp"`
	SetupOpen bool   `json:"setupOpen"`
	Version   string `json:"version"`
}

func TestInfo(t *testing.T) {
	e := newEnvNoPress(t)
	get := func() infoJSON {
		t.Helper()
		rec := e.call(http.MethodGet, "/v1/info", "", nil)
		if rec.Code != http.StatusOK {
			t.Fatalf("GET /v1/info = %d: %s", rec.Code, rec.Body)
		}
		var got infoJSON
		decodeInto(t, rec, &got)
		return got
	}
	if got := get(); got != (infoJSON{SetUp: false, SetupOpen: false, Version: "test"}) {
		t.Errorf("fresh info = %+v", got)
	}
	e.deps.Auth.OpenSetupWindow(e.sim.HAL().Clock.Now())
	if got := get(); !got.SetupOpen || got.SetUp {
		t.Errorf("after press info = %+v, want setupOpen", got)
	}
	if rec := e.call(http.MethodPost, "/v1/setup", "", setupBody(randBytes(32))); rec.Code != http.StatusCreated {
		t.Fatalf("setup = %d: %s", rec.Code, rec.Body)
	}
	if got := get(); !got.SetUp || got.SetupOpen {
		t.Errorf("after setup info = %+v, want setUp and closed", got)
	}
}

func TestSetupPressButtonError(t *testing.T) {
	e := newEnvNoPress(t)
	rec := e.call(http.MethodPost, "/v1/setup", "", setupBody(randBytes(32)))
	if rec.Code != http.StatusConflict {
		t.Fatalf("setup without press = %d, want 409: %s", rec.Code, rec.Body)
	}
	var body apiError
	decodeInto(t, rec, &body)
	if body.Code != "press_button" || !strings.Contains(body.Action, "Press the button on the front of your box") {
		t.Errorf("error = %+v", body)
	}
}

func TestSetupNeedsRecoveryKey(t *testing.T) {
	for name, val := range map[string]any{"missing": nil, "31 bytes": randBytes(31), "33 bytes": randBytes(33)} {
		t.Run(name, func(t *testing.T) {
			e := newEnv(t)
			b := setupBody(randBytes(32))
			u := b["user"].(map[string]any)
			if val == nil {
				delete(u, "recoveryPublicKey")
			} else {
				u["recoveryPublicKey"] = val
			}
			if rec := e.call(http.MethodPost, "/v1/setup", "", b); rec.Code != http.StatusBadRequest {
				t.Errorf("setup = %d, want 400: %s", rec.Code, rec.Body)
			}
		})
	}
}

type pairingInfoJSON struct {
	CertSha256 string   `json:"certSha256"`
	Addresses  []string `json:"addresses"`
}

func TestInfoPairingDetails(t *testing.T) {
	e := newEnvNoPress(t)
	rec := e.call(http.MethodGet, "/v1/info", "", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /v1/info = %d: %s", rec.Code, rec.Body)
	}
	var got pairingInfoJSON
	decodeInto(t, rec, &got)
	sum := sha256.Sum256(e.deps.CertDER)
	if got.CertSha256 != hex.EncodeToString(sum[:]) {
		t.Errorf("certSha256 = %q, want SHA-256 of the served DER", got.CertSha256)
	}
	if len(got.Addresses) == 0 || got.Addresses[len(got.Addresses)-1] != "cloudbox.local:"+strconv.Itoa(e.deps.Port) {
		t.Errorf("addresses = %v, want the last to be cloudbox.local:%d", got.Addresses, e.deps.Port)
	}
	for _, a := range got.Addresses {
		if strings.HasPrefix(a, "127.") {
			t.Errorf("addresses include loopback %q", a)
		}
	}
}

func TestInfoAddressesSkipPublicAndLoopback(t *testing.T) {
	e := newEnvNoPress(t)
	cidr := func(s string) net.Addr {
		ip, n, err := net.ParseCIDR(s)
		if err != nil {
			t.Fatal(err)
		}
		n.IP = ip
		return n
	}
	e.deps.Port = 8443
	e.deps.InterfaceAddrs = func() ([]net.Addr, error) {
		return []net.Addr{
			cidr("127.0.0.1/8"), cidr("192.168.1.20/24"), cidr("8.8.8.8/24"), cidr("10.0.0.5/8"),
			cidr("172.16.4.2/12"), cidr("172.32.0.1/16"), cidr("169.254.3.3/16"), cidr("fe80::1/64"),
			cidr("fd00::1/64"), cidr("192.168.1.20/24"), &net.IPAddr{IP: net.ParseIP("192.168.7.7")},
		}, nil
	}
	e.router = NewRouter(e.deps)
	rec := e.call(http.MethodGet, "/v1/info", "", nil)
	var got pairingInfoJSON
	decodeInto(t, rec, &got)
	want := "10.0.0.5:8443,172.16.4.2:8443,192.168.1.20:8443,192.168.7.7:8443,cloudbox.local:8443"
	if strings.Join(got.Addresses, ",") != want {
		t.Errorf("addresses = %v, want %s", got.Addresses, want)
	}

	// No interfaces (or an error listing them): the name alone, never a 500.
	e.deps.InterfaceAddrs = func() ([]net.Addr, error) { return nil, errors.New("boom") }
	e.router = NewRouter(e.deps)
	rec = e.call(http.MethodGet, "/v1/info", "", nil)
	decodeInto(t, rec, &got)
	if rec.Code != http.StatusOK || strings.Join(got.Addresses, ",") != "cloudbox.local:8443" {
		t.Errorf("on error: %d %v", rec.Code, got.Addresses)
	}
}
