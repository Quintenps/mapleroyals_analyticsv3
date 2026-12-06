const { spawnSync } = require('node:child_process');
const { readdirSync } = require('node:fs');
const path = require('node:path');
const { stripVTControlCharacters } = require('node:util');

const root = path.resolve(__dirname, '..');
const script = path.join(root, 'scripts', 'deploy-production.mjs');
const temporaryConfigs = () => readdirSync(root).filter((name) => /^wrangler\.production\..*\.toml$/.test(name));

test('production deploy requires both D1 values', () => {
	const env = { ...process.env };
	delete env.D1_DATABASE_NAME;
	delete env.D1_DATABASE_ID;
	const result = spawnSync(process.execPath, [script, '--dry-run'], { cwd: root, env, encoding: 'utf8' });

	expect(result.status).toBe(1);
	expect(result.stderr).toContain('D1_DATABASE_NAME, D1_DATABASE_ID');
});

test('production deploy substitutes D1 values and removes its temporary config', () => {
	const before = temporaryConfigs();
	const result = spawnSync(process.execPath, [script, '--dry-run'], {
		cwd: root,
		env: { ...process.env, D1_DATABASE_NAME: 'production-test', D1_DATABASE_ID: '00000000-0000-0000-0000-000000000000' },
		encoding: 'utf8',
	});

	expect(result.status).toBe(0);
	expect(stripVTControlCharacters(result.stdout)).toContain('env.DB (production-test)');
	expect(temporaryConfigs()).toEqual(before);
}, 30000);
