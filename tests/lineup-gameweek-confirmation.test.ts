import {
  confirmLineupGameweekChange,
  confirmLineupTabChange,
  getLineupEditorKey,
} from '../src/features/fantasy/lineup-gameweek-confirmation';

describe('confirmLineupGameweekChange', () => {
  it('switches without prompting when the lineup is clean', async () => {
    const confirm = jest.fn();

    await expect(confirmLineupGameweekChange(false, confirm)).resolves.toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('keeps the user on the current gameweek when they cancel', async () => {
    const confirm = jest.fn().mockResolvedValue(false);

    await expect(confirmLineupGameweekChange(true, confirm)).resolves.toBe(false);
    expect(confirm).toHaveBeenCalledWith({
      title: 'Discard unsaved lineup changes?',
      message: 'Your lineup edits have not been saved. Switch gameweeks and discard these changes?',
      cancelLabel: 'Keep editing',
      confirmLabel: 'Discard changes',
      destructive: true,
    });
  });

  it('allows the switch after explicit discard confirmation', async () => {
    const confirm = jest.fn().mockResolvedValue(true);

    await expect(confirmLineupGameweekChange(true, confirm)).resolves.toBe(true);
  });

  it('uses a matching discard prompt before leaving the Lineup tab', async () => {
    const confirm = jest.fn().mockResolvedValue(false);

    await expect(confirmLineupTabChange(true, confirm)).resolves.toBe(false);
    expect(confirm).toHaveBeenCalledWith({
      title: 'Discard unsaved lineup changes?',
      message: 'Your lineup edits have not been saved. Leave the Lineup tab and discard these changes?',
      cancelLabel: 'Keep editing',
      confirmLabel: 'Discard changes',
      destructive: true,
    });
  });

  it('keeps the editor mounted while dirty context refreshes, then follows the refreshed lineup when clean', () => {
    expect(getLineupEditorKey('season-3:week-24', 'refreshed', 'edited')).toBe('season-3:week-24:edited');
    expect(getLineupEditorKey('season-3:week-24', 'refreshed', null)).toBe('season-3:week-24:refreshed');
  });
});
