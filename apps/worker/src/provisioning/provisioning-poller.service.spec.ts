import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProvisioningPollerService } from './provisioning-poller.service.js';

describe('ProvisioningPollerService', () => {
  afterEach(() => vi.useRealTimers());

  it('refreshes the heartbeat while a school database migration is still running', async () => {
    vi.useFakeTimers();
    let finishProvisioning!: () => void;
    const provision = vi.fn(() => new Promise<void>((resolve) => { finishProvisioning = resolve; }));
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const job = {
      id: 'job-1',
      attemptCount: 0,
      school: { id: 'school-1', databaseName: 'school_db', databaseSecretRef: 'local-secret://school/school-1' },
    };
    const prisma = {
      provisioningJob: {
        findFirst: vi.fn().mockResolvedValue(job),
        updateMany,
        update: vi.fn(),
      },
    };
    const poller = new ProvisioningPollerService(prisma as never, { provision } as never);

    const run = (poller as unknown as { runOne: () => Promise<void> }).runOne();
    for (let attempt = 0; attempt < 10 && !provision.mock.calls.length; attempt += 1) await Promise.resolve();
    expect(provision).toHaveBeenCalledOnce();
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'job-1', status: 'QUEUED' },
      data: expect.objectContaining({ status: 'RUNNING', heartbeatAt: expect.any(Date) }),
    }));

    await vi.advanceTimersByTimeAsync(30_000);
    expect(updateMany).toHaveBeenCalledTimes(2);
    expect(updateMany).toHaveBeenLastCalledWith(expect.objectContaining({
      where: { id: 'job-1', status: 'RUNNING' },
      data: { heartbeatAt: expect.any(Date) },
    }));

    finishProvisioning();
    await run;
  });

  it('clears the heartbeat when a failed attempt is queued for retry', async () => {
    const update = vi.fn().mockResolvedValue({});
    const prisma = {
      provisioningJob: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'job-2',
          attemptCount: 0,
          school: { id: 'school-2', databaseName: 'school_db_2', databaseSecretRef: 'local-secret://school/school-2' },
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update,
      },
    };
    const poller = new ProvisioningPollerService(prisma as never, {
      provision: vi.fn().mockRejectedValue(new Error('temporary database error')),
    } as never);

    await (poller as unknown as { runOne: () => Promise<void> }).runOne();

    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'job-2' },
      data: expect.objectContaining({ status: 'QUEUED', heartbeatAt: null }),
    }));
  });
});
