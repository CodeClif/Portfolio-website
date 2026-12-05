import { passages } from '../data/notes.js';
export const GET = () => new Response(JSON.stringify(passages()), { headers: { 'content-type': 'application/json' } });
