import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockApi } from '@/test/apiMocks';
import { renderWithProviders } from '@/test/renderWithProviders';
import BoardPage from './BoardPage';
import { useBoardStore } from './store';

/**
 * Behaviour-level coverage of the board's non-drag interactions: creating,
 * editing, commenting on and deleting a task, plus filtering. Drag-and-drop
 * itself is exercised at the store level (`store.test.ts`), because dnd-kit's
 * pointer sequences depend on layout that jsdom does not compute.
 */

const TODOS = [
  { id: 1, userId: 1, title: 'wire up billing export', completed: false },
  { id: 2, userId: 1, title: 'fix flaky checkout test', completed: true },
  { id: 3, userId: 2, title: 'upgrade design tokens', completed: false },
];

async function renderBoard() {
  const view = renderWithProviders(<BoardPage />, { route: '/board', withToasts: true });
  // Wait for the fetched todos to be hydrated into the store.
  await screen.findByRole('heading', { name: 'Backlog' });
  return view;
}

describe('BoardPage', () => {
  beforeEach(() => {
    useBoardStore.getState().reset();
    localStorage.clear();
    mockApi({ todos: TODOS });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders the four sprint columns with live counts', async () => {
    await renderBoard();

    for (const columnName of ['Backlog', 'In Progress', 'Review', 'Done']) {
      expect(screen.getByRole('heading', { name: columnName })).toBeInTheDocument();
    }

    // The completed todo is placed in Done by the API mapping.
    const done = screen.getByRole('region', { name: 'Done' });
    expect(within(done).getByText(/fix flaky checkout test/i)).toBeInTheDocument();
  });

  it('creates a task from the toolbar and shows it on the board', async () => {
    const user = userEvent.setup();
    await renderBoard();

    await user.click(screen.getByRole('button', { name: /new task/i }));

    const dialog = screen.getByRole('dialog', { name: /new task/i });
    await user.type(within(dialog).getByLabelText(/^title/i), 'Add rate limiting to the API');
    await user.click(within(dialog).getByRole('button', { name: /create task/i }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByText('Add rate limiting to the API')).toBeInTheDocument();
    expect(await screen.findByText(/task created/i)).toBeInTheDocument();
  });

  it('rejects a task with too short a title without closing the dialog', async () => {
    const user = userEvent.setup();
    await renderBoard();

    await user.click(screen.getByRole('button', { name: /new task/i }));
    const dialog = screen.getByRole('dialog', { name: /new task/i });

    await user.type(within(dialog).getByLabelText(/^title/i), 'ab');
    await user.click(within(dialog).getByRole('button', { name: /create task/i }));

    expect(within(dialog).getByText(/at least 3 characters/i)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: /new task/i })).toBeInTheDocument();
  });

  it('opens a task in the drawer, saves an edit and adds a comment', async () => {
    const user = userEvent.setup();
    await renderBoard();

    // Exact name: the card also has a "Reorder SPD-001…" drag handle.
    await user.click(screen.getByRole('button', { name: 'Wire up billing export' }));

    const drawer = await screen.findByRole('dialog', { name: /wire up billing export/i });
    const titleField = within(drawer).getByLabelText(/^title/i);

    await user.clear(titleField);
    await user.type(titleField, 'Wire up billing export v2');
    await user.click(within(drawer).getByRole('button', { name: /^save$/i }));

    expect(await screen.findByText(/task updated/i)).toBeInTheDocument();

    await user.type(within(drawer).getByLabelText(/add a comment/i), 'Blocked on finance review.');
    await user.click(within(drawer).getByRole('button', { name: /^comment$/i }));

    expect(within(drawer).getByText('Blocked on finance review.')).toBeInTheDocument();
    expect(within(drawer).getByText(/comments/i)).toBeInTheDocument();
  });

  it('requires confirmation before deleting a task', async () => {
    const user = userEvent.setup();
    await renderBoard();

    await user.click(screen.getByRole('button', { name: 'Upgrade design tokens' }));
    const drawer = await screen.findByRole('dialog', { name: /upgrade design tokens/i });
    await user.click(within(drawer).getByRole('button', { name: /delete/i }));

    // Cancelling leaves the task alone.
    const confirm = screen.getByRole('dialog', { name: /delete this task/i });
    await user.click(within(confirm).getByRole('button', { name: /^cancel$/i }));

    expect(screen.queryByRole('dialog', { name: /delete this task/i })).not.toBeInTheDocument();
    expect(
      Object.values(useBoardStore.getState().tasks).some(
        (task) => task.title === 'Upgrade design tokens',
      ),
    ).toBe(true);

    await user.click(within(drawer).getByRole('button', { name: /delete/i }));
    await user.click(
      within(screen.getByRole('dialog', { name: /delete this task/i })).getByRole('button', {
        name: /delete task/i,
      }),
    );

    await waitFor(() => expect(screen.queryByText('Upgrade design tokens')).not.toBeInTheDocument());
    expect(await screen.findByText(/task deleted/i)).toBeInTheDocument();
  });

  it('filters cards by search query and reports the visible count', async () => {
    const user = userEvent.setup();
    await renderBoard();

    await user.type(screen.getByPlaceholderText(/search by title or key/i), 'billing');

    expect(screen.getByText('Wire up billing export')).toBeInTheDocument();
    expect(screen.queryByText('Upgrade design tokens')).not.toBeInTheDocument();
    expect(screen.getByText(/1 of 3 tasks/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /clear/i }));
    expect(screen.getByText('Upgrade design tokens')).toBeInTheDocument();
  });

  it('undoes the last move and disables the control when there is nothing to undo', async () => {
    const user = userEvent.setup();
    await renderBoard();

    expect(screen.getByRole('button', { name: /undo move/i })).toBeDisabled();

    // Simulates the state a drag leaves behind, then undoes it through the UI.
    // The starting column is derived from the task id, so pick a destination
    // that is guaranteed to differ from wherever the card currently sits.
    const [task] = Object.values(useBoardStore.getState().tasks);
    const destination = task!.columnId === 'review' ? 'in_progress' : 'review';
    act(() => useBoardStore.getState().moveTask({ taskId: task!.id, toColumnId: destination }));

    const undo = screen.getByRole('button', { name: /undo move/i });
    expect(undo).toBeEnabled();
    await user.click(undo);

    expect(useBoardStore.getState().tasks[task!.id]?.columnId).toBe(task!.columnId);
    expect(useBoardStore.getState().lastMove).toBeNull();
    expect(await screen.findByText(/move undone/i)).toBeInTheDocument();
  });
});
