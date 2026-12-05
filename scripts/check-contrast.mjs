// Jalankan uji kontras tema (WCAG AA) lewat vitest.
import { spawnSync } from 'node:child_process';
const r = spawnSync('npx', ['vitest', 'run', 'src/themes/contrast.test.ts'], { stdio: 'inherit', shell: true });
process.exit(r.status ?? 1);
