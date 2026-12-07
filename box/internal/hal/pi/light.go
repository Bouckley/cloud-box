package pi

import (
	"sync"
	"time"

	"github.com/Bouckley/cloud-box/box/internal/hal"
)

// lines are the LED's three GPIO lines (red, green, blue), logical values:
// 1 lights the colour, whatever the wiring (gpio.go handles active-low).
type lines interface {
	SetValues(values []int) error
	Close() error
}

// colours per state (ADR 0017). Busy and Fault blink.
var colours = map[hal.LightState][]int{
	hal.Off:        {0, 0, 0},
	hal.SafeSteady: {0, 1, 0},
	hal.BusyPulse:  {0, 0, 1},
	hal.Attention:  {1, 1, 0},
	hal.Fault:      {1, 0, 0},
}

func blinks(s hal.LightState) bool { return s == hal.BusyPulse || s == hal.Fault }

// light drives the RGB LED. With no LED (lines nil) it only keeps the state.
type light struct {
	mu    sync.Mutex
	lines lines
	state hal.LightState
	lit   bool // in a blink, whether the colour is showing
	stop  chan struct{}
	done  chan struct{}
}

// newLight starts blinking on each tick (nil: no blinking, for no LED).
func newLight(l lines, tick <-chan time.Time) *light {
	x := &light{lines: l, stop: make(chan struct{}), done: make(chan struct{})}
	if l == nil || tick == nil {
		close(x.done)
		return x
	}
	go x.blink(tick)
	return x
}

func (x *light) Set(s hal.LightState) error {
	x.mu.Lock()
	defer x.mu.Unlock()
	x.state, x.lit = s, true
	if x.lines == nil {
		return nil
	}
	return x.lines.SetValues(colours[s])
}

// State is the state last set.
func (x *light) State() hal.LightState {
	x.mu.Lock()
	defer x.mu.Unlock()
	return x.state
}

func (x *light) blink(tick <-chan time.Time) {
	defer close(x.done)
	for {
		select {
		case <-x.stop:
			return
		case <-tick:
			x.mu.Lock()
			if blinks(x.state) {
				x.lit = !x.lit
				v := colours[hal.Off]
				if x.lit {
					v = colours[x.state]
				}
				_ = x.lines.SetValues(v)
			}
			x.mu.Unlock()
		}
	}
}

// Close turns the LED off and releases its lines.
func (x *light) Close() error {
	select {
	case <-x.stop:
	default:
		close(x.stop)
	}
	<-x.done
	x.mu.Lock()
	defer x.mu.Unlock()
	if x.lines == nil {
		return nil
	}
	_ = x.lines.SetValues(colours[hal.Off])
	return x.lines.Close()
}

// blinkEvery is how often a blinking light changes.
const blinkEvery = 500 * time.Millisecond
