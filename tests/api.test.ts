
import { z } from 'zod';
import api from '../src/api';

declare const global: any;
(global.fetch as jest.Mock) = jest.fn();

describe('fetchApi', () => {
	const validResponse = {
		players: 100,
		online: true,
	};

	afterEach(() => {
		jest.resetAllMocks();
	});

	it('should return parsed data when the response is valid', async () => {
		(fetch as jest.Mock).mockResolvedValue({
			ok: true,
			json: jest.fn().mockResolvedValue(validResponse),
		});

		const result = await api.fetchApi('http://example.com');
		expect(result).toEqual(validResponse);
	});

	it('should throw an error when the response status is not ok', async () => {
		(fetch as jest.Mock).mockResolvedValue({
			ok: false,
			status: 404,
		});

		await expect(api.fetchApi('http://example.com')).rejects.toThrow(
			'HTTP error! Status: 404'
		);
	});

	it('should throw an error when the response data is invalid', async () => {
		const invalidResponse = {
			players: 'invalid',
			online: true,
		};

		(fetch as jest.Mock).mockResolvedValue({
			ok: true,
			json: jest.fn().mockResolvedValue(invalidResponse),
		});

		await expect(api.fetchApi('http://example.com')).rejects.toThrow(z.ZodError);
	});

	it('should throw an error when fetch fails', async () => {
		(fetch as jest.Mock).mockRejectedValue(new Error('Network error'));

		await expect(api.fetchApi('http://example.com')).rejects.toThrow(
			'Network error'
		);
	});
});
