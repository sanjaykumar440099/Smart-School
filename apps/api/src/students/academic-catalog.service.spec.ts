import { describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { AcademicCatalogService } from './academic-catalog.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { StudentsController } from './students.controller.js';

describe('school academic configuration', () => {
  it('keeps read and management permissions separate', () => {
    const handler = (key: keyof StudentsController) => {
      const descriptor = Object.getOwnPropertyDescriptor(
        StudentsController.prototype,
        key,
      );
      if (!descriptor || typeof descriptor.value !== 'function')
        throw new Error('Missing handler ' + key);
      return descriptor.value;
    };
    expect(
      Reflect.getMetadata(
        'smart-school:required-permissions',
        handler('classesForYear'),
      ),
    ).toEqual(['school:students:read']);
    for (const method of [
      handler('editClass'),
      handler('editSection'),
      handler('deleteClass'),
      handler('deleteSection'),
      handler('addGrade'),
      handler('addGroup'),
      handler('editYear'),
      handler('yearStatus'),
    ])
      expect(
        Reflect.getMetadata('smart-school:required-permissions', method),
      ).toEqual(['school:students:manage']);
  });
  it('rejects historical edits and capacity reductions before any write', async () => {
    const grade = {
      id: 'grade',
      name: 'Class 1',
      settings: [],
      sortOrder: 1,
      sections: [
        {
          id: 'section',
          name: 'A',
          settings: [],
          homerooms: [],
          _count: { enrollments: 5 },
        },
      ],
    };
    const tx = {
      $queryRaw: vi.fn(),
      academicYear: {
        findUnique: vi
          .fn()
          .mockResolvedValue({ endDate: new Date('2099-01-01') }),
      },
      schoolClass: { findMany: vi.fn().mockResolvedValue([grade]) },
      yearSection: { upsert: vi.fn() },
    };
    const client = {
      $transaction: (fn: (value: typeof tx) => unknown) => fn(tx),
    };
    const db = {
      withSchoolClient: vi.fn(
        (school: string, fn: (value: typeof client) => unknown) => fn(client),
      ),
    };
    const module = await Test.createTestingModule({
      providers: [
        {
          provide: AcademicCatalogService,
          useFactory: (manager: TenantDatabaseClientManager) =>
            new AcademicCatalogService(manager),
          inject: [TenantDatabaseClientManager],
        },
        { provide: TenantDatabaseClientManager, useValue: db },
      ],
    }).compile();
    const service = module.get(AcademicCatalogService);
    await expect(service.change('local', 'operator', 'year', 'grade', 'section')).rejects.toThrow('IN_USE');
    const attempt = () =>
      service.change('local', 'operator', 'year', 'grade', 'section', {
        name: 'A',
        capacity: 3,
        archived: false,
      });
    await expect(attempt()).rejects.toThrow('FULL_SECTION');
    tx.academicYear.findUnique.mockResolvedValue({
      endDate: new Date('2019-01-01'),
    });
    await expect(attempt()).rejects.toThrow('YEAR_LOCKED');
    expect(db.withSchoolClient).toHaveBeenCalledWith(
      'local',
      expect.any(Function),
    );
    expect(tx.yearSection.upsert).not.toHaveBeenCalled();
    await module.close();
  });
});
