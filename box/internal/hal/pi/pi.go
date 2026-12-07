// Package pi is the Raspberry Pi 5 implementation of the HAL (docs/06,
// ADR 0017): drives are the role folders that are mount points, the power
// button is the Pi 5's own, the status light is an RGB LED on three GPIO
// lines, the clock is the system clock, and there are no modules (M9).
package pi

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"time"

	"github.com/Bouckley/cloud-box/box/internal/hal"
)

// Options configure the Pi's hardware.
type Options struct {
	MainDir, BackupDir, ExternalDir string
	// LED: nil for no status light.
	LED    *LEDOptions
	Logger *slog.Logger
}

// LEDOptions is the RGB LED's wiring.
type LEDOptions struct {
	Pins      [3]int
	ActiveLow bool
}

// ErrMainNotMounted: boxd will not write photos to the SD card.
var ErrMainNotMounted = errors.New("the main drive is not mounted")

// Pi is the Pi 5's hardware.
type Pi struct {
	drives  *drives
	light   *light
	button  *button
	closers []io.Closer
}

// New opens the Pi's hardware. The main drive must be mounted at MainDir.
// A missing power button or LED is logged, not fatal: the box still serves
// photos, and setup can't open until the button works.
func New(ctx context.Context, o Options) (*Pi, error) {
	if o.Logger == nil {
		o.Logger = slog.Default()
	}
	p := &Pi{drives: newDrives([]roleDir{
		{hal.RoleMain, o.MainDir}, {hal.RoleBackup, o.BackupDir}, {hal.RoleExternal, o.ExternalDir},
	})}
	if _, err := p.mainDrive(ctx); err != nil {
		return nil, err
	}

	var l lines
	if o.LED != nil {
		var err error
		if l, err = openLED(o.LED.Pins, o.LED.ActiveLow); err != nil {
			o.Logger.Warn("no status light", "err", err)
			l = nil
		}
	}
	var tick <-chan time.Time
	if l != nil {
		t := time.NewTicker(blinkEvery)
		p.closers = append(p.closers, closeFunc(func() error { t.Stop(); return nil }))
		tick = t.C
	}
	p.light = newLight(l, tick)

	b, f, err := openButton("/", time.Now)
	if err != nil {
		o.Logger.Warn("no power button: setup can't be opened", "err", err)
		b = &button{presses: make(chan hal.PressEvent)}
	} else {
		p.closers = append(p.closers, f)
	}
	p.button = b
	return p, nil
}

func (p *Pi) mainDrive(ctx context.Context) (hal.Drive, error) {
	list, err := p.drives.List(ctx)
	if err != nil {
		return hal.Drive{}, err
	}
	for _, d := range list {
		if d.Role == hal.RoleMain {
			return d, nil
		}
	}
	return hal.Drive{}, fmt.Errorf("%w at %s", ErrMainNotMounted, p.drives.roles[0].dir)
}

// HAL returns the Pi as a hal.HAL.
func (p *Pi) HAL() hal.HAL {
	return hal.HAL{Light: p.light, Button: p.button, Drives: p.drives, Modules: noModules{}, Clock: systemClock{}}
}

// Light is the light's current state.
func (p *Pi) Light() hal.LightState { return p.light.State() }

// Close turns the light off and releases the hardware.
func (p *Pi) Close() error {
	err := p.light.Close()
	for _, c := range p.closers {
		err = errors.Join(err, c.Close())
	}
	return err
}

type closeFunc func() error

func (f closeFunc) Close() error { return f() }

type noModules struct{}

func (noModules) Events() <-chan hal.ModuleEvent { return nil }

func (noModules) Verify(context.Context, int) (hal.ModuleIdentity, error) {
	return hal.ModuleIdentity{}, hal.ErrNoModule
}

type systemClock struct{}

func (systemClock) Now() time.Time { return time.Now() }
