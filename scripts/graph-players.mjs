import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const root = fileURLToPath(new URL('../', import.meta.url));
const dumpPath = path.join(root, 'players-export.sql');
const dataDirectory = path.join(root, 'data');
const databasePath = path.join(dataDirectory, 'players.sqlite');
const graphPath = path.join(dataDirectory, 'players.svg');
const width = 1100;
const height = 560;
const margin = { top: 56, right: 36, bottom: 76, left: 80 };
const dayMs = 24 * 60 * 60 * 1000;

// Older rows store the flag as 'true'/'false' text, newer rows as 1/0.
function isOnline(value) {
	return value === 'true' || Number(value) === 1;
}

function escapeXml(value) {
	return String(value).replace(/[&<>"']/g, (character) => ({
		'&': '&amp;',
		'<': '&lt;',
		'>': '&gt;',
		'"': '&quot;',
		"'": '&apos;',
	})[character]);
}

function parseTimestamp(value) {
	const timestamp = String(value);
	const parsed = Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(timestamp) ? `${timestamp.replace(' ', 'T')}Z` : timestamp);
	if (Number.isNaN(parsed)) {
		throw new Error(`The Players table contains an invalid created_at timestamp: ${timestamp}`);
	}
	return parsed;
}

// Averages players per bucket; buckets are identified by the UTC start time returned from bucketStart.
function averageBy(rows, bucketStart) {
	const buckets = new Map();
	for (const row of rows) {
		const start = bucketStart(row.time);
		const bucket = buckets.get(start) ?? { start, sum: 0, count: 0 };
		bucket.sum += row.players;
		bucket.count += 1;
		buckets.set(start, bucket);
	}
	return [...buckets.values()].sort((a, b) => a.start - b.start).map((bucket) => ({ time: bucket.start, value: bucket.sum / bucket.count }));
}

const startOfDay = (time) => Math.floor(time / dayMs) * dayMs;
// 1970-01-01 was a Thursday, so shifting by 3 days aligns buckets to Mondays.
const startOfWeek = (time) => Math.floor((time - 3 * dayMs) / (7 * dayMs)) * 7 * dayMs + 3 * dayMs;
const formatDate = (time) => new Date(time).toISOString().slice(0, 10);

