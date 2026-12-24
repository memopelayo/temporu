# Temporu media worker — candidate V31, NOT deployed

Only logo and storefront/local photo. No staff, owner or admin photos. The original stays on the device: browser canvas first, server re-encodes a second time, R2 receives only the bounded result. The 40 MiB/50 MP browser guard protects device memory; the 2 MiB server limit is for preprocessed payloads, not source images. Browser decoding of HEIC/HEIF depends on device support.

| kind | longest edge | final maximum |
| --- | ---: | ---: |
| logo | 384 px | 128,000 bytes |
| local | 1200 px | 300,000 bytes |

WebP still, no metadata or animation chunks; no upscaling; no background flattening of logos; reject unexpected RIFF chunks including profiles or malformed codec responses. Fail closed rather than save oversized data. Lossy normalization is not mathematically lossless. Visual quality/alpha/color and format compatibility must be verified on live QA. The client and worker fallbacks can gradually reduce quality and dimensions, never crop.

## Internal contract
- Only a trusted server gateway calls this service, with a random secret of at least 32 characters provisioned out of band; never use the Supabase service-role key here or expose secrets to the browser.
- PUT /internal/media/{business UUID}/{logo|local}/{version UUID}.webp with normalized image/jpeg, image/png or image/webp. The gateway generates the version and canonical path. An immutable conditional write returns 201 with key, dimensions, bytes, SHA-256 or 409 if the version exists. HEAD exact key verifies stored metadata on ambiguous success; it does not independently recalculate the digest of stored bytes.
- The worker is not the source of business authorization. Gateway must check active membership, role, plan, current business.brand permission, read-only status, upload quotas and version, before transformation; then recheck atomically when committing the active reference. Never let the gateway become an arbitrary proxy. V32 adds authenticated internal GET of exact keys, reachable exclusively through the service secret. No DELETE, public routes or bucket listing here.
- Retain previous active image until successful compare-and-swap. At most two active references; orphan/superseded versions may temporarily coexist until bounded reconciliation/cleanup, which must protect live references and unrelated tenants. No automatic deletion yet.
- Prevent public exposure of bucket and worker. Example Wrangler configuration intentionally has no route, no real bucket and no secrets. No deployment workflow. Future gateway must use protected HTTPS route, bounded requests and abuse limits. Public display should resolve only current published references under a separately reviewed route, not arbitrary R2 paths.
- V32 provides the candidate gateway, private schema migration and feature-gated logo/local picker. Existing Supabase logo behavior is unchanged while disabled; legacy object migration/retirement still must be reviewed before turning on. Separate media bucket from backups. Existing logos need deliberate migration/rollback, and backups must preserve active versions.

## QA
Run node --test tests/media-worker.test.mjs from repository root. The tests mock Images and R2; structural RIFF fixtures are not actual codec evidence. Verify official API against actual Wrangler and QA bindings before deploy; test actual transparent logo, photographed text, GPS EXIF, HEIC browser behavior, 10 MB originals, duplicate/concurrent writes, revoked permissions after upload, photo publication, quota, and real storage/cleanup. No paid Cloudflare services enabled by V31. Images transforms may count separately per quality/dimensions; confirm account plan and cap spend before activating. Local simulation is no-charge but low fidelity.

Official references:
- https://developers.cloudflare.com/images/optimization/binding/
- https://developers.cloudflare.com/images/pricing/
- https://developers.cloudflare.com/r2/api/workers/workers-api-reference/
