import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Modal, Select, Textarea, type SelectOption } from '@/components/ui';
import { useToast } from '@/hooks/useToast';
import { todayInputValue } from '@/lib/format';
import { useBoardStore } from '../store';
import {
  COLUMN_IDS,
  COLUMN_META,
  PRIORITIES,
  PRIORITY_META,
  type ColumnId,
  type Priority,
} from '../types';

export interface CreateTaskModalProps {
  open: boolean;
  /** Column the task will be created in — set by the column's "+" button. */
  defaultColumnId: ColumnId;
  onClose: () => void;
}

interface FormErrors {
  title?: string;
  dueDate?: string;
}

const PRIORITY_OPTIONS: SelectOption<Priority>[] = PRIORITIES.map((priority) => ({
  value: priority,
  label: PRIORITY_META[priority].label,
  swatchClassName: PRIORITY_META[priority].swatch,
}));

const COLUMN_OPTIONS: SelectOption<ColumnId>[] = COLUMN_IDS.map((columnId) => ({
  value: columnId,
  label: COLUMN_META[columnId].title,
  swatchClassName: COLUMN_META[columnId].accent,
}));

const STORY_POINT_OPTIONS: SelectOption<string>[] = [1, 2, 3, 5, 8, 13].map((points) => ({
  value: String(points),
  label: `${points} ${points === 1 ? 'point' : 'points'}`,
}));

export function CreateTaskModal({ open, defaultColumnId, onClose }: CreateTaskModalProps) {
  const addTask = useBoardStore((state) => state.addTask);
  const assignees = useBoardStore((state) => state.assignees);
  const { success } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<Priority>('medium');
  const [columnId, setColumnId] = useState<ColumnId>(defaultColumnId);
  const [assigneeId, setAssigneeId] = useState<string>('unassigned');
  const [storyPoints, setStoryPoints] = useState('3');
  const [dueDate, setDueDate] = useState(todayInputValue);
  const [errors, setErrors] = useState<FormErrors>({});

  // Reset on each open so a cancelled draft never leaks into the next task.
  useEffect(() => {
    if (!open) return;

    setTitle('');
    setDescription('');
    setPriority('medium');
    setColumnId(defaultColumnId);
    setAssigneeId('unassigned');
    setStoryPoints('3');
    setDueDate(todayInputValue());
    setErrors({});
  }, [defaultColumnId, open]);

  const assigneeOptions = useMemo<SelectOption<string>[]>(
    () => [
      { value: 'unassigned', label: 'Unassigned' },
      ...assignees.map((assignee) => ({
        value: String(assignee.id),
        label: assignee.name,
        description: assignee.role,
      })),
    ],
    [assignees],
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const nextErrors: FormErrors = {};
    if (title.trim().length < 3) nextErrors.title = 'Give the task a title of at least 3 characters.';
    if (!dueDate) nextErrors.dueDate = 'Pick a due date.';

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const task = addTask({
      title,
      description,
      priority,
      columnId,
      assigneeId: assigneeId === 'unassigned' ? null : Number(assigneeId),
      dueDate,
      storyPoints: Number(storyPoints),
    });

    success('Task created', `${task.reference} added to ${COLUMN_META[columnId].title}.`);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New task"
      description="Add work to the current sprint. Everything except the title is optional."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="create-task-form" leftIcon="plus">
            Create task
          </Button>
        </>
      }
    >
      {/* The form lives in the body while its submit button sits in the modal
          footer, wired together with the `form` attribute so Enter still works. */}
      <form id="create-task-form" onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <Input
          label="Title"
          required
          data-autofocus
          placeholder="e.g. Fix flaky checkout integration test"
          value={title}
          error={errors.title}
          onChange={(event) => setTitle(event.target.value)}
        />

        <Textarea
          label="Description"
          rows={3}
          placeholder="Context, acceptance criteria, links…"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select<Priority>
            label="Priority"
            value={priority}
            options={PRIORITY_OPTIONS}
            onChange={setPriority}
          />

          <Select<ColumnId>
            label="Column"
            value={columnId}
            options={COLUMN_OPTIONS}
            onChange={setColumnId}
          />

          <Select
            label="Assignee"
            value={assigneeId}
            options={assigneeOptions}
            onChange={setAssigneeId}
          />

          <Select
            label="Estimate"
            value={storyPoints}
            options={STORY_POINT_OPTIONS}
            onChange={setStoryPoints}
          />

          <Input
            label="Due date"
            type="date"
            required
            value={dueDate}
            error={errors.dueDate}
            onChange={(event) => setDueDate(event.target.value)}
            containerClassName="sm:col-span-2"
          />
        </div>
      </form>
    </Modal>
  );
}
