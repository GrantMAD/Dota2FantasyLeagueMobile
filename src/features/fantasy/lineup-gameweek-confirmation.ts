export function getLineupContextForDisplay<T>(
  currentContext: T | undefined,
  lastSuccessfulContext: T | null,
  hasLoadError: boolean,
): T | null {
  return currentContext ?? (hasLoadError ? lastSuccessfulContext : null);
}

interface ConfirmationOptions {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive: boolean;
}

type Confirm = (options: ConfirmationOptions) => Promise<boolean>;

function confirmLineupDiscard(hasUnsavedChanges: boolean, confirm: Confirm, message: string): Promise<boolean> {
  if (!hasUnsavedChanges) return Promise.resolve(true);

  return confirm({
    title: 'Discard unsaved lineup changes?',
    message,
    cancelLabel: 'Keep editing',
    confirmLabel: 'Discard changes',
    destructive: true,
  });
}

export function confirmLineupGameweekChange(hasUnsavedChanges: boolean, confirm: Confirm): Promise<boolean> {
  return confirmLineupDiscard(
    hasUnsavedChanges,
    confirm,
    'Your lineup edits have not been saved. Switch gameweeks and discard these changes?',
  );
}

export function confirmLineupTabChange(hasUnsavedChanges: boolean, confirm: Confirm): Promise<boolean> {
  return confirmLineupDiscard(
    hasUnsavedChanges,
    confirm,
    'Your lineup edits have not been saved. Leave the Lineup tab and discard these changes?',
  );
}

export function getLineupEditorKey(
  gameweekScope: string,
  currentLineupSignature: string,
  preservedLineupSignature: string | null,
): string {
  return `${gameweekScope}:${preservedLineupSignature ?? currentLineupSignature}`;
}
