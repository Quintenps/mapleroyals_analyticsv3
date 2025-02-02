import api from './api';

export default {
	async scheduled(_controller: ScheduledController, env: Env, _ctx: ExecutionContext) {
		const url = 'https://royals.ms/api/v1/get_status';

		const apiResult = await api.fetchApi(url);
		console.log(`Fetched api - Players: ${apiResult.players}, Online: ${apiResult.online}`);

		await env.DB.prepare('INSERT INTO Players (players, server_online) VALUES (?1, ?2)').bind(apiResult.players, apiResult.online).run();
	},
} satisfies ExportedHandler<Env>;
