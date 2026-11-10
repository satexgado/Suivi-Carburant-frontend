import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { DsMultiSelectComponent, MultiSelectOption, MultiSelectValue } from './ds-multi-select.component';

const STATUTS: MultiSelectOption[] = [
  { value: 'en_attente', label: 'En attente' },
  { value: 'validé', label: 'Validée' },
  { value: 'rejeté', label: 'Rejetée' },
  { value: 'archivé', label: 'Archivée', disabled: true },
];

const SITES: MultiSelectOption[] = Array.from({ length: 10 }, (_, i) => ({ value: i + 1, label: `Site ${String.fromCharCode(65 + i)}`, hint: `${i + 1} demandes` }));

@Component({
  standalone: true,
  imports: [DsMultiSelectComponent, ReactiveFormsModule],
  template: `<ds-multi-select
    label="Statut"
    [options]="options()"
    [formControl]="control"
    [display]="display()"
    [noun]="noun()"
    [searchable]="searchable()"
    [maxSelected]="max()"
    [maxChips]="maxChips()"
    [errorMessage]="error()"
    [required]="true"
  />`,
})
class HostComponent {
  readonly options = signal<MultiSelectOption[]>(STATUTS);
  readonly display = signal<'summary' | 'chips'>('summary');
  readonly noun = signal('');
  readonly searchable = signal<boolean | 'auto'>('auto');
  readonly max = signal<number | null>(null);
  readonly maxChips = signal(3);
  readonly error = signal<string | null>(null);
  readonly control = new FormControl<MultiSelectValue[]>([], { nonNullable: true });
}

