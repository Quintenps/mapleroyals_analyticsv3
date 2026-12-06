import handler from '../src/index';
import api from '../src/api';

jest.mock('../src/api.ts', () => ({
	__esModule: true,
	default: {
		fetchApi: jest.fn(),
	},
}));

describe('scheduled', () => {
	const mockBind = jest.fn().mockReturnThis();
	const mockRun = jest.fn();

	const envMock = {
		DB: {
			prepare: jest.fn(() => ({
				bind: mockBind,
				run: mockRun,
			})),
		},
	};

	const controllerMock = {} as ScheduledController;
	const ctxMock = {
		waitUntil: jest.fn(),
	} as unknown as ExecutionContext;

	beforeEach(() => {
		jest.clearAllMocks();
	});

	it('should fetch API data and insert it into the database', async () => {
		(api.fetchApi as jest.Mock).mockResolvedValue({
			players: 150,
			online: true,
		});

		const consoleLogSpy = jest.spyOn(console, 'log').mockImplementation();

		await handler.scheduled(controllerMock, envMock as unknown as Env, ctxMock);

		expect(api.fetchApi).toHaveBeenCalledWith('https://royals.ms/api/v1/get_status');

		expect(consoleLogSpy).toHaveBeenCalledWith('Fetched api - Players: 150, Online: true');

		expect(envMock.DB.prepare).toHaveBeenCalledWith('INSERT INTO Players (players, server_online) VALUES (?1, ?2)');
		expect(mockBind).toHaveBeenCalledWith(150, true);
		expect(mockRun).toHaveBeenCalled();
	});

	it('should propagate errors from fetchApi', async () => {
		(api.fetchApi as jest.Mock).mockRejectedValue(new Error('API Error'));

		await expect(handler.scheduled(controllerMock, envMock as unknown as Env, ctxMock)).rejects.toThrow('API Error');

		expect(envMock.DB.prepare).not.toHaveBeenCalled();
	});

	it('should propagate errors from the database', async () => {
		(api.fetchApi as jest.Mock).mockResolvedValue({
			players: 150,
			online: true,
		});

		mockRun.mockRejectedValue(new Error('Database Error'));

		await expect(handler.scheduled(controllerMock, envMock as unknown as Env, ctxMock)).rejects.toThrow('Database Error');

		expect(envMock.DB.prepare).toHaveBeenCalledWith('INSERT INTO Players (players, server_online) VALUES (?1, ?2)');
		expect(mockBind).toHaveBeenCalledWith(150, true);
	});
});
