# ADR 0014: No simple mode on the phone

Date: 2026-11-07 · Status: Accepted. Supersedes the simple-mode parts of
doc 12, the M3 roadmap line and ADR 0011.

## Context

M3 planned a simple mode: Photos and Albums tabs only, body text at 20 pt
instead of 17, automatic backup on by default, turned on and off in Helper
settings behind the box password. It was built in M3 Task 15. The owner
tried it on their iPhone and said: "it removed the box and now i can't
turn it off. There is no difference, get rid of simple mode".

## Decision

The phone has one mode. Removed: the simple type scale, the mode setting,
the Simple mode switch on Box, Helper settings and its password gate
(`Unlocked.checkPassword` in core went with it), and journey 10's flow.
The Box tab always shows.

Kept from Task 15, because they serve every screen: the per-screen
accessibility test (`app/src/ui/a11y.test.tsx`: role, name and 48 pt on
every control), `eslint-plugin-react-native-a11y` in `make lint`, photos
excluded from Smart Invert, and the 48 pt minimums it found missing.

Larger text comes from iOS itself (Settings › Accessibility › Display &
Text Size › Larger Text), which every screen follows.

Automatic backup is off until chosen; the Auto backup screen after pairing
asks.

## Consequences

- Journey 10 ("Simple mode: every screen passes axe and works at 200% text
  size") becomes "every screen works at the largest iOS text size", checked
  by the a11y test and by hand on the iPhone.
- For the mom pilot (M6), setup is: pair, turn on automatic backup, set
  iOS Larger Text to her preference. If a reduced phone is wanted later,
  it comes back as a new decision, with a way off that is easy to find.
- A phone that had simple mode on keeps a stored `mode` value nothing reads.
