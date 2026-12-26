import { mediaServer } from '../_shared/business-media-server.ts';
Deno.serve(mediaServer(false));
