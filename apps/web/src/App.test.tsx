import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('shows the health report, including one sent with a 503', async () => {
  const report = { status: 'error', database: 'down', pgvector: null };
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(report, { status: 503 })));
  render(<App />);
  expect(await screen.findByText('down')).toBeTruthy();
  expect(screen.getByText('not available')).toBeTruthy();
});

it('recovers from an unreachable API on retry', async () => {
  const report = { status: 'ok', database: 'up', pgvector: '1.0.0' };
  const fetchMock = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce(Response.json(report));
  vi.stubGlobal('fetch', fetchMock);
  render(<App />);
  await screen.findByText('API is unreachable.');
  fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
  expect(await screen.findByText('1.0.0')).toBeTruthy();
});
