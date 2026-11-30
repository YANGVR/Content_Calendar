"use client";

import { useActionState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import type { RecordFormState } from "@/lib/records/actions";
import { DateField, type DateMode } from "@/lib/records/date-field";

// Changes the date of a record watched together.
export function EditCoupleRecordForm({
  action,
  defaultMode,
  defaultDate,
  defaultYear,
}: {
  action: (state: RecordFormState, formData: FormData) => Promise<RecordFormState>;
  defaultMode: DateMode;
  defaultDate: string;
  defaultYear?: string;
}) {
  const [state, formAction, pending] = useActionState<RecordFormState, FormData>(action, {});

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <FieldGroup>
        {state.error && (
          <Alert variant="destructive">
            <AlertDescription>{state.error}</AlertDescription>
          </Alert>
        )}
        <DateField
          defaultMode={defaultMode}
          defaultDate={defaultDate}
          defaultYear={defaultYear}
        />
      </FieldGroup>
      <Button type="submit" className="self-start" disabled={pending}>
        저장
      </Button>
    </form>
  );
}
