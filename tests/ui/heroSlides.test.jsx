import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeroSlides, SLIDE_MS } from '../../src/components/home/HeroSlides.jsx';

const currentIndex = (c) => [...c.querySelectorAll('.hero-slide')].findIndex((e) => e.dataset.state === 'current');
const loadAll = (c) => {
  fireEvent.load(c.querySelector('img'));
  c.querySelectorAll('img').forEach((i) => fireEvent.load(i));
};
const wait = (ms) => act(() => { vi.advanceTimersByTime(ms); });

describe('Homepage photo slides', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows five photos, 3 seconds each, and loops', () => {
    const { container } = render(<HeroSlides />);
    loadAll(container);
    expect(container.querySelectorAll('.hero-slide')).toHaveLength(5);
    expect(SLIDE_MS).toBe(3000);
    wait(2999);
    expect(currentIndex(container)).toBe(0);
    wait(1);
    expect(currentIndex(container)).toBe(1);
    for (const expected of [2, 3, 4, 0]) {
      wait(SLIDE_MS);
      expect(currentIndex(container)).toBe(expected);
    }
  });

  it('waits for a photo that is still downloading', () => {
    const { container } = render(<HeroSlides />);
    fireEvent.load(container.querySelector('img'));
    wait(SLIDE_MS * 3);
    expect(currentIndex(container)).toBe(0);
  });

  it('can be paused and stepped by hand', () => {
    const { container } = render(<HeroSlides />);
    loadAll(container);
    fireEvent.click(screen.getByRole('button', { name: 'Pause photos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show photo 4 of 5' }));
    wait(SLIDE_MS * 3);
    expect(currentIndex(container)).toBe(3);
  });

  it('moves both ways with the arrows', () => {
    const { container } = render(<HeroSlides />);
    loadAll(container);
    const strip = container.querySelector('.hero-slides');
    fireEvent.click(screen.getByRole('button', { name: 'Previous photo' }));
    expect(currentIndex(container)).toBe(4);
    expect(strip.dataset.direction).toBe('back');
    fireEvent.click(screen.getByRole('button', { name: 'Next photo' }));
    expect(currentIndex(container)).toBe(0);
    expect(strip.dataset.direction).toBe('next');
  });

  it('follows a swipe', () => {
    const { container } = render(<HeroSlides />);
    loadAll(container);
    const strip = container.querySelector('.hero-slides');
    fireEvent.touchStart(strip, { touches: [{ clientX: 300 }] });
    fireEvent.touchEnd(strip, { changedTouches: [{ clientX: 120 }] });
    expect(currentIndex(container)).toBe(1);
  });
});
