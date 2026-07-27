// Scrive js/config.js in modalità 'supabase' con le chiavi passate via env.
//   SUPABASE_URL, SUPABASE_ANON_KEY
// Usato dallo script attiva-online.ps1 (non serve lanciarlo a mano).
import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG = join(__dirname, '..', 'js', 'config.js');

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
if (!url || !anon) { console.error('Mancano SUPABASE_URL e/o SUPABASE_ANON_KEY'); process.exit(1); }

let src = readFileSync(CONFIG, 'utf8');
src = src.replace(/MODE:\s*'[^']*'/, "MODE: 'supabase'");
src = src.replace(/url:\s*'[^']*'/, `url: '${url}'`);
src = src.replace(/anonKey:\s*'[^']*'/, `anonKey: '${anon}'`);
writeFileSync(CONFIG, src);
console.log('✓ config.js aggiornato in modalità supabase.');
