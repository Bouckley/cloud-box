import { requireNativeModule } from 'expo';

// Cloud Box's own native module (ADR 0011). Task 6: HTTPS pinned to the box
// certificate. The module is loaded on first use, so Jest can import this
// file and pass a fake to pinnedFetch.

export type NativeRequest = {
  url: string;
  method: string;
  /** Header names in lower case. */
  headers: Record<string, string>;
  body?: Uint8Array;
  /** SHA-256 of the box certificate's DER, 64 lowercase hex. */
  certSha256: string;
  timeoutMs: number;
};

export type NativeResponse = {
  status: number;
  /** Header names in lower case. */
  headers: Record<string, string>;
  body: Uint8Array;
};

type CloudboxNative = {
  // The body is its own argument: Expo converts a Uint8Array to ByteArray
  // (Android) or Data (iOS) only as an argument, not nested in a record.
  request(r: Omit<NativeRequest, 'body'>, body: Uint8Array | null): Promise<NativeResponse>;
};

let mod: CloudboxNative | null = null;

/**
 * One HTTPS request that only completes if the server's leaf certificate
 * hashes to certSha256 (the host name is not checked: the box is reached by
 * IP or cloudbox.local). Any other certificate, or no answer, rejects.
 */
export function request(r: NativeRequest): Promise<NativeResponse> {
  mod ??= requireNativeModule<CloudboxNative>('CloudboxNative');
  const { body, ...rest } = r;
  return mod.request(rest, body ?? null);
}
