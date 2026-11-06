package api

import (
	"crypto/sha256"
	"encoding/hex"
	"net"
	"net/http"
	"net/netip"
	"slices"
	"strconv"
)

type boxInfo struct {
	SetUp      bool     `json:"setUp"`
	SetupOpen  bool     `json:"setupOpen"`
	Version    string   `json:"version"`
	CertSha256 string   `json:"certSha256"`
	Addresses  []string `json:"addresses"`
}

// mdnsName is the box's name on the home network; the last address offered.
const mdnsName = "cloudbox.local"

// getInfo is public: a new browser asks it whether to show setup or connect,
// and the web's Add a device puts the pairing details in its QR code
// (ADR 0011). The certificate fingerprint and home-network addresses are
// visible to anyone on the network anyway.
func (h *handlers) getInfo(w http.ResponseWriter, r *http.Request) {
	setUp, err := h.d.Auth.IsSetUp(r.Context())
	if err != nil {
		h.serviceError(w, r, err)
		return
	}
	sum := sha256.Sum256(h.d.CertDER)
	writeJSON(w, http.StatusOK, boxInfo{
		SetUp:      setUp,
		SetupOpen:  !setUp && h.d.Auth.SetupOpen(h.d.Auth.Now()),
		Version:    h.d.Version,
		CertSha256: hex.EncodeToString(sum[:]),
		Addresses:  h.addresses(),
	})
}

// addresses lists host:port for each private IPv4 address of this machine,
// sorted, then cloudbox.local. Loopback, link-local, public and IPv6
// addresses are left out: the phone reaches the box on home Wi-Fi only. A
// failure to list interfaces leaves the name alone.
func (h *handlers) addresses() []string {
	list := h.d.InterfaceAddrs
	if list == nil {
		list = net.InterfaceAddrs
	}
	port := strconv.Itoa(h.d.Port)
	var ips []netip.Addr
	if addrs, err := list(); err == nil {
		for _, a := range addrs {
			var ip net.IP
			switch v := a.(type) {
			case *net.IPNet:
				ip = v.IP
			case *net.IPAddr:
				ip = v.IP
			}
			p, ok := netip.AddrFromSlice(ip)
			if !ok {
				continue
			}
			p = p.Unmap()
			if p.Is4() && p.IsPrivate() && !slices.Contains(ips, p) {
				ips = append(ips, p)
			}
		}
	} else {
		h.log.Warn("list network addresses", "err", err)
	}
	slices.SortFunc(ips, netip.Addr.Compare)
	out := make([]string, 0, len(ips)+1)
	for _, p := range ips {
		out = append(out, net.JoinHostPort(p.String(), port))
	}
	return append(out, net.JoinHostPort(mdnsName, port))
}
