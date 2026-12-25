import { DpopProof, ManagedRelay } from "@t3tools/client-runtime/relay";
import { RelayWebClientId } from "@t3tools/contracts/relay";
import { computeDpopJwkThumbprint, DpopPublicJwk } from "@t3tools/shared/dpop";
import * as Digest from "effect/crypto/Digest";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Signature from "effect/crypto/Signature";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

interface StoredDpopKey {
  readonly privateKey: CryptoKey;
  readonly publicJwk: DpopPublicJwk;
  readonly thumbprint: string;
}

const DPOP_DB = "t3code:cloud-auth";
const DPOP_STORE = "keys";
const DPOP_KEY_ID = "relay-dpop-proof-key";
const decodeDpopPublicJwk = Schema.decodeUnknownEffect(DpopPublicJwk);

export const cryptoLayer = Layer.mergeAll(Digest.layerWebCrypto, Signature.layerWebCrypto).pipe(
  Layer.provideMerge(SecureRandom.layerWebCrypto),
);

function dpopErr(message: string, cause?: unknown): DpopProof.DpopProofError {
  return new DpopProof.DpopProofError({ message, cause });
}

function openDpopDb(): Effect.Effect<IDBDatabase, DpopProof.DpopProofError> {
  return Effect.callback<IDBDatabase, DpopProof.DpopProofError>((resume) => {
    const req = indexedDB.open(DPOP_DB, 1);
    req.addEventListener("error", () =>
      resume(Effect.fail(dpopErr("IndexedDB open failed", req.error))),
    );
    req.addEventListener("upgradeneeded", () => {
      if (!req.result.objectStoreNames.contains(DPOP_STORE)) {
        req.result.createObjectStore(DPOP_STORE);
      }
    });
    req.addEventListener("success", () => resume(Effect.succeed(req.result)));
  });
}

function readStoredKey(): Effect.Effect<StoredDpopKey | null, DpopProof.DpopProofError> {
  if (typeof indexedDB === "undefined") {
    return Effect.succeed(null);
  }
  return Effect.acquireUseRelease(
    openDpopDb(),
    (db) =>
      Effect.callback<StoredDpopKey | null, DpopProof.DpopProofError>((resume) => {
        const req = db.transaction(DPOP_STORE, "readonly").objectStore(DPOP_STORE).get(DPOP_KEY_ID);
        req.addEventListener("error", () =>
          resume(Effect.fail(dpopErr("Read DPoP key failed", req.error))),
        );
        req.addEventListener("success", () =>
          resume(Effect.succeed((req.result as StoredDpopKey | undefined) ?? null)),
        );
      }),
    (db) => Effect.sync(() => db.close()),
  );
}

function writeStoredKey(key: StoredDpopKey): Effect.Effect<void, DpopProof.DpopProofError> {
  if (typeof indexedDB === "undefined") {
    return Effect.void;
  }
  return Effect.acquireUseRelease(
    openDpopDb(),
    (db) =>
      Effect.callback<void, DpopProof.DpopProofError>((resume) => {
        const tx = db.transaction(DPOP_STORE, "readwrite");
        tx.addEventListener("error", () =>
          resume(Effect.fail(dpopErr("Write DPoP key failed", tx.error))),
        );
        tx.addEventListener("complete", () => resume(Effect.void));
        tx.objectStore(DPOP_STORE).put(key, DPOP_KEY_ID);
      }),
    (db) => Effect.sync(() => db.close()),
  );
}

const generateKey = Effect.gen(function* () {
  const pair = yield* Effect.tryPromise({
    try: () =>
      crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
        "sign",
        "verify",
      ]) as Promise<CryptoKeyPair>,
    catch: (cause) => dpopErr("Generate DPoP key failed", cause),
  });
  const privateJwk = yield* Effect.tryPromise({
    try: () => crypto.subtle.exportKey("jwk", pair.privateKey),
    catch: (cause) => dpopErr("Export DPoP private key failed", cause),
  });
  const publicJwkRaw = yield* Effect.tryPromise({
    try: () => crypto.subtle.exportKey("jwk", pair.publicKey),
    catch: (cause) => dpopErr("Export DPoP public key failed", cause),
  });
  const publicJwk = yield* decodeDpopPublicJwk(publicJwkRaw).pipe(
    Effect.mapError((cause) => dpopErr("Decode DPoP public JWK failed", cause)),
  );
  const privateKey = yield* Effect.tryPromise({
    try: () =>
      crypto.subtle.importKey("jwk", privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, [
        "sign",
      ]),
    catch: (cause) => dpopErr("Import DPoP private key failed", cause),
  });
  return {
    privateKey,
    publicJwk,
    thumbprint: computeDpopJwkThumbprint(publicJwk),
  } satisfies StoredDpopKey;
});

const loadOrCreateProofKey = Effect.gen(function* () {
  const signature = yield* Signature.Signature;
  const existing = yield* readStoredKey().pipe(Effect.orElseSucceed(() => null));
  const browserKey = existing ?? (yield* generateKey);
  if (existing === null) {
    yield* writeStoredKey(browserKey).pipe(Effect.ignore);
  }
  const privateKey = yield* Signature.privateKeyFromCryptoKey(
    Signature.ecdsaP256,
    browserKey.privateKey,
  ).pipe(
    Effect.mapError(
      (cause) =>
        new DpopProof.DpopProofError({
          message: "Could not load DPoP proof key.",
          cause,
        }),
    ),
  );
  return {
    publicJwk: browserKey.publicJwk,
    sign: (signingInput) =>
      signature.sign(privateKey, signingInput).pipe(
        Effect.mapError(
          (cause) =>
            new DpopProof.DpopProofError({
              message: "Could not sign DPoP proof.",
              cause,
            }),
        ),
      ),
  } satisfies DpopProof.DpopProofKey;
});

const dpopSignerLayer = DpopProof.layerSigner({
  keyStore: "indexed-db",
  loadOrCreateKey: loadOrCreateProofKey,
});

export function managedRelayLayer(relayUrl: string) {
  return ManagedRelay.layer({ relayUrl, clientId: RelayWebClientId }).pipe(
    Layer.provideMerge(dpopSignerLayer),
  );
}
