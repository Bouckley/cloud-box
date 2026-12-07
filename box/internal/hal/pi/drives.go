package pi

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"golang.org/x/sys/unix"

	"github.com/Bouckley/cloud-box/box/internal/hal"
)

// ErrHealthUnavailable: SMART needs raw disk access, which boxd does not
// have; drive health warnings arrive with M4 (ADR 0017).
var ErrHealthUnavailable = errors.New("drive health is not available yet")

// roleDir is where a drive with the role is expected to be mounted.
type roleDir struct{ role, dir string }

// drives lists the role folders that are mount points. A drive that is
// unplugged, or was missing at boot (fstab nofail), is not mounted, so it is
// not listed, even though its empty folder is still on the SD card.
type drives struct {
	roles     []roleDir
	mountinfo func() ([]byte, error)
	statfs    func(path string) (size, free uint64, err error)
	model     func(majMin string) string
}

func newDrives(roles []roleDir) *drives {
	return &drives{
		roles:     roles,
		mountinfo: func() ([]byte, error) { return os.ReadFile("/proc/self/mountinfo") },
		statfs:    statfs,
		model:     sysModel,
	}
}

type mount struct{ majMin, source string }

func (d *drives) List(context.Context) ([]hal.Drive, error) {
	info, err := d.mountinfo()
	if err != nil {
		return nil, fmt.Errorf("read mounts: %w", err)
	}
	mounts := parseMountinfo(string(info))
	root := mounts["/"].majMin
	var list []hal.Drive
	for _, r := range d.roles {
		if r.dir == "" {
			continue
		}
		m, ok := mounts[filepath.Clean(r.dir)]
		// A mount of the root filesystem's own device is a folder on the SD
		// card bind-mounted onto itself (systemd's ReadWritePaths does this),
		// not a drive (ADR 0017).
		if !ok || m.majMin == root {
			continue
		}
		size, free, err := d.statfs(r.dir)
		if err != nil {
			return nil, fmt.Errorf("%s drive: %w", r.role, err)
		}
		list = append(list, hal.Drive{
			ID: filepath.Base(m.source), Role: r.role, Model: d.model(m.majMin), Path: r.dir,
			SizeBytes: size, FreeBytes: free,
		})
	}
	return list, nil
}

func (d *drives) Health(context.Context, string) (hal.DriveHealth, error) {
	return hal.DriveHealth{}, ErrHealthUnavailable
}

// parseMountinfo maps each mount point to its device (proc(5) mountinfo).
// Later lines win: they are mounted over earlier ones.
func parseMountinfo(info string) map[string]mount {
	out := map[string]mount{}
	for _, line := range strings.Split(info, "\n") {
		pre, post, ok := strings.Cut(line, " - ")
		if !ok {
			continue
		}
		f, g := strings.Fields(pre), strings.Fields(post)
		if len(f) < 5 || len(g) < 2 {
			continue
		}
		out[unescape(f[4])] = mount{majMin: f[2], source: unescape(g[1])}
	}
	return out
}

// unescape undoes mountinfo's octal escapes (\040 is a space).
func unescape(s string) string {
	if !strings.Contains(s, `\`) {
		return s
	}
	var b strings.Builder
	for i := 0; i < len(s); i++ {
		if s[i] == '\\' && i+3 < len(s) {
			if n, err := strconv.ParseUint(s[i+1:i+4], 8, 8); err == nil {
				b.WriteByte(byte(n))
				i += 3
				continue
			}
		}
		b.WriteByte(s[i])
	}
	return b.String()
}

func statfs(path string) (size, free uint64, err error) {
	var st unix.Statfs_t
	if err := unix.Statfs(path, &st); err != nil {
		return 0, 0, err
	}
	bs := uint64(st.Bsize) //nolint:gosec // block size is positive
	return st.Blocks * bs, st.Bavail * bs, nil
}

// sysModel reads the disk's model from sysfs; a partition's is its disk's.
func sysModel(majMin string) string {
	for _, p := range modelPaths(majMin) {
		b, err := os.ReadFile(p) //nolint:gosec // a sysfs path
		if err == nil {
			if m := strings.TrimSpace(string(b)); m != "" {
				return m
			}
		}
	}
	return "Drive"
}

// modelPaths are where sysfs has the model of the disk at majMin: its own,
// or, for a partition, its disk's. Built by hand, not with filepath.Join,
// so the kernel resolves ".." through the /sys/dev/block symlink.
func modelPaths(majMin string) []string {
	base := "/sys/dev/block/" + majMin
	return []string{base + "/device/model", base + "/../device/model"}
}
