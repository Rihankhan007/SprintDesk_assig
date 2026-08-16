import { jsonPlaceholderClient } from '@/api/clients';
import { addDays, SPRINTS, toIsoDate } from './sprints';
import { PRIORITIES, type Assignee, type ColumnId, type Priority, type Task } from './types';

/** Shape returned by `GET /todos`. */
interface TodoDto {
  id: number;
  userId: number;
  title: string;
  completed: boolean;
}

/** Subset of `GET /users` that the board consumes. */
interface UserDto {
  id: number;
  name: string;
  email: string;
  company?: { bs?: string };
}

export const BOARD_TASK_LIMIT = 30;

/**
 * Deterministic hash. The upstream todos have no priority, assignee-role, due
 * date or estimate, so those fields are derived from the task id. Using a hash
 * rather than `Math.random()` means a reload produces the identical board,
 * which matters for analytics that must be reproducible and for tests.
 */
function hash(seed: number, salt: number): number {
  const value = Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function derivePriority(id: number): Priority {
  // Skewed towards medium/high so the priority chart is not uniformly flat.
  const roll = hash(id, 1);
  if (roll > 0.86) return 'urgent';
  if (roll > 0.55) return 'high';
  if (roll > 0.22) return 'medium';
  return 'low';
}

function deriveStoryPoints(id: number): number {
  const scale = [1, 2, 3, 5, 8];
  return scale[Math.floor(hash(id, 2) * scale.length)] ?? 3;
}

/** Spreads unfinished work across the three non-Done columns. */
function deriveColumn(todo: TodoDto): ColumnId {
  if (todo.completed) return 'done';

  const roll = hash(todo.id, 3);
  if (roll > 0.7) return 'review';
  if (roll > 0.35) return 'in_progress';
  return 'backlog';
}

/** Older ids land in earlier sprints so the velocity chart has a shape. */
function deriveSprintIndex(id: number): number {
  const spread = Math.min(SPRINTS.length - 1, Math.floor(((id - 1) / BOARD_TASK_LIMIT) * SPRINTS.length));
  return Math.max(0, spread);
}

function titleCase(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function mapTodoToTask(todo: TodoDto, assignees: Assignee[]): Task {
  const sprint = SPRINTS[deriveSprintIndex(todo.id)] ?? SPRINTS[SPRINTS.length - 1]!;
  const sprintStart = new Date(`${sprint.startDate}T00:00:00.000Z`);
  const columnId = deriveColumn(todo);

  const createdAt = addDays(sprintStart, Math.floor(hash(todo.id, 4) * 4));
  const dueDate = addDays(sprintStart, 4 + Math.floor(hash(todo.id, 5) * 9));
  const completedAt =
    columnId === 'done' ? addDays(sprintStart, 2 + Math.floor(hash(todo.id, 6) * 11)) : null;

  const assignee =
    assignees.length > 0 ? assignees[(todo.userId - 1) % assignees.length] ?? null : null;

  return {
    id: `task-${todo.id}`,
    reference: `SPD-${String(todo.id).padStart(3, '0')}`,
    title: titleCase(todo.title),
    description:
      'Imported from the team backlog. Add acceptance criteria and implementation notes here.',
    columnId,
    priority: derivePriority(todo.id),
    assigneeId: assignee?.id ?? null,
    dueDate: toIsoDate(dueDate),
    storyPoints: deriveStoryPoints(todo.id),
    sprintId: sprint.id,
    createdAt: createdAt.toISOString(),
    updatedAt: createdAt.toISOString(),
    completedAt: completedAt ? completedAt.toISOString() : null,
    comments: [],
    origin: 'api',
  };
}

function mapUserToAssignee(user: UserDto): Assignee {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.company?.bs ? titleCase(user.company.bs) : 'Engineer',
    // JSONPlaceholder has no avatars; DiceBear renders a deterministic one from
    // the name, so the same person always gets the same illustration.
    avatarUrl: `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(user.name)}`,
  };
}

export interface BoardSnapshot {
  tasks: Task[];
  assignees: Assignee[];
}

/**
 * Loads the sprint board: the first 30 todos plus the users they belong to.
 * Requested in parallel because the mapping needs both, and a serial waterfall
 * would double the time to first paint of the board.
 */
export async function fetchBoardSnapshot(signal?: AbortSignal): Promise<BoardSnapshot> {
  const [todos, users] = await Promise.all([
    jsonPlaceholderClient.get<TodoDto[]>('/todos', {
      searchParams: { _limit: BOARD_TASK_LIMIT },
      signal,
    }),
    jsonPlaceholderClient.get<UserDto[]>('/users', { signal }),
  ]);

  const assignees = users.map(mapUserToAssignee);

  return {
    tasks: todos.map((todo) => mapTodoToTask(todo, assignees)),
    assignees,
  };
}

export const PRIORITY_ORDER = PRIORITIES;