describe('DsMultiSelectComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let root: HTMLElement;

  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const q = <T extends Element>(selector: string) => root.querySelector<T>(selector);
  const qa = <T extends Element>(selector: string) => [...root.querySelectorAll<T>(selector)];
  const trigger = () => q<HTMLElement>('.ds-multi-select__trigger')!;
  const rows = () => qa<HTMLElement>('.ds-multi-select__option');
  const rowLabels = () => rows().map((r) => r.querySelector('.ds-multi-select__option-label')!.textContent!.trim());
  const open = async () => {
    trigger().click();
    await settle();
  };
  const press = async (key: string, target: HTMLElement = trigger()) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    await settle();
  };
  const tick = async (label: string) => {
    rows().find((r) => r.textContent!.includes(label))!.click();
    await settle();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    root = fixture.nativeElement;
    await settle();
  });

  it('opens a listbox of options and keeps it open while ticking, emitting the array each time', async () => {
    expect(q('[role=listbox]')).toBeNull();
    expect(trigger().getAttribute('aria-expanded')).toBe('false');

    await open();
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(q('[role=listbox]')!.getAttribute('aria-multiselectable')).toBe('true');
    expect(rowLabels()).toEqual(['En attente', 'Validée', 'Rejetée', 'Archivée']);

    await tick('Validée');
    expect(host.control.value).toEqual(['validé']);
    await tick('En attente');
    expect(host.control.value).toEqual(['en_attente', 'validé']); // the options' order, not the order of the clicks
    expect(q('[role=listbox]')).not.toBeNull(); // still open
    expect(rows()[0].getAttribute('aria-selected')).toBe('true');
    expect(rows()[2].getAttribute('aria-selected')).toBe('false');

    await tick('Validée');
    expect(host.control.value).toEqual(['en_attente']);
  });

  it('shows the selection as a summary: placeholder, the label, then a count with the noun', async () => {
    const summary = () => q('.ds-multi-select__summary')!.textContent!.trim();
    expect(summary()).toBe('Choisir…');
    expect(q('.ds-multi-select__summary--placeholder')).not.toBeNull();

    host.control.setValue(['validé']);
    await settle();
    expect(summary()).toBe('Validée');

    host.control.setValue(['validé', 'rejeté']);
    await settle();
    expect(summary()).toBe('2 sélectionnés');

    host.noun.set('statuts');
    await settle();
    expect(summary()).toBe('2 statuts sélectionnés');
  });

  it('takes its value from the form control and follows disabled / enabled', async () => {
    host.control.setValue(['rejeté']);
    await settle();
    await open();
    expect(rows()[2].getAttribute('aria-selected')).toBe('true');

    host.control.disable();
    await settle();
    expect(q('[role=listbox]')).toBeNull();
    expect(trigger().getAttribute('aria-disabled')).toBe('true');
    trigger().click();
    await settle();
    expect(q('[role=listbox]')).toBeNull();

    host.control.enable();
    await settle();
    await open();
    expect(q('[role=listbox]')).not.toBeNull();
  });

  it('never ticks a disabled option', async () => {
    await open();

    await tick('Archivée');

    expect(host.control.value).toEqual([]);
    expect(rows()[3].getAttribute('aria-disabled')).toBe('true');
  });

  describe('chips display', () => {
    beforeEach(async () => {
      host.display.set('chips');
      host.control.setValue(['en_attente', 'validé', 'rejeté']);
      await settle();
    });

    it('shows one removable chip per choice', async () => {
      expect(qa('.ds-multi-select__chip').map((c) => c.textContent!.trim())).toEqual(['En attente', 'Validée', 'Rejetée']);

      q<HTMLButtonElement>('[aria-label="Retirer Validée"]')!.click();
      await settle();

      expect(host.control.value).toEqual(['en_attente', 'rejeté']);
      expect(q('[role=listbox]')).toBeNull(); // removing a chip does not open the panel
    });

    it('folds the chips beyond the maximum into « +N »', async () => {
      host.maxChips.set(2);
      await settle();

      expect(qa('.ds-multi-select__chip').map((c) => c.textContent!.trim())).toEqual(['En attente', 'Validée', '+1']);
    });

    it('removes the last chip with Backspace', async () => {
      await press('Backspace');

      expect(host.control.value).toEqual(['en_attente', 'validé']);
    });

    it('falls back to the placeholder when nothing is chosen', async () => {
      host.control.setValue([]);
      await settle();

      expect(qa('.ds-multi-select__chip').length).toBe(0);
      expect(q('.ds-multi-select__summary--placeholder')).not.toBeNull();
    });
  });

  describe('search and actions', () => {
    beforeEach(async () => {
      host.options.set(SITES);
      await settle();
    });

    it('shows a search box from 8 options, and not before', async () => {
      await open();
      expect(q('.ds-multi-select__search input')).not.toBeNull();

      trigger().click();
      host.options.set(STATUTS);
      await settle();
      await open();
      expect(q('.ds-multi-select__search input')).toBeNull();

      host.searchable.set(true);
      await settle();
      expect(q('.ds-multi-select__search input')).not.toBeNull();
    });

    it('puts the cursor in the search box as soon as the panel opens', async () => {
      await open();

      expect(document.activeElement).toBe(q('.ds-multi-select__search input'));
    });

    it('filters without accents or case and says so when nothing matches', async () => {
      await open();
      const input = q<HTMLInputElement>('.ds-multi-select__search input')!;

      input.value = 'site c';
      input.dispatchEvent(new Event('input'));
      await settle();
      expect(rowLabels()).toEqual(['Site C']);

      input.value = 'zzz';
      input.dispatchEvent(new Event('input'));
      await settle();
      expect(rows().length).toBe(0);
      expect(q('.ds-multi-select__empty')!.textContent).toContain('Aucun résultat pour « zzz »');
    });

    it('« Tout sélectionner » ticks what the search lists, « Effacer » empties everything, the counter follows', async () => {
      await open();
      const input = q<HTMLInputElement>('.ds-multi-select__search input')!;
      input.value = 'site a';
      input.dispatchEvent(new Event('input'));
      await settle();

      qa<HTMLButtonElement>('.ds-multi-select__action')[0].click();
      await settle();
      expect(host.control.value).toEqual([1]);
      expect(q('.ds-multi-select__count')!.textContent!.trim()).toBe('1/10');

      input.value = '';
      input.dispatchEvent(new Event('input'));
      await settle();
      qa<HTMLButtonElement>('.ds-multi-select__action')[0].click();
      await settle();
      expect(host.control.value).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(qa<HTMLButtonElement>('.ds-multi-select__action')[0].disabled).toBe(true); // nothing left to add

      qa<HTMLButtonElement>('.ds-multi-select__action')[1].click();
      await settle();
      expect(host.control.value).toEqual([]);
      expect(q('.ds-multi-select__count')!.textContent!.trim()).toBe('0/10');
    });

    it('does not select disabled options with « Tout sélectionner »', async () => {
      host.options.set([...SITES.slice(0, 7), { value: 99, label: 'Site fermé', disabled: true }]);
      await settle();
      await open();

      qa<HTMLButtonElement>('.ds-multi-select__action')[0].click();
      await settle();

      expect(host.control.value).toEqual([1, 2, 3, 4, 5, 6, 7]);
    });
  });

  describe('maximum', () => {
    beforeEach(async () => {
      host.max.set(2);
      await settle();
      await open();
    });

    it('blocks the other options once the maximum is reached, but still lets a chosen one go', async () => {
      await tick('Validée');
      await tick('Rejetée');

      expect(rows()[0].getAttribute('aria-disabled')).toBe('true');
      expect(rows()[0].textContent).toContain('Maximum atteint');
      await tick('En attente');
      expect(host.control.value).toEqual(['validé', 'rejeté']);

      await tick('Validée');
      expect(host.control.value).toEqual(['rejeté']);
      expect(rows()[0].getAttribute('aria-disabled')).toBeNull();
    });

    it('« Tout sélectionner » stops at the maximum', async () => {
      qa<HTMLButtonElement>('.ds-multi-select__action')[0].click();
      await settle();

      expect(host.control.value).toEqual(['en_attente', 'validé']);
    });
  });

  describe('keyboard', () => {
    it('opens with the arrow keys, moves over the enabled options, toggles with Space and Enter', async () => {
      await press('ArrowDown');
      expect(q('[role=listbox]')).not.toBeNull();
      expect(rows()[0].classList).toContain('ds-multi-select__option--active');
      expect(trigger().getAttribute('aria-activedescendant')).toBe(rows()[0].id);

      await press('ArrowDown');
      expect(rows()[1].classList).toContain('ds-multi-select__option--active');
      await press(' ');
      expect(host.control.value).toEqual(['validé']);

      await press('ArrowDown');
      expect(rows()[2].classList).toContain('ds-multi-select__option--active');
      await press('ArrowDown'); // « Archivée » is disabled: the highlight stays
      expect(rows()[2].classList).toContain('ds-multi-select__option--active');
      await press('Enter');
      expect(host.control.value).toEqual(['validé', 'rejeté']);

      await press('Home');
      expect(rows()[0].classList).toContain('ds-multi-select__option--active');
      await press('End');
      expect(rows()[2].classList).toContain('ds-multi-select__option--active');
      await press('ArrowUp');
      expect(rows()[1].classList).toContain('ds-multi-select__option--active');
    });

    it('closes with Escape and gives the focus back to the trigger', async () => {
      await open();
      trigger().blur();

      await press('Escape');

      expect(q('[role=listbox]')).toBeNull();
      expect(document.activeElement).toBe(trigger());
    });

    it('closes on Tab and on a click outside', async () => {
      await open();
      await press('Tab');
      expect(q('[role=listbox]')).toBeNull();

      await open();
      document.body.click();
      await settle();
      expect(q('[role=listbox]')).toBeNull();
    });

    it('with a search box, the arrows and Enter work from the box and a space stays text', async () => {
      host.options.set(SITES);
      await settle();
      await open();
      const input = q<HTMLInputElement>('.ds-multi-select__search input')!;

      await press('ArrowDown', input);
      await press('Enter', input);
      expect(host.control.value).toEqual([2]);

      const space = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
      input.dispatchEvent(space);
      expect(space.defaultPrevented).toBe(false);
      expect(host.control.value).toEqual([2]);
    });
  });

  it('says what is wrong under the field, and flags it for assistive technology', async () => {
    host.error.set('Choisissez au moins un statut.');
    await settle();

    expect(q('.field-error')!.textContent).toContain('Choisissez au moins un statut.');
    expect(trigger().getAttribute('aria-invalid')).toBe('true');
    expect(trigger().getAttribute('aria-describedby')).toBe(q('.field-error')!.id);
    expect(trigger().classList).toContain('ds-multi-select__trigger--error');
    expect(trigger().getAttribute('aria-required')).toBe('true');
  });

  it('names the combobox by its label', () => {
    const label = q<HTMLElement>('label')!;

    expect(label.textContent).toContain('Statut');
    expect(trigger().getAttribute('aria-labelledby')).toBe(label.id);
    expect(trigger().getAttribute('role')).toBe('combobox');
  });

  it('says there is nothing to choose from when the list is empty', async () => {
    host.options.set([]);
    await settle();
    await open();

    expect(q('.ds-multi-select__empty')!.textContent).toContain('Aucune option');
    expect(q('.ds-multi-select__foot')).toBeNull();
  });
});
