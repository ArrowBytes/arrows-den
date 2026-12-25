import { config, z } from 'zod';

// Zod can compile validators with `new Function`, which our content security policy rightly forbids.
config({ jitless: true });
export { z };
