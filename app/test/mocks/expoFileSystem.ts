// expo-file-system's File over an in-memory map of uri → bytes. The app's
// own container is file:///app/ (cache and tmp inside it); anything else,
// such as a Photos library file, lives outside it.

export const mockFiles = new Map<string, Uint8Array>();

export const CONTAINER = 'file:///app/';

export class File {
  readonly uri: string;
  constructor(...uris: (string | { uri: string })[]) {
    this.uri = uris
      .map((u) => (typeof u === 'string' ? u : u.uri))
      .reduce((a, b) => `${a.replace(/\/+$/, '')}/${b.replace(/^\/+/, '')}`);
  }
  get name() {
    return this.uri.slice(this.uri.lastIndexOf('/') + 1);
  }
  get exists() {
    return mockFiles.has(this.uri);
  }
  get size() {
    return this.data().length;
  }
  private data() {
    const d = mockFiles.get(this.uri);
    if (!d) throw new Error(`no such file: ${this.uri}`);
    return d;
  }
  async bytes() {
    return this.data().slice();
  }
  create() {
    if (mockFiles.has(this.uri)) throw new Error(`already there: ${this.uri}`);
    mockFiles.set(this.uri, new Uint8Array());
  }
  async write(bytes: Uint8Array) {
    mockFiles.set(this.uri, bytes.slice());
  }
  delete() {
    this.data();
    mockFiles.delete(this.uri);
  }
  open() {
    const data = this.data();
    let closed = false;
    const handle = {
      offset: 0 as number | null,
      size: data.length as number | null,
      async readBytes(n: number) {
        if (closed) throw new Error('closed');
        const at = handle.offset ?? 0;
        const out = data.slice(at, at + n);
        handle.offset = at + out.length;
        return out;
      },
      close() {
        closed = true;
        mockOpenHandles.delete(handle);
      },
    };
    mockOpenHandles.add(handle);
    return handle;
  }
}

/** Handles opened and not yet closed. */
export const mockOpenHandles = new Set<object>();

export const Paths = {
  cache: { uri: `${CONTAINER}Library/Caches/` },
  document: { uri: `${CONTAINER}Documents/` },
};

/** A directory is the files under its uri; deleting it deletes them. */
export class Directory {
  readonly uri: string;
  constructor(...uris: (string | { uri: string })[]) {
    const joined = uris
      .map((u) => (typeof u === 'string' ? u : u.uri))
      .reduce((a, b) => `${a.replace(/\/+$/, '')}/${b.replace(/^\/+/, '')}`);
    this.uri = joined.endsWith('/') ? joined : `${joined}/`;
  }
  get exists() {
    return [...mockFiles.keys()].some((k) => k.startsWith(this.uri));
  }
  delete() {
    for (const k of [...mockFiles.keys()]) if (k.startsWith(this.uri)) mockFiles.delete(k);
  }
  /** Files directly inside (no subdirectories in this mock). */
  list() {
    return [...mockFiles.keys()]
      .filter((k) => k.startsWith(this.uri) && !k.slice(this.uri.length).includes('/'))
      .map((k) => new File(k));
  }
}
