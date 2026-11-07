import type { ItemView } from '@cloudbox/core';
import { useCallback, useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, radius, space, target } from '@/theme/tokens';
import { useType } from '@/theme/mode';

/** Which photos are chosen while selecting; null when not selecting. */
export function useSelection() {
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  const toggle = useCallback(
    (item: ItemView) =>
      setSelected((s) => {
        const next = new Set(s);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      }),
    [],
  );
  return {
    selected,
    start: () => setSelected(new Set()),
    stop: () => setSelected(null),
    toggle,
  };
}

export type BarAction = {
  label: string;
  icon: (stroke: string) => ReactElement;
  /** Gets the chosen photos, in timeline order; selecting then ends. */
  onPress: (items: ItemView[]) => void;
};

const countLine = (n: number) =>
  n === 0 ? 'Choose photos' : n === 1 ? '1 selected' : `${n.toLocaleString()} selected`;

/** The bar under a timeline while selecting: how many, what to do with them, Cancel. */
export function SelectBar({
  items,
  selected,
  actions,
  onDone,
}: {
  /** The timeline's photos, in order. */
  items: ItemView[];
  selected: ReadonlySet<string>;
  actions: BarAction[];
  /** Ends selecting (Cancel, or after an action). */
  onDone: () => void;
}) {
  const t = useType();
  const none = selected.size === 0;
  return (
    <View style={styles.bar} accessibilityLabel="Selection">
      <Text accessibilityLiveRegion="polite" style={[styles.count, { fontSize: t.body }]}>
        {countLine(selected.size)}
      </Text>
      <View style={styles.actions}>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            accessibilityState={{ disabled: none }}
            disabled={none}
            onPress={() => {
              a.onPress(items.filter((i) => selected.has(i.id)));
              onDone();
            }}
            style={({ pressed }) => [styles.button, pressed && styles.pressed, none && styles.off]}
          >
            {a.icon(color.ink)}
            <Text style={[styles.text, { fontSize: t.body }]}>{a.label}</Text>
          </Pressable>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          onPress={onDone}
          style={({ pressed }) => [styles.button, styles.cancel, pressed && styles.pressed]}
        >
          <Text style={[styles.text, { fontSize: t.body }]}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: color.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.lineStrong,
    paddingHorizontal: space[4],
    paddingTop: space[3],
    paddingBottom: space[6],
    gap: space[3],
  },
  count: { color: color.ink, fontWeight: '600', textAlign: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  button: {
    flexGrow: 1,
    minHeight: target,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.lineStrong,
    backgroundColor: color.surface,
  },
  cancel: { borderColor: 'transparent' },
  text: { color: color.ink, fontWeight: '600' },
  pressed: { opacity: 0.6 },
  off: { opacity: 0.55 },
});
