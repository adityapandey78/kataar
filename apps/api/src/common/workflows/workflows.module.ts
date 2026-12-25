import { DBOS } from '@dbos-inc/dbos-sdk';
import {
  Global,
  Inject,
  Injectable,
  Module,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { ENVIRONMENT } from '@/common/constants/environment.js';
import { ENV, type Env } from '@/config/env.js';

/**
 * Starts the durable workflow engine (DBOS) once every module has registered its workflows, and stops it on shutdown.
 * On start, DBOS resumes any workflow this process left unfinished, from its last completed step.
 *
 * DBOS's tables are created by `db:migrate` as the schema owner; the API role only uses them.
 */
type WorkflowSchedule = Parameters<typeof DBOS.applySchedules>[0][number];

@Injectable()
export class WorkflowRuntime implements OnApplicationBootstrap, OnApplicationShutdown {
  private launchedHere = false;
  private readonly schedules: WorkflowSchedule[] = [];

  constructor(@Inject(ENV) private readonly env: Env) {}

  async onApplicationBootstrap(): Promise<void> {
    if (DBOS.isInitialized()) {
      return;
    }
    DBOS.setConfig({
      name: 'kataar',
      systemDatabaseUrl: this.env.DATABASE_URL,
      systemDatabaseSchemaName: this.env.DBOS_SCHEMA,
      runMigrations: false,
      // Unfinished workflows resume only on the same version. Bump it when a workflow's steps change order.
      applicationVersion: '1',
      logLevel: this.env.NODE_ENV === ENVIRONMENT.TEST ? 'error' : 'info',
    });
    // On start, DBOS re-queues the unfinished workflows of this process's executor id (DBOS__VMID, default "local"),
    // and any process of this application and version may run them.
    // ponytail: an instance that dies and never comes back leaves its work queued for nobody; give each instance its
    // own DBOS__VMID and recover dead ids (DBOS Conductor, or recoverPendingWorkflows) before running more than one.
    await DBOS.launch();
    this.launchedHere = true;
    // Stored in the database: every instance applies the same list, and each run happens once.
    await DBOS.applySchedules(this.schedules);
  }

  /** Runs a registered workflow on a cron schedule once the engine starts. Call it from a constructor. */
  schedule(schedule: WorkflowSchedule): void {
    this.schedules.push(schedule);
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.launchedHere) {
      await DBOS.shutdown();
    }
  }
}

@Global()
@Module({ providers: [WorkflowRuntime], exports: [WorkflowRuntime] })
export class WorkflowsModule {}
