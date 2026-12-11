import { request, errorCheck } from "@platelet-app/lambda";
import pAll from "p-all";
import type { Location, LocationDetailInput } from "@platelet-app/types";
import type { MigratableItem, MigrationResult } from "./interfaces.js";
import { mutations } from "@platelet-app/graphql";
import { listTasks, listScheduledTasks } from "./queries.js";

// the generated mutations return every field
// so that DataStore clients get the whole record from the subscription
const { updateTask, updateScheduledTask } = mutations;

const GRAPHQL_ENDPOINT = process.env.GRAPHQL_ENDPOINT;

// keep in sync with locationModelToLocationDetail in @platelet-app/core
const locationDetailFields = [
    "name",
    "contact",
    "ward",
    "line1",
    "line2",
    "line3",
    "town",
    "county",
    "state",
    "country",
    "postcode",
    "what3words",
    "googleMapsPlaceId",
] as const;

// only keep the fields that are part of the LocationDetail input
const locationToLocationDetail = (
    location?: Location | null
): LocationDetailInput | null => {
    if (!location) return null;
    return Object.fromEntries(
        locationDetailFields
            .filter((field) => field in location)
            .map((field) => [field, location[field]])
    );
};

const listAll = async (
    query: string,
    queryName: "listTasks" | "listScheduledTasks",
    endpoint: string
): Promise<MigratableItem[]> => {
    const items: MigratableItem[] = [];
    let nextToken = null;
    do {
        const variables = {
            limit: 1000,
            nextToken,
        };
        const response = await request({ query, variables }, endpoint);
        const body = await response.json();
        errorCheck(body);
        if (body?.data?.[queryName]) {
            items.push(...body.data[queryName].items);
            nextToken = body.data[queryName].nextToken;
        } else {
            nextToken = null;
        }
    } while (nextToken);
    return items;
};

const migrateItems = async (
    items: MigratableItem[],
    mutation: string,
    endpoint: string
): Promise<number> => {
    // details are dual-written with the linked location
    // so they can be overwritten without losing anything
    const toUpdate = items.filter((item) => item && !item._deleted);
    await pAll(
        toUpdate.map((item) => async () => {
            const variables = {
                input: {
                    id: item.id,
                    _version: item._version,
                    pickUpLocationDetails: locationToLocationDetail(
                        item.pickUpLocation
                    ),
                    dropOffLocationDetails: locationToLocationDetail(
                        item.dropOffLocation
                    ),
                    establishmentLocationDetails: locationToLocationDetail(
                        item.establishmentLocation
                    ),
                },
            };
            const response = await request(
                { query: mutation, variables },
                endpoint
            );
            const body = await response.json();
            errorCheck(body);
        }),
        { concurrency: 10 }
    );
    return toUpdate.length;
};

export const handler = async (event: unknown): Promise<MigrationResult> => {
    console.log("migrate location records to details", event);
    if (!GRAPHQL_ENDPOINT) {
        throw new Error("Missing env variables");
    }
    const tasks = await listAll(listTasks, "listTasks", GRAPHQL_ENDPOINT);
    console.log(`Found ${tasks.length} tasks`);
    const tasksUpdated = await migrateItems(
        tasks,
        updateTask,
        GRAPHQL_ENDPOINT
    );
    console.log(`Updated ${tasksUpdated} tasks`);

    const scheduledTasks = await listAll(
        listScheduledTasks,
        "listScheduledTasks",
        GRAPHQL_ENDPOINT
    );
    console.log(`Found ${scheduledTasks.length} scheduled tasks`);
    const scheduledTasksUpdated = await migrateItems(
        scheduledTasks,
        updateScheduledTask,
        GRAPHQL_ENDPOINT
    );
    console.log(`Updated ${scheduledTasksUpdated} scheduled tasks`);

    return { tasksUpdated, scheduledTasksUpdated };
};
