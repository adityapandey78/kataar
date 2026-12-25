import type { DBOS } from '@dbos-inc/dbos-sdk';

/**
 * Starts the durable workflow engine (DBOS) once every module has registered its workflows, and stops it on shutdown.
 * On start, DBOS resumes any workflow this process left unfinished, from its last completed step.
 *
 * DBOS's tables are created by `db:migrate` as the schema owner; the API role only uses them.
 */
export type WorkflowSchedule = Parameters<typeof DBOS.applySchedules>[0][number];
