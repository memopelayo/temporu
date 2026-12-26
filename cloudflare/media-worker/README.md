# Temporu media worker — candidate V33, NOT deployed

Only logo and storefront/local photo. No staff, owner or admin photos. The original stays on the device: browser canvas first, server re-encodes a second time, R2 receives only the bounded result. The 40 MiB/50 MP browser guard protects device memory; the 2 MiB server limit is for preprocessed payloads, not source images. Browser decoding of HEIC/HEIF depends on device support.

| kind | longest edge | final maximum |
| --- | ---: | ---: |
| logo | 384 px | 128,000 bytes |
| local | 1200 px | 300,000 bytes |

WebP still, no metadata or animation chunks; no upscaling; no background flattening of logos; reject unexpected RIFF chunks including profiles or malformed codec responses. Fail closed rather than save oversized data. Lossy normalization is not mathematically lossless. Visual quality/alpha/color and format compatibility must be verified on live QA. The client and worker fallbacks can gradually reduce quality and dimensions, never crop.

## Internal contract
- Only a trusted server gateway calls this service, with a random secret of at least 32 characters provisioned out of band; never use the Supabase service-role key here or expose secrets to the browser.
- PUT /internal/media/{business UUID}/{logo|local}/{version UUID}.webp with normalized image/jpeg, image/png or image/webp. The gateway generates the version and canonical path. An immutable conditional write returns 201 with key, dimensions, bytes, SHA-256 or 409 if the version exists. HEAD exact key verifies stored metadata on ambiguous success; it does not independently recalculate the digest of stored bytes.
- The worker is not the source of business authorization. Gateway must check active membership, role, plan, current business.brand permission, read-only status, upload quotas and version, before transformation; then recheck atomically when committing the active reference. Never let the gateway become an arbitrary proxy. V32 adds authenticated internal GET of exact keys, reachable exclusively through the service secret. V33 adds separately authenticated DELETE for the trusted maintenance job, disabled unless explicitly configured. No public routes or bucket listing.
- Retain previous active image until successful compare-and-swap. At most two active references; orphan/superseded versions may temporarily coexist until bounded reconciliation/cleanup, which must protect live references and unrelated tenants. V33 claims unconfirmed attempts after 48h; confirmed older versions require a seven-day retirement grace, archive evidence, and two newer confirmed versions. Both delete switches remain OFF; no schedule configured.
- Prevent public exposure of bucket and worker. Example Wrangler configuration intentionally has no route, no real bucket and no secrets. No deployment workflow. Future gateway must use protected HTTPS route, bounded requests and abuse limits. Public display should resolve only current published references under a separately reviewed route, not arbitrary R2 paths.
- V32 provides the candidate gateway, private schema migration and feature-gated logo/local picker. Existing Supabase logo behavior is unchanged while disabled; legacy object migration/retirement still must be reviewed before turning on. Separate media bucket from backups. Existing logos need deliberate migration/rollback, and backups must preserve active versions.

## QA
Run node --test tests/media-worker.test.mjs from repository root. The tests mock Images and R2; structural RIFF fixtures are not actual codec evidence. Verify official API against actual Wrangler and QA bindings before deploy; test actual transparent logo, photographed text, GPS EXIF, HEIC browser behavior, 10 MB originals, duplicate/concurrent writes, revoked permissions after upload, photo publication, quota, and real storage/cleanup. No paid Cloudflare services enabled by V31. Images transforms may count separately per quality/dimensions; confirm account plan and cap spend before activating. Local simulation is no-charge but low fidelity.

Official references:
- https://developers.cloudflare.com/images/optimization/binding/
- https://developers.cloudflare.com/images/pricing/
- https://developers.cloudflare.com/r2/api/workers/workers-api-reference/

## V33 activation and recovery checklist (QA only)
- Keep configuration flags off until a private R2 media bucket and Images binding exist and the actual codec is verified. No public bucket or automatic route. Use a protected HTTPS Worker route at the configured origin; browser never sees its URL or secret.
- Configure distinct random secrets: upload/serving MEDIA_INTERNAL_SECRET (Worker) and BUSINESS_MEDIA_INTERNAL_SECRET (Edge); maintenance MEDIA_GC_SECRET / BUSINESS_MEDIA_GC_SECRET; scheduler BUSINESS_MEDIA_SCHEDULE_SECRET only in Edge/scheduler. No service-role key in Workers. No secret committed or sent by chat. Upload requests now require a fresh timestamp from the gateway, capped at ten minutes, checked again before write.
- Set backend BUSINESS_MEDIA_ENABLED then client businessMediaEnabled only on QA configured against QA Supabase, after real upload/read/remove tests. Production config remains untouched. Confirm transparency, EXIF stripping, file sizes, permissions and concurrent changes. Keep legacy logos/rollback safe until migrated.
- Daily maintenance: Edge business-media-maintenance POST without query/body, scheduler Bearer secret; claims eight exact version keys; separate Worker MEDIA_GC_ENABLED and Edge BUSINESS_MEDIA_GC_ENABLED flags must both be set deliberately; no cron installed. A failed delete or ambiguous receipt stays pending until lease expiry. Validate orphan recovery with synthetic data first. Archived cleanup remains disabled by BUSINESS_MEDIA_ARCHIVED_GC_ENABLED absent/false until external backup runner verifies both encrypted copies and durable manifest/pins. Keep current and previous media. Final two images of a deleted business require explicit retention/privacy process, not automatic purge.
- Project upload cap 1,000 attempts per UTC month, 8/day/business, up to 3 transforms per attempt. This is a provisional spend guard, not a guarantee of Cloudflare free tier; account quotas can be shared with other projects, and reads/storage/other requests have separate costs. Check actual plan and limits before activation.
