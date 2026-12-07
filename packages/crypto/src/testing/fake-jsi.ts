// The JSI calls our react-native-libsodium patch installs, faked over
// libsodium-wrappers with the same contract as the C++: arguments and
// results are ArrayBuffers, a state is an ArrayBuffer of *_statebytes() that
// each call updates in place, and failures throw.
import sodium from 'libsodium-wrappers-sumo';

type State = unknown;
const states = new WeakMap<ArrayBuffer, State>();
const u8 = (b: ArrayBuffer) => new Uint8Array(b);
const out = (b: Uint8Array): ArrayBuffer => b.slice().buffer;

function stateOf(buf: unknown): State {
  if (!(buf instanceof ArrayBuffer) || !states.has(buf)) throw new Error('invalid state');
  return states.get(buf);
}

function newState(bytes: number, s: State): ArrayBuffer {
  const buf = new ArrayBuffer(bytes);
  states.set(buf, s);
  return buf;
}

function requireBuffer(name: string, v: unknown): ArrayBuffer {
  if (!(v instanceof ArrayBuffer)) throw new Error(`${name} must be an ArrayBuffer`);
  return v;
}

export async function installFakeJsi(): Promise<void> {
  await sodium.ready;
  const ss = 'crypto_secretstream_xchacha20poly1305';
  const g = globalThis as Record<string, unknown>;
  Object.assign(g, {
    [`jsi_${ss}_TAG_MESSAGE`]: sodium.crypto_secretstream_xchacha20poly1305_TAG_MESSAGE,
    [`jsi_${ss}_TAG_FINAL`]: sodium.crypto_secretstream_xchacha20poly1305_TAG_FINAL,
    [`jsi_${ss}_init_push`]: (key: unknown) => {
      const r = sodium.crypto_secretstream_xchacha20poly1305_init_push(
        u8(requireBuffer('key', key)),
      );
      return { state: newState(52, r.state), header: out(r.header) };
    },
    [`jsi_${ss}_push`]: (state: unknown, m: unknown, ad: unknown, tag: number) =>
      out(
        sodium.crypto_secretstream_xchacha20poly1305_push(
          stateOf(state) as never,
          u8(requireBuffer('message', m)),
          ad === null ? null : u8(requireBuffer('ad', ad)),
          tag,
        ),
      ),
    [`jsi_${ss}_init_pull`]: (header: unknown, key: unknown) =>
      newState(
        52,
        sodium.crypto_secretstream_xchacha20poly1305_init_pull(
          u8(requireBuffer('header', header)),
          u8(requireBuffer('key', key)),
        ),
      ),
    [`jsi_${ss}_pull`]: (state: unknown, c: unknown, ad: unknown) => {
      const r = sodium.crypto_secretstream_xchacha20poly1305_pull(
        stateOf(state) as never,
        u8(requireBuffer('ciphertext', c)),
        ad === null ? null : u8(requireBuffer('ad', ad)),
      );
      if (!r) throw new Error('jsi_crypto_secretstream_xchacha20poly1305_pull: failed');
      return { message: out(r.message), tag: r.tag };
    },
    jsi_crypto_hash_sha256: (m: unknown) =>
      out(sodium.crypto_hash_sha256(u8(requireBuffer('message', m)))),
    jsi_crypto_hash_sha256_init: () => newState(104, sodium.crypto_hash_sha256_init()),
    jsi_crypto_hash_sha256_update: (state: unknown, m: unknown) => {
      sodium.crypto_hash_sha256_update(stateOf(state) as never, u8(requireBuffer('message', m)));
    },
    jsi_crypto_hash_sha256_final: (state: unknown) =>
      out(sodium.crypto_hash_sha256_final(stateOf(state) as never)),
    jsi_crypto_generichash_init: (key: unknown, len: number) =>
      newState(
        384,
        sodium.crypto_generichash_init(key === null ? null : u8(requireBuffer('key', key)), len),
      ),
    jsi_crypto_generichash_update: (state: unknown, m: unknown) => {
      sodium.crypto_generichash_update(stateOf(state) as never, u8(requireBuffer('message', m)));
    },
    jsi_crypto_generichash_final: (state: unknown, len: number) =>
      out(sodium.crypto_generichash_final(stateOf(state) as never, len)),
  });
}
