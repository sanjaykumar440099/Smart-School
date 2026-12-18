import { describe, expect, it, vi } from 'vitest';
import { collections, renderable, validate, type Site } from './content.js';
import { WebsiteController } from './website.controller.js';

function draft(): Site {
  return {
    settings: { title: 'Test School', header: 'stored-header' },
    lists: Object.fromEntries(collections.map((key) => [key, []])),
  };
}

describe('Website transition', () => {
  it('filters unpublished content and orphaned links without mutating the draft', () => {
    const document = draft();
    document.lists.pages.push({
      id: 'private',
      title: 'Private',
      slug: 'private',
      active: '1',
      public: '0',
    });
    document.lists.menus.push({
      id: 'link',
      position: 'header',
      title: 'Link',
      page: 'private',
      active: '1',
      public: '1',
    });
    validate(document);
    const view = renderable(document);
    expect(view.lists.pages).toEqual([]);
    expect(view.lists.menus).toEqual([]);
    expect(document.lists.pages).toHaveLength(1);
    expect(view.settings.header).toBe('stored-header');
  });

  it('forbids layout changes but restores old content under the current presentation', async () => {
    const old = draft();
    old.settings.title = 'Old title';
    old.settings.header = 'old-header';
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const db = {
      website: {
        findUnique: vi
          .fn()
          .mockResolvedValue({
            draft: draft(),
            revision: 4,
            school: { domains: [] },
          }),
        updateMany,
      },
      websiteVersion: {
        findFirst: vi.fn().mockResolvedValue({ content: old }),
      },
      websiteAsset: { count: vi.fn().mockResolvedValue(0) },
      websiteEnquiry: { groupBy: vi.fn().mockResolvedValue([]) },
    };
    const controller = new WebsiteController(db as never);
    const req = {
      schoolUser: { schoolId: 'school', role: 'SCHOOL_ADMIN' },
    } as never;
    await expect(
      controller.save(req, { revision: 4, content: old }),
    ).rejects.toThrow('read-only');
    expect(updateMany).not.toHaveBeenCalled();
    await controller.restore(req, 'version', { revision: 4 });
    expect(updateMany.mock.calls[0][0].data.draft.settings).toEqual({
      title: 'Old title',
      header: 'stored-header',
    });
    expect(old.settings.header).toBe('old-header');
  });
});
