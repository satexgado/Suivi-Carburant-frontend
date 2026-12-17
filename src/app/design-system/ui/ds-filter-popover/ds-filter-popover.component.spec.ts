import { TestBed } from '@angular/core/testing';
import { DsFilterPopoverComponent } from './ds-filter-popover.component';

describe('DsFilterPopoverComponent', () => {
  function build() {
    const fixture = TestBed.createComponent(DsFilterPopoverComponent);
    const opened: boolean[] = [];
    fixture.componentInstance.openChange.subscribe((v) => opened.push(v));
    fixture.detectChanges();
    return { fixture, opened, el: fixture.nativeElement as HTMLElement };
  }

  it('opens on a click of the button and says so', () => {
    const { fixture, opened, el } = build();
    (el.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.filters__panel')).not.toBeNull();
    expect(opened).toEqual([true]);
  });

  it('can be closed by the content it holds (a form that is done or cancelled)', () => {
    const { fixture, opened, el } = build();
    (el.querySelector('button') as HTMLButtonElement).click();
    fixture.componentInstance.close();
    fixture.componentInstance.close();
    fixture.detectChanges();
    expect(el.querySelector('.filters__panel')).toBeNull();
    expect(opened).toEqual([true, false]);
  });

  it('takes the width and the side the screen asks for', () => {
    const { fixture, el } = build();
    fixture.componentRef.setInput('panelWidth', '340px');
    fixture.componentRef.setInput('align', 'start');
    (el.querySelector('button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const panel = el.querySelector('.filters__panel') as HTMLElement;
    expect(panel.style.getPropertyValue('--panel-width')).toBe('340px');
    expect(panel.classList.contains('filters__panel--start')).toBe(true);
  });
});
