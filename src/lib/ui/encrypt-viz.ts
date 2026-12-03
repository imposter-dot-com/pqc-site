// the step-by-step picture of one file encryption. Encrypt.svelte fills it in with the real bytes of that run,
// and EncryptViz.svelte plays it back one stage at a time.
export interface EncryptRun {
  fileName: string;
  bobX: Uint8Array;       // bob's x25519 public key
  ephPub: Uint8Array;     // alice's throwaway x25519 public key
  ssX: Uint8Array;        // secret 1 (x25519)
  bobMLen: number;        // size of bob's ml-kem public key
  ctM: Uint8Array;        // the ml-kem ciphertext
  ssM: Uint8Array;        // secret 2 (ml-kem)
  key: Uint8Array;        // the aes-256 file key
  plainHead: Uint8Array;  // the first bytes of the file
  cipherHead: Uint8Array; // the same bytes after aes-256-gcm
  tag: Uint8Array;        // the 16-byte gcm tag
  plainLen: number;
  blobLen: number;
  ms: number[];           // how long each of the four steps took
}

// the step-by-step picture of bob making his keys (KeysViz.svelte)
export interface KeysRun {
  pkX: Uint8Array;   // x25519 public key
  skXLen: number;    // size of the x25519 private key (its bytes are never shown)
  pkM: Uint8Array;   // ml-kem-768 public key
  skMLen: number;
  ms: [number, number]; // how long each key pair took: x25519, ml-kem
}
