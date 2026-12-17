import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ScrollHintDirective } from './scroll-hint.directive';

@Component({ imports: [ScrollHintDirective], template: `<div appScrollHint class="row"><button role="tab" aria-selected="true">A</button></div>` })
class HostComponent {}

describe('ScrollHintDirective', () => {
  it('shows no fade when the row fits', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const row: HTMLElement = fixture.nativeElement.querySelector('.row');
    expect(row.classList.contains('scroll-hint-end')).toBe(false);
    expect(row.classList.contains('scroll-hint-start')).toBe(false);
  });

  it('fades the end when content is hidden on that side, and the start once scrolled', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const row: HTMLElement = fixture.nativeElement.querySelector('.row');
    Object.defineProperty(row, 'clientWidth', { configurable: true, value: 100 });
    Object.defineProperty(row, 'scrollWidth', { configurable: true, value: 300 });
    row.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(row.classList.contains('scroll-hint-end')).toBe(true);
    expect(row.classList.contains('scroll-hint-start')).toBe(false);

    row.scrollLeft = 200;
    row.dispatchEvent(new Event('scroll'));
    fixture.detectChanges();
    expect(row.classList.contains('scroll-hint-start')).toBe(true);
    expect(row.classList.contains('scroll-hint-end')).toBe(false);
  });
});
