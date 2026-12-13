import { useCallback, useRef, useState } from 'react';
import type { ZodType } from 'zod';

export type FieldErrors<T extends Record<string, unknown>> = Partial<Record<keyof T, string>>;

/**
 * Reusable controlled React form state + Zod 4 validation hook (`OD-007` Option A).
 */
export function useControlledForm<T extends Record<string, unknown>>(
  initialValues: T,
  schema: ZodType<T>
) {
  const [values, setValues] = useState<T>(initialValues);
  const [errors, setErrors] = useState<FieldErrors<T>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const initialValuesRef = useRef(initialValues);
  initialValuesRef.current = initialValues;

  const setField = useCallback(<K extends keyof T>(field: K, value: T[K]) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setSubmitError(null);
  }, []);

  const resetForm = useCallback((nextValues?: T) => {
    setValues(nextValues ?? initialValuesRef.current);
    setErrors({});
    setSubmitError(null);
  }, []);

  const validateAll = useCallback((): T | null => {
    const parsed = schema.safeParse(values);
    if (parsed.success) {
      setErrors({});
      return parsed.data;
    }
    const nextErrors: FieldErrors<T> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof T | undefined;
      if (key && !nextErrors[key]) {
        nextErrors[key] = issue.message;
      }
    }
    setErrors(nextErrors);
    return null;
  }, [schema, values]);

  return {
    values,
    errors,
    submitError,
    submitting,
    setField,
    setErrors,
    setSubmitError,
    setSubmitting,
    resetForm,
    validateAll,
  };
}
