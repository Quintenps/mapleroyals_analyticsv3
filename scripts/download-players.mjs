import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const localConfigPath = fileURLToPath(new URL('../wrangler.local.toml', import.meta.url));
const wranglerPath = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));

const missing = [];
const config = readFileSync(fileURLToPath(new URL('../wrangler.toml', import.meta.url)), 'utf8').replace(/\$\{(\w+)\}/g, (_match, name) => {
	const value = process.env[name];
	if (!value) {
		missing.push(name);
	}
	return value ?? '';
});

if (missing.length > 0) {
	console.error(`Missing environment variable(s): ${[...new Set(missing)].join(', ')}. Set them in a .env file in the project root.`);
	process.exit(1);
}

writeFileSync(localConfigPath, config, 'utf8');
try {
	const result = spawnSync(
		process.execPath,
		[wranglerPath, 'd1', 'export', 'DB', '--remote', '--table', 'Players', '--output', 'players-export.sql', '-c', 'wrangler.local.toml'],
		{ cwd: root, stdio: 'inherit' },
	);
	process.exitCode = result.status ?? 1;
} finally {
	rmSync(localConfigPath, { force: true });
}
