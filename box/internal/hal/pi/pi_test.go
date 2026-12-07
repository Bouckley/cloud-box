package pi

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/Bouckley/cloud-box/box/internal/hal"
)

const mountinfo = `22 1 179:2 / / rw,noatime shared:1 - ext4 /dev/mmcblk0p2 rw
30 22 8:1 / /srv/cloudbox rw,noatime shared:5 - ext4 /dev/sda1 rw
31 22 8:17 / /srv/cloudbox-backup rw,noatime shared:6 - ext4 /dev/sdb1 rw
32 22 8:33 / /srv/my\040stick rw,noatime shared:7 - exfat /dev/sdc1 rw
`

func fakeDrives(info string) *drives {
	return &drives{
		roles: []roleDir{
			{hal.RoleMain, "/srv/cloudbox"},
			{hal.RoleBackup, "/srv/cloudbox-backup"},
			{hal.RoleExternal, "/srv/my stick"},
		},
		mountinfo: func() ([]byte, error) { return []byte(info), nil },
		statfs: func(path string) (uint64, uint64, error) {
			return 1000, 400, nil
		},
		model: func(majMin string) string { return "Model " + majMin },
	}
}

func TestDrivesListsMountedRoles(t *testing.T) {
	list, err := fakeDrives(mountinfo).List(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	want := []hal.Drive{
		{ID: "sda1", Role: hal.RoleMain, Model: "Model 8:1", Path: "/srv/cloudbox", SizeBytes: 1000, FreeBytes: 400},
		{ID: "sdb1", Role: hal.RoleBackup, Model: "Model 8:17", Path: "/srv/cloudbox-backup", SizeBytes: 1000, FreeBytes: 400},
		{ID: "sdc1", Role: hal.RoleExternal, Model: "Model 8:33", Path: "/srv/my stick", SizeBytes: 1000, FreeBytes: 400},
	}
	if !slices.Equal(list, want) {
		t.Fatalf("got %+v\nwant %+v", list, want)
	}
}

// A drive that is not mounted (unplugged, or nofail at boot) is not listed,
// even though its folder exists on the SD card.
func TestDrivesLeavesOutUnmounted(t *testing.T) {
	only := strings.Join(strings.Split(mountinfo, "\n")[:2], "\n")
	list, err := fakeDrives(only).List(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 || list[0].Role != hal.RoleMain {
		t.Fatalf("got %+v, want only main", list)
	}
}

func TestDrivesSkipsEmptyRole(t *testing.T) {
	d := fakeDrives(mountinfo)
	d.roles[1].dir = ""
	list, _ := d.List(context.Background())
	for _, x := range list {
		if x.Role == hal.RoleBackup {
			t.Fatal("backup listed with no --backup")
		}
	}
}

func TestDrivesHealthUnavailable(t *testing.T) {
	if _, err := fakeDrives(mountinfo).Health(context.Background(), "sda1"); !errors.Is(err, ErrHealthUnavailable) {
		t.Fatalf("err = %v", err)
	}
}

func event(sec, usec int64, typ, code uint16, value int32) []byte {
	var b bytes.Buffer
	_ = binary.Write(&b, binary.LittleEndian, struct {
		Sec, Usec  int64
		Type, Code uint16
		Value      int32
	}{sec, usec, typ, code, value})
	return b.Bytes()
}

func TestButtonShortAndLongPresses(t *testing.T) {
	var in bytes.Buffer
	in.Write(event(10, 0, evKey, keyPower, 1))
	in.Write(event(10, 0, 0, 0, 0)) // EV_SYN
	in.Write(event(10, 300_000, evKey, keyPower, 0))
	in.Write(event(20, 0, evKey, 30, 1)) // another key: ignored
	in.Write(event(20, 0, evKey, keyPower, 1))
	in.Write(event(20, 500_000, evKey, keyPower, 2)) // auto-repeat
	in.Write(event(26, 0, evKey, keyPower, 0))       // held 6 s: long (logind powers off at 5 s)
	in.Write(event(27, 0, evKey, keyPower, 0))       // release without a press: ignored

	now := time.Date(2026, 12, 6, 12, 0, 0, 0, time.UTC)
	out := make(chan hal.PressEvent, 8)
	readPresses(&in, func() time.Time { return now }, out)
	var got []hal.PressKind
	for p := range out {
		got = append(got, p.Kind)
		if !p.At.Equal(now) {
			t.Errorf("At = %v", p.At)
		}
	}
	if !slices.Equal(got, []hal.PressKind{hal.ShortPress, hal.LongPress}) {
		t.Fatalf("got %v", got)
	}
}

type fakeLines struct {
	mu   sync.Mutex
	sets [][]int
}

func (f *fakeLines) SetValues(v []int) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.sets = append(f.sets, slices.Clone(v))
	return nil
}

func (f *fakeLines) last() []int {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.sets[len(f.sets)-1]
}

func (f *fakeLines) Close() error { return nil }

func TestLightColours(t *testing.T) {
	f := &fakeLines{}
	l := newLight(f, rgbColours, nil)
	for _, c := range []struct {
		s    hal.LightState
		want []int
	}{
		{hal.SafeSteady, []int{0, 1, 0}},
		{hal.Attention, []int{1, 1, 0}},
		{hal.Off, []int{0, 0, 0}},
		{hal.BusyPulse, []int{0, 0, 1}},
		{hal.Fault, []int{1, 0, 0}},
	} {
		if err := l.Set(c.s); err != nil {
			t.Fatal(err)
		}
		if got := f.last(); !slices.Equal(got, c.want) {
			t.Errorf("%v: got %v, want %v", c.s, got, c.want)
		}
		if l.State() != c.s {
			t.Errorf("State() = %v", l.State())
		}
	}
}

func TestLightBlinksBusyAndFault(t *testing.T) {
	f := &fakeLines{}
	tick := make(chan time.Time)
	l := newLight(f, rgbColours, tick)
	defer l.Close()
	_ = l.Set(hal.Fault)
	tick <- time.Time{}
	tick <- time.Time{} // the second send waits until the first is handled
	f.mu.Lock()
	n := len(f.sets)
	f.mu.Unlock()
	if n < 2 || !slices.Equal(f.sets[1], []int{0, 0, 0}) {
		t.Fatalf("fault did not blink: %v", f.sets)
	}
	_ = l.Set(hal.SafeSteady)
	tick <- time.Time{}
	tick <- time.Time{}
	if got := f.last(); !slices.Equal(got, []int{0, 1, 0}) {
		t.Fatalf("safe is steady: last %v", got)
	}
}

func TestNoLightKeepsState(t *testing.T) {
	l := newLight(nil, rgbColours, nil)
	if err := l.Set(hal.Attention); err != nil {
		t.Fatal(err)
	}
	if l.State() != hal.Attention {
		t.Fatal("state lost")
	}
}

// A folder that is not a mount point is the SD card: boxd refuses it.
func TestNewRefusesUnmountedMain(t *testing.T) {
	_, err := New(context.Background(), Options{MainDir: t.TempDir()})
	if !errors.Is(err, ErrMainNotMounted) {
		t.Fatalf("err = %v, want ErrMainNotMounted", err)
	}
}

// systemd's ReadWritePaths (and any bind mount) makes a folder on the SD
// card a mount point of the root filesystem's device: it is not a drive.
func TestDrivesIgnoresBindMountsOfTheRootDevice(t *testing.T) {
	info := `22 1 179:2 / / rw,noatime shared:1 - ext4 /dev/mmcblk0p2 rw
30 22 8:1 / /srv/cloudbox rw,noatime shared:5 - ext4 /dev/sda1 rw
40 22 179:2 /srv/cloudbox-backup /srv/cloudbox-backup rw,noatime - ext4 /dev/mmcblk0p2 rw
41 22 179:2 /srv/cloudbox-external /srv/my\040stick rw,noatime - ext4 /dev/mmcblk0p2 rw
`
	list, err := fakeDrives(info).List(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(list) != 1 || list[0].Role != hal.RoleMain {
		t.Fatalf("got %+v, want only the main drive", list)
	}
}

func TestDrivesMainOnRootDeviceIsNotADrive(t *testing.T) {
	info := `22 1 179:2 / / rw - ext4 /dev/mmcblk0p2 rw
30 22 179:2 /srv/cloudbox /srv/cloudbox rw - ext4 /dev/mmcblk0p2 rw
`
	list, _ := fakeDrives(info).List(context.Background())
	if len(list) != 0 {
		t.Fatalf("got %+v, want none", list)
	}
}

func TestModelPathFollowsThePartitionSymlink(t *testing.T) {
	if got := modelPaths("8:1"); !slices.Equal(got, []string{
		"/sys/dev/block/8:1/device/model", "/sys/dev/block/8:1/../device/model",
	}) {
		t.Fatalf("got %v", got)
	}
}

// The Pi 5's built-in LED is red (PWR) and green (ACT): values are [red, green].
func TestOnboardColours(t *testing.T) {
	f := &fakeLines{}
	l := newLight(f, onboardColours, nil)
	for _, c := range []struct {
		s    hal.LightState
		want []int
	}{
		{hal.SafeSteady, []int{0, 1}},
		{hal.BusyPulse, []int{0, 1}},
		{hal.Attention, []int{1, 1}},
		{hal.Fault, []int{1, 0}},
		{hal.Off, []int{0, 0}},
	} {
		_ = l.Set(c.s)
		if got := f.last(); !slices.Equal(got, c.want) {
			t.Errorf("%v: got %v, want %v", c.s, got, c.want)
		}
	}
}

func fakeLED(t *testing.T, root, name, trigger string) string {
	t.Helper()
	dir := filepath.Join(root, name)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for f, v := range map[string]string{"trigger": trigger, "brightness": "1\n"} {
		if err := os.WriteFile(filepath.Join(dir, f), []byte(v), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

func read(t *testing.T, p string) string {
	t.Helper()
	b, err := os.ReadFile(p)
	if err != nil {
		t.Fatal(err)
	}
	return strings.TrimSpace(string(b))
}

// The LEDs are taken from their kernel triggers (SD card activity, power)
// while boxd runs, and given back when it stops.
func TestSysfsLEDs(t *testing.T) {
	root := t.TempDir()
	pwr := fakeLED(t, root, "PWR", "none [default-on] timer\n")
	act := fakeLED(t, root, "ACT", "none timer [mmc0] heartbeat\n")

	l, err := openSysfsLEDs(root, "PWR", "ACT")
	if err != nil {
		t.Fatal(err)
	}
	if read(t, pwr+"/trigger") != "none" || read(t, act+"/trigger") != "none" {
		t.Fatal("triggers not set to none")
	}
	if err := l.SetValues([]int{1, 0}); err != nil {
		t.Fatal(err)
	}
	if read(t, pwr+"/brightness") != "1" || read(t, act+"/brightness") != "0" {
		t.Fatalf("brightness pwr=%s act=%s", read(t, pwr+"/brightness"), read(t, act+"/brightness"))
	}
	if err := l.Close(); err != nil {
		t.Fatal(err)
	}
	if read(t, pwr+"/trigger") != "default-on" || read(t, act+"/trigger") != "mmc0" {
		t.Fatalf("triggers not restored: pwr=%s act=%s", read(t, pwr+"/trigger"), read(t, act+"/trigger"))
	}
}

func TestSysfsLEDsMissing(t *testing.T) {
	if _, err := openSysfsLEDs(t.TempDir(), "PWR", "ACT"); err == nil {
		t.Fatal("want an error with no LEDs")
	}
}