function createGraph(onlineRows) {
	const daily = averageBy(onlineRows, startOfDay);
	const weekly = averageBy(onlineRows, startOfWeek);
	const plotWidth = width - margin.left - margin.right;
	const plotHeight = height - margin.top - margin.bottom;
	const elements = [
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
		'<style>text{font-family:Arial,sans-serif;fill:#334155}.grid{stroke:#e2e8f0}.axis{stroke:#64748b}.daily{fill:none;stroke:#93c5fd;stroke-width:1}.weekly{fill:none;stroke:#1d4ed8;stroke-width:2.5}</style>',
		'<rect width="100%" height="100%" fill="white"/>',
		`<text x="${width / 2}" y="30" text-anchor="middle" font-size="20" font-weight="bold">MapleRoyals average players online</text>`,
	];

	if (daily.length === 0) {
		elements.push(`<text x="${width / 2}" y="${height / 2}" text-anchor="middle" font-size="16">No online player records available</text>`, '</svg>');
		return elements.join('\n');
	}

	let minimum = Infinity;
	let maximum = -Infinity;
	for (const point of daily) {
		minimum = Math.min(minimum, point.value);
		maximum = Math.max(maximum, point.value);
	}
	const padding = maximum === minimum ? Math.max(1, maximum * 0.05) : (maximum - minimum) * 0.08;
	const lowerBound = Math.max(0, minimum - padding);
	const upperBound = maximum + padding;
	const firstTime = daily[0].time;
	const timeSpan = daily.at(-1).time - firstTime;
	const x = (time) => margin.left + (timeSpan > 0 ? ((time - firstTime) / timeSpan) * plotWidth : plotWidth / 2);
	const y = (value) => margin.top + ((upperBound - value) / (upperBound - lowerBound)) * plotHeight;
	const line = (className, points) =>
		points.length > 1
			? `<path class="${className}" d="${points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${x(point.time).toFixed(1)} ${y(point.value).toFixed(1)}`).join(' ')}"/>`
			: `<circle cx="${x(points[0].time).toFixed(1)}" cy="${y(points[0].value).toFixed(1)}" r="3" fill="#1d4ed8"/>`;

	for (let tick = 0; tick <= 4; tick += 1) {
		const value = lowerBound + ((upperBound - lowerBound) * tick) / 4;
		elements.push(`<line class="grid" x1="${margin.left}" y1="${y(value)}" x2="${width - margin.right}" y2="${y(value)}"/>`);
		elements.push(`<text x="${margin.left - 12}" y="${y(value) + 5}" text-anchor="end" font-size="12">${Math.round(value)}</text>`);
	}

	elements.push(`<line class="axis" x1="${margin.left}" y1="${margin.top}" x2="${margin.left}" y2="${height - margin.bottom}"/>`);
	elements.push(`<line class="axis" x1="${margin.left}" y1="${height - margin.bottom}" x2="${width - margin.right}" y2="${height - margin.bottom}"/>`);
	elements.push(`<text x="20" y="${height / 2}" text-anchor="middle" font-size="14" transform="rotate(-90 20 ${height / 2})">Average players</text>`);
	elements.push(`<text x="${width / 2}" y="${height - 20}" text-anchor="middle" font-size="14">Date (UTC)</text>`);

	elements.push(line('daily', daily), line('weekly', weekly));
	for (const point of daily) {
		elements.push(`<circle cx="${x(point.time).toFixed(1)}" cy="${y(point.value).toFixed(1)}" r="4" fill="transparent"><title>${escapeXml(`${formatDate(point.time)}: ${Math.round(point.value)} average players`)}</title></circle>`);
	}

	const labelCount = Math.min(6, daily.length);
	for (let tick = 0; tick < labelCount; tick += 1) {
		const point = daily[labelCount === 1 ? 0 : Math.round((tick * (daily.length - 1)) / (labelCount - 1))];
		elements.push(`<text x="${x(point.time).toFixed(1)}" y="${height - margin.bottom + 22}" text-anchor="middle" font-size="11">${formatDate(point.time)}</text>`);
	}

	elements.push(`<line class="daily" x1="${margin.left + 10}" y1="${margin.top + 12}" x2="${margin.left + 40}" y2="${margin.top + 12}"/><text x="${margin.left + 46}" y="${margin.top + 16}" font-size="12">Daily average</text>`);
	elements.push(`<line class="weekly" x1="${margin.left + 150}" y1="${margin.top + 12}" x2="${margin.left + 180}" y2="${margin.top + 12}"/><text x="${margin.left + 186}" y="${margin.top + 16}" font-size="12">Weekly average</text>`);
	elements.push('</svg>');
	return elements.join('\n');
}

mkdirSync(dataDirectory, { recursive: true });

// Importing in memory is far faster than a file-backed database for the dump's one-INSERT-per-row format.
const database = new DatabaseSync(':memory:');
try {
	database.exec(readFileSync(dumpPath, 'utf8'));
	const rows = database.prepare('SELECT players, server_online, created_at FROM Players ORDER BY datetime(created_at), id').all();
	const onlineRows = rows
		.filter((row) => isOnline(row.server_online))
		.map((row) => ({ time: parseTimestamp(row.created_at), players: Number(row.players) }));

	rmSync(databasePath, { force: true });
	database.exec(`VACUUM INTO '${databasePath.replaceAll("'", "''")}'`);
	writeFileSync(graphPath, createGraph(onlineRows), 'utf8');

	console.log(`Imported ${rows.length} player records into ${path.relative(root, databasePath)} (${onlineRows.length} online).`);
	console.log(`Generated ${path.relative(root, graphPath)}.`);
} finally {
	database.close();
}
