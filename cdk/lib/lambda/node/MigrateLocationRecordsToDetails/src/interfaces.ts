import type { Task, ScheduledTask } from "@platelet-app/types";

type MigrationFields =
    | "id"
    | "_version"
    | "_deleted"
    | "pickUpLocation"
    | "dropOffLocation"
    | "establishmentLocation";

// the fields shared by Task and ScheduledTask that are needed for the migration
export type MigratableItem =
    | Pick<Task, MigrationFields>
    | Pick<ScheduledTask, MigrationFields>;

export interface MigrationResult {
    tasksUpdated: number;
    scheduledTasksUpdated: number;
}
