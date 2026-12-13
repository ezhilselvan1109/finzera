/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';

jest.mock('react', () => {
  const actual = jest.requireActual<typeof import('react')>('react');
  const states: any[] = [];
  const refs: Array<{ current: any }> = [];
  let stateCursor = 0;
  let refCursor = 0;
  let callbackSlots: Array<{ fn: any; deps: any[] | undefined }> = [];
  let callbackCursor = 0;

  return {
    ...actual,
    __resetHookStateForTest: () => {
      states.length = 0;
      refs.length = 0;
      callbackSlots = [];
      stateCursor = 0;
      refCursor = 0;
      callbackCursor = 0;
    },
    __startRenderForTest: () => {
      stateCursor = 0;
      refCursor = 0;
      callbackCursor = 0;
    },
    useState: (initial: any) => {
      const idx = stateCursor++;
      if (!(idx in states)) {
        states[idx] = typeof initial === 'function' ? initial() : initial;
      }
      const setter = (val: any) => {
        states[idx] = typeof val === 'function' ? val(states[idx]) : val;
      };
      return [states[idx], setter];
    },
    useRef: (initial: any) => {
      const idx = refCursor++;
      if (!(idx in refs)) {
        refs[idx] = { current: initial };
      }
      return refs[idx];
    },
    useCallback: (fn: any, deps?: any[]) => {
      const idx = callbackCursor++;
      const prev = callbackSlots[idx];
      const same =
        prev &&
        deps &&
        prev.deps &&
        deps.length === prev.deps.length &&
        deps.every((d, i) => Object.is(d, prev.deps![i]));
      if (!same) {
        callbackSlots[idx] = { fn, deps };
      }
      return callbackSlots[idx].fn;
    },
  };
});

import { z } from 'zod';
import { useControlledForm } from '@shared/hooks/useControlledForm';

const schema = z.object({ name: z.string(), amount: z.string() });

describe('useControlledForm hook stability', () => {
  it('keeps resetForm identity stable across renders with inline initialValues object literals', () => {
    (React as any).__resetHookStateForTest();

    (React as any).__startRenderForTest();
    const render1 = useControlledForm({ name: '', amount: '0' }, schema);

    (React as any).__startRenderForTest();
    const render2 = useControlledForm({ name: '', amount: '0' }, schema);

    (React as any).__startRenderForTest();
    const render3 = useControlledForm({ name: 'updated', amount: '100' }, schema);

    expect(render2.resetForm).toBe(render1.resetForm);
    expect(render3.resetForm).toBe(render1.resetForm);
    expect(render2.setField).toBe(render1.setField);
    expect(render3.setField).toBe(render1.setField);

    render3.resetForm();
    (React as any).__startRenderForTest();
    const render4 = useControlledForm({ name: 'updated', amount: '100' }, schema);
    expect(render4.values).toEqual({ name: 'updated', amount: '100' });
  });
});
