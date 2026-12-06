import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const configPath = fileURLToPath(new URL('../wrangler.toml', import.meta.url));
const temporaryConfigPath = fileURLToPath(new URL(`../wrangler.production.${randomUUID()}.toml`, import.meta.url));
const wranglerPath = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));

const names = ['D1_DATABASE_NAME', 'D1_DATABASE_ID'];
const missing = names.filter((name) => !process.env[name]);
if (missing.length > 0) {
	console.error(`Missing environment variable(s): ${missing.join(', ')}. Set them in .env or the environment.`);
	process.exit(1);
}

let config = readFileSync(configPath, 'utf8');
for (const name of names) {
	const placeholder = '"${' + name + '}"';
	if (!config.includes(placeholder)) {
		throw new Error(`Missing ${name} placeholder in wrangler.toml.`);
	}
	config = config.replaceAll(placeholder, () => JSON.stringify(process.env[name]));
}

writeFileSync(temporaryConfigPath, config, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
try {
	const result = spawnSync(
		process.execPath,
		[wranglerPath, 'deploy', '--config', temporaryConfigPath, ...process.argv.slice(2)],
		{ cwd: root, stdio: 'inherit' },
	);
	if (result.error) {
		throw result.error;
	}
	process.exitCode = result.status ?? 1;
} finally {
	rmSync(temporaryConfigPath, { force: true });
}
