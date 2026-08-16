export interface Sprint {
  id: string;
  name: string;
  /** ISO date. */
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

const SPRINT_LENGTH_DAYS = 14;
const SPRINT_COUNT = 4;

function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/**
 * JSONPlaceholder todos carry no sprint or date information, so the app defines
 * its own sprint calendar: four two-week sprints ending three days from now.
 * It is anchored to the current date so the dashboard and charts always look
 * "live", and it is computed once per session so every derived date is stable
 * for the lifetime of the page.
 */
function buildSprints(): Sprint[] {
  const today = new Date(`${toIsoDate(new Date())}T00:00:00.000Z`);
  const currentSprintEnd = addDays(today, 3);

  return Array.from({ length: SPRINT_COUNT }, (_, index) => {
    const offsetSprints = SPRINT_COUNT - 1 - index;
    const end = addDays(currentSprintEnd, -offsetSprints * SPRINT_LENGTH_DAYS);
    const start = addDays(end, -(SPRINT_LENGTH_DAYS - 1));

    return {
      id: `sprint-${index + 1}`,
      name: `Sprint ${index + 1}`,
      startDate: toIsoDate(start),
      endDate: toIsoDate(end),
      isCurrent: offsetSprints === 0,
    };
  });
}

export const SPRINTS: readonly Sprint[] = buildSprints();

export const CURRENT_SPRINT: Sprint = SPRINTS[SPRINTS.length - 1]!;

export function getSprint(sprintId: string): Sprint | undefined {
  return SPRINTS.find((sprint) => sprint.id === sprintId);
}

/** Maps an arbitrary date onto the sprint whose window contains it. */
export function sprintForDate(isoDate: string): Sprint | undefined {
  const date = isoDate.slice(0, 10);
  return SPRINTS.find((sprint) => date >= sprint.startDate && date <= sprint.endDate);
}

export { addDays, toIsoDate };
