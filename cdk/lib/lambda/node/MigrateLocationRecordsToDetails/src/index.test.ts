import { jest, expect } from "@jest/globals";

jest.unstable_mockModule("@platelet-app/lambda", () => ({
    request: jest.fn(),
    errorCheck: jest.fn(),
}));

// must be imported before the handler
const lambda = await import("@platelet-app/lambda");
// import handler
const { handler } = await import("./index.js");

const mockRequest = jest.mocked(lambda.request);

function setupFetchStub(data: any): () => Promise<Response> {
    return function fetchStub(): Promise<Response> {
        return Promise.resolve({
            json: () => Promise.resolve({ data }),
        } as Response);
    };
}

const pickUpLocation = {
    name: "pick up",
    contact: { name: "contact name", telephoneNumber: "01234" },
    line1: "line1",
    postcode: "postcode",
    googleMapsPlaceId: "placeId",
};

const dropOffLocation = {
    name: "drop off",
    contact: null,
    line1: "line2",
    town: "town",
};

const mockTasks1 = [
    {
        id: "task1",
        _version: 1,
        pickUpLocation,
        dropOffLocation,
        establishmentLocation: null,
    },
    {
        id: "task2",
        _version: 3,
        pickUpLocation,
        dropOffLocation: null,
        establishmentLocation: null,
    },
];

const mockTasks2 = [
    {
        // deleted
        id: "task3",
        _version: 2,
        _deleted: true,
        pickUpLocation,
        dropOffLocation: null,
        establishmentLocation: null,
    },
    {
        id: "task4",
        _version: 2,
        pickUpLocation,
        dropOffLocation,
        establishmentLocation: pickUpLocation,
    },
];

const mockScheduledTasks = [
    {
        id: "scheduledTask1",
        _version: 5,
        pickUpLocation: null,
        dropOffLocation,
        establishmentLocation: null,
    },
];

describe("MigrateLocationRecordsToDetails", () => {
    beforeEach(() => {
        mockRequest.mockReset();
    });

    test("migrate tasks and scheduled tasks", async () => {
        mockRequest
            .mockImplementationOnce(
                setupFetchStub({
                    listTasks: { items: mockTasks1, nextToken: "token" },
                })
            )
            .mockImplementationOnce(
                setupFetchStub({
                    listTasks: { items: mockTasks2, nextToken: null },
                })
            )
            .mockImplementationOnce(setupFetchStub({}))
            .mockImplementationOnce(setupFetchStub({}))
            .mockImplementationOnce(setupFetchStub({}))
            .mockImplementationOnce(
                setupFetchStub({
                    listScheduledTasks: {
                        items: mockScheduledTasks,
                        nextToken: null,
                    },
                })
            )
            .mockImplementation(setupFetchStub({}));
        const result = await handler({});
        expect(result).toEqual({ tasksUpdated: 3, scheduledTasksUpdated: 1 });
        expect(mockRequest).toHaveBeenCalledTimes(7);
        expect(mockRequest.mock.calls[1]?.[0].variables).toEqual({
            limit: 1000,
            nextToken: "token",
        });
        expect(mockRequest.mock.calls[2]?.[0].variables).toEqual({
            input: {
                id: "task1",
                _version: 1,
                pickUpLocationDetails: pickUpLocation,
                dropOffLocationDetails: dropOffLocation,
                establishmentLocationDetails: null,
            },
        });
        expect(mockRequest.mock.calls[3]?.[0].variables).toEqual({
            input: {
                id: "task2",
                _version: 3,
                pickUpLocationDetails: pickUpLocation,
                dropOffLocationDetails: null,
                establishmentLocationDetails: null,
            },
        });
        expect(mockRequest.mock.calls[4]?.[0].variables).toEqual({
            input: {
                id: "task4",
                _version: 2,
                pickUpLocationDetails: pickUpLocation,
                dropOffLocationDetails: dropOffLocation,
                establishmentLocationDetails: pickUpLocation,
            },
        });
        expect(mockRequest.mock.calls[6]?.[0].variables).toEqual({
            input: {
                id: "scheduledTask1",
                _version: 5,
                pickUpLocationDetails: null,
                dropOffLocationDetails: dropOffLocation,
                establishmentLocationDetails: null,
            },
        });
        expect(mockRequest.mock.calls).toMatchSnapshot();
    });
});
