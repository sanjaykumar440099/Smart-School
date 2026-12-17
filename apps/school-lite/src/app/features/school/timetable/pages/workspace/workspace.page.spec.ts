import { it, expect } from 'vitest';
import { routes } from '../../timetable.routes';
it('provides all nine timetable destinations without duplicates', () => {
  const paths = routes[0].children!.map((x) => x.path).filter(Boolean);
  expect(new Set(paths).size).toBe(9);
  expect(paths.length).toBe(9);
});
