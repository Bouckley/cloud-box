package pi

import (
	"sync"
	"time"

	"github.com/Bouckley/cloud-box/box/internal/hal"
)

// lines are the light's LEDs, logical values: 1 lights it. An RGB LED on
// GPIO is [red, green, blue] (gpio_linux.go handles active-low); the Pi 5's
// built-in LED is [red, green] (sysfs.go).
type lines interface {
	SetValues(values []int) error
	Close() error
}

// palette is the values each state shows. Busy and Fault blink (ADR 0017).
type palette map[hal.LightState][]int

// rgbColours: an RGB LED on GPIO.
var rgbColours = palette{
	hal.Off:        {0, 0, 0},
	hal.SafeSteady: {0, 1, 0},
	hal.BusyPulse:  {0, 0, 1},
	hal.Attention:  {1, 1, 0},
	hal.Fault:      {1, 0, 0},
}

// onboardColours: the Pi 5's built-in red and green LED, which has no blue,
// so busy is green blinking.
var onboardColours = palette{
	hal.Off:        {0, 0},
	hal.SafeSteady: {0, 1},
	hal.BusyPulse:  {0, 1},
	hal.Attention:  {1, 1},
	hal.Fault:      {1, 0},
}

func blinks(s hal.LightState) bool { return s == hal.BusyPulse || s == hal.Fault }

// light drives the status light. With no LED (lines nil) it only keeps the state.
type light struct {
	mu      sync.Mutex
	lines   lines
	colours palette
	state   hal.LightState
	lit     bool // in a blink, whether the colour is showing
	stop    chan struct{}
	done    chan struct{}
}

// newLight starts blinking on each tick (nil: no blinking, for no LED).
func newLight(l lines, colours palette, tick <-chan time.Time) *light {
	x := &light{lines: l, colours: colours, stop: make(chan struct{}), done: make(chan struct{})}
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
	return x.lines.SetValues(x.colours[s])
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
				v := x.colours[hal.Off]
				if x.lit {
					v = x.colours[x.state]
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
	_ = x.lines.SetValues(x.colours[hal.Off])
	return x.lines.Close()
}

// blinkEvery is how often a blinking light changes.
const blinkEvery = 500 * time.Millisecond
