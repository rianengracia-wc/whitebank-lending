'use client';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { resources, type CaseActionPath, type NewApplication } from './resources';

/** Cache keys. A case lives under its application, so invalidating `applications` refreshes the list and every open case. */
export const keys = {
  applications: ['applications'] as const,
  case: (id: string) => ['applications', id, 'case'] as const,
  formLists: ['form-lists'] as const,
};

export function useApplications() {
  return useQuery({ queryKey: keys.applications, queryFn: resources.applications });
}

/** One case: the application, its history and decision, and the loan once it is booked. History and decision may fail without blanking the page. */
export function useCase(id: string) {
  return useQuery({
    queryKey: keys.case(id),
    queryFn: async () => {
      const [application, history, decision] = await Promise.all([
        resources.application(id),
        resources.history(id).catch(() => null),
        resources.decision(id).catch(() => null),
      ]);
      const loan = application.status === 'Booked' ? await resources.loan(id).catch(() => null) : null;
      return { application, history, decision, loan };
    },
  });
}

export function useFormLists() {
  return useQuery({
    queryKey: keys.formLists,
    queryFn: async () => {
      const [applicants, products] = await Promise.all([resources.applicants(), resources.products()]);
      return { applicants, products };
    },
  });
}

export function useCreateApplication() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: NewApplication) => resources.createApplication(body),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.applications }),
  });
}

/** Accept the offer, prepare a booking or approve it; the list, the queue and the case all refresh afterwards. */
export function useCaseAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; path: CaseActionPath; idempotencyKey?: string }) =>
      resources.caseAction(v.id, v.path, v.idempotencyKey),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.applications }),
  });
}