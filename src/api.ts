import { z } from 'zod';

const ApiResponseSchema = z.object({
	players: z.number(),
	online: z.boolean(),
});

type ApiResponse = z.infer<typeof ApiResponseSchema>;
export default {
	async fetchApi(url: string): Promise<ApiResponse> {
		const response = await fetch(url);

		if (!response.ok) {
			throw new Error(`HTTP error! Status: ${response.status}`);
		}

		const data = await response.json();
		return await ApiResponseSchema.parseAsync(data);
	},
};
