'use client';
import * as React from 'react';
import type { RuleSetDetailDto, RuleSetVersionDto } from '@whitebank/core/shared';
import { Button, ConfirmDialog, Pagination } from '@whitebank/ui';
import { ApiError, errorMessage } from '../../lib/api';
import { useCreateRuleSetDraft, useEditRuleSet, useRuleSet, useRuleSetAction, useRuleSetApprovers, useRuleSetChangeLogPage, useRuleSets, useRunRuleSetTest } from '../../lib/queries';
import { staleAfterSave } from '../../lib/rulesets/ruleset-test-model';
import { CONFIRMATIONS, actionsFor, approveOutcome, addableApprovers, approverLimitLabel, changeLogLine, checkForm, diffView, effectiveNote, formFromVersion, formToBody, rejectHint, statusLabel, versionByline, type RuleSetForm } from '../../lib/rulesets/ruleset-model';
import { useFormat, useTenant } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { usePaging } from '../../lib/shared/use-paging';
import { TestRunPanel } from './test-run-panel';
import { Alert, Disclosure, Loading, PageHeader, Select, StatusBadge, inputClass } from '../shared/primitives';

/** The problem's detail plus its field messages, so a refused rollback or submit says why (for example "needs at least one approver limit"). */
const refusal = (e: unknown): string => {
  const fields = e instanceof ApiError ? Object.values(e.fieldErrors) : [];
  return fields.length ? `${errorMessage(e)} ${fields.join('. ')}` : errorMessage(e);
};

/** Rule-set versions with the shared versioning pattern: badge, draft, submit, publish or reject, rollback, diff (PRD 7.9). Rendering only; rules live in lib/ruleset-model. */
export function RuleSetsScreen() {
  const { data, error, refetch } = useRuleSets();
  const create = useCreateRuleSetDraft();
  const [open, setOpen] = React.useState<ReadonlySet<string>>(new Set());
  const show = (id: string) => setOpen((o) => new Set(o).add(id));
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; });
  const [message, setMessage] = React.useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const hasDraft = data?.some((v) => v.status === 'draft' || v.status === 'in_review');

  async function newDraft() {
    setMessage(null);
    try {
      const v = await create.mutateAsync();
      show(v.id);
      setMessage({ kind: 'ok', text: `Draft ${v.version} created from the Published version.` });
    } catch (e) {
      setMessage({ kind: 'error', text: errorMessage(e) });
    }
  }

  return (
    <>
      <PageHeader title="Rule sets">
        <Button onClick={newDraft} disabled={create.isPending} className="min-h-11">New draft from Published</Button>
      </PageHeader>
      <p className="mb-4 text-sm text-foreground/70">Changes apply to new applications only. Applications already in flight keep the version they started on.</p>
      {message && (message.kind === 'error' ? <Alert className="mb-4">{message.text}</Alert> : <p role="status" className="mb-4 text-sm font-medium text-success">{message.text}</p>)}
      {error && <Alert onRetry={() => refetch()}>{errorMessage(error)}</Alert>}
      {!data && !error && <Loading label="Loading rule-set versions" />}
      {data && data.length === 0 && <p className="mb-4 text-sm text-foreground/80">No rule-set versions yet.</p>}
      {data && hasDraft && <p className="mb-4 text-sm text-foreground/70">A draft or a version in review exists. New drafts start from the Published version.</p>}
      {data && (
        <ul className="space-y-3">
          {data.map((v) => (
            <VersionRow key={v.id} version={v} open={open.has(v.id)} onToggle={() => toggle(v.id)} onMessage={setMessage} onOpen={show} />
          ))}
        </ul>
      )}
      {data && <ChangeLog />}
    </>
  );
}

/** Every draft, edit, submit, reject, publish and rollback, newest first, paged (the log has no update or delete path). */
function ChangeLog() {
  const fmt = useFormat();
  // The first call gives the page asked for; the second knows the total and corrects a page past the last one.
  const asked = usePaging('log');
  const { data, error } = useRuleSetChangeLogPage(asked);
  const { page, size, setPage, setSize } = usePaging('log', data?.total);
  return (
    <section aria-label="Change log" className="mt-6 rounded-lg border border-border bg-surface px-4 sm:px-5">
      <Disclosure summary="Change log">
        {error && <Alert className="mb-3">{errorMessage(error)}</Alert>}
        {!data && !error && <Loading label="Loading the change log" rows={1} />}
        {data && data.total === 0 && <p className="pb-3 text-sm text-foreground/70">No changes yet.</p>}
        {data && data.total > 0 && (
          <ol className="divide-y divide-border pb-2">
            {data.rows.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 py-2 text-sm">
                <span className="min-w-0 flex-1 basis-56 font-medium">{changeLogLine(e)}</span>
                <span className="text-foreground/70">{fmt.dateTime(e.at)}</span>
                {e.note && <span className="basis-full text-foreground/70">{e.note}</span>}
              </li>
            ))}
          </ol>
        )}
        {data && data.total > 0 && (
          <div className="pb-3">
            <Pagination label="Change log pages" total={data.total} page={page} size={size} onPageChange={setPage} onSizeChange={setSize} />
          </div>
        )}
      </Disclosure>
    </section>
  );
}

type Say = (m: { kind: 'ok' | 'error'; text: string } | null) => void;

function VersionRow({ version: v, open, onToggle, onMessage, onOpen }: { version: RuleSetVersionDto; open: boolean; onToggle: () => void; onMessage: Say; onOpen: (id: string) => void }) {
  const fmt = useFormat();
  const user = useUser();
  const act = useRuleSetAction();
  const can = actionsFor(v, user.id);
  const [rejecting, setRejecting] = React.useState(false);
  const [reason, setReason] = React.useState('');
  const scheduled = v.status === 'published' && !v.inForce && v.effectiveFrom !== null && Date.parse(v.effectiveFrom) > Date.now();
  const label = scheduled ? 'Scheduled' : statusLabel(v.status);
  // Fetched on the first open; afterwards it stays mounted (hidden) so unsaved edits survive.
  const [opened, setOpened] = React.useState(open);
  if (open && !opened) setOpened(true);

  async function run(verb: 'submit' | 'approve' | 'reject' | 'rollback', body?: unknown) {
    onMessage(null);
    try {
      const out = await act.mutateAsync({ id: v.id, verb, body });
      onMessage({ kind: 'ok', text: verb === 'rollback' ? `Draft ${out.version} created from ${v.version}.` : `${v.version}: ${statusLabel(out.status)}.` });
      if (verb === 'rollback') onOpen(out.id);
    } catch (e) {
      onMessage({ kind: 'error', text: refusal(e) });
    }
    setRejecting(false);
  }

  return (
    <li className="rounded-lg border border-border bg-surface p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h2 className="text-lg font-semibold">{v.version}</h2>
        <StatusBadge status={label} />
        <p className="min-w-0 flex-1 basis-60 text-sm text-foreground/70">{versionByline(v)}{v.publishedAt ? `, ${fmt.dateTime(v.publishedAt)}` : ''}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" aria-expanded={open} aria-controls={`detail-${v.id}`} aria-label={`${open ? 'Hide' : 'Show'} details of ${v.version}`} onClick={onToggle} className="min-h-11">{open ? 'Hide details' : 'Details'}</Button>
          {can.submit && <Confirm verb="submit" version={v.version} pending={act.isPending} onConfirm={() => run('submit')} />}
          {can.approve && <Confirm verb="approve" version={v.version} pending={act.isPending} onConfirm={() => run('approve')} description={approveOutcome(v, fmt.dateTime)} />}
          {can.reject && (
            <ConfirmDialog
              open={rejecting}
              onOpenChange={setRejecting}
              trigger={<Button variant="outline" aria-label={`Reject ${v.version}`} className="min-h-11">Reject</Button>}
              {...CONFIRMATIONS.reject}
              onConfirm={() => run('reject', { reason })}
              pending={act.isPending || rejectHint(reason) !== null}
              confirmDescribedBy={`reject-hint-${v.id}`}
            >
              <div className="mt-3 flex flex-col gap-1.5">
                <label htmlFor={`reject-${v.id}`} className="text-sm font-medium">Reason (required)</label>
                <textarea id={`reject-${v.id}`} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputClass} h-auto py-2`} aria-describedby={`reject-hint-${v.id}`} />
                <p id={`reject-hint-${v.id}`} className="text-sm text-foreground/80">{rejectHint(reason) ?? 'Ready to reject.'}</p>
              </div>
            </ConfirmDialog>
          )}
          {can.rollback && <Confirm verb="rollback" version={v.version} pending={act.isPending} onConfirm={() => run('rollback')} />}
        </div>
      </div>
      <p className="mt-1 text-sm text-foreground/70">{effectiveNote(v, fmt.dateTime)}</p>
      {v.rejectionReason && v.status === 'draft' && <p className="mt-2 text-sm"><span className="font-medium">Rejected:</span> {v.rejectionReason}</p>}
      <div id={`detail-${v.id}`} role="region" aria-label={`Details of ${v.version}`} hidden={!open}>
        {opened && <Detail id={v.id} editable={can.edit} onMessage={onMessage} />}
      </div>
    </li>
  );
}

const VERB_LABELS = { submit: 'Submit for review', approve: 'Approve and publish', rollback: 'Roll back to this' } as const;

function Confirm({ verb, version, pending, onConfirm, description }: { verb: 'submit' | 'approve' | 'rollback'; version: string; pending: boolean; onConfirm: () => void; description?: string }) {
  return (
    <ConfirmDialog
      trigger={<Button aria-label={`${VERB_LABELS[verb]} ${version}`} className="min-h-11">{VERB_LABELS[verb]}</Button>}
      {...CONFIRMATIONS[verb]}
      {...(description ? { description } : {})}
      onConfirm={onConfirm}
      pending={pending}
    />
  );
}

function Detail({ id, editable, onMessage }: { id: string; editable: boolean; onMessage: Say }) {
  const { data, error } = useRuleSet(id);
  if (error) return <Alert className="mt-3">{errorMessage(error)}</Alert>;
  if (!data) return <Loading label="Loading version" rows={1} />;
  return <DetailBody detail={data} editable={editable} onMessage={onMessage} />;
}

function DetailBody({ detail, editable, onMessage }: { detail: RuleSetDetailDto; editable: boolean; onMessage: Say }) {
  const fmt = useFormat();
  const { timeZone } = useTenant();
  const edit = useEditRuleSet();
  const test = useRunRuleSetTest();
  const approvers = useRuleSetApprovers().data;
  const [form, setForm] = React.useState<RuleSetForm>(() => formFromVersion(detail, timeZone));
  const problems = checkForm(form, detail, approvers, new Date(), timeZone);
  const added = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (added.current) document.getElementById(`${detail.id}-limit-${added.current}`)?.focus();
    added.current = null;
  }, [form.limits, detail.id]);
  const addable = addableApprovers(form.limits, approvers);
  const dirty = editable && JSON.stringify(form) !== JSON.stringify(formFromVersion(detail, timeZone));
  const set = (k: 'approveMin' | 'referMin' | 'maxAutoAmount') => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function save() {
    onMessage(null);
    try {
      await edit.mutateAsync({ id: detail.id, body: formToBody(form, timeZone) });
      if (staleAfterSave(test.data, detail.version)) test.reset();
      onMessage({ kind: 'ok', text: `${detail.version} saved.` });
    } catch (e) {
      onMessage({ kind: 'error', text: errorMessage(e) });
    }
  }

  const field = (id: string, label: string, key: 'approveMin' | 'referMin' | 'maxAutoAmount', error?: string) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${detail.id}-${id}`} className="text-sm font-medium">{label}</label>
      <input id={`${detail.id}-${id}`} className={`${inputClass} num`} inputMode="decimal" value={form[key]} onChange={set(key)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${detail.id}-${id}-err` : undefined} />
      {error && <p id={`${detail.id}-${id}-err`} className="text-sm text-danger">{error}</p>}
    </div>
  );

  return (
    <div className="mt-4 space-y-4 border-t border-border pt-4">
      <section aria-label={`Changes in ${detail.version}`}>
        <h3 className="text-sm font-semibold">Changes against the Published version</h3>
        {detail.diff.length === 0 ? (
          <p className="mt-1 text-sm text-foreground/70">No changes.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border rounded-md border border-border">
            {detail.diff.map((row) => {
              const d = diffView(row, approvers);
              const show = (x: string | null) => (x === null ? 'none' : d.kind === 'money' ? fmt.money(x) : x);
              return (
                <li key={row.field} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 basis-48 font-medium">{d.label}</span>
                  <span className="num text-foreground/70">{show(d.from)} <span aria-hidden="true">→</span><span className="sr-only">changed to</span> <span className="font-semibold text-foreground">{show(d.to)}</span></span>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-2 text-sm text-foreground/70">{detail.note}</p>
      </section>
      <TestRunPanel version={detail.version} status={detail.status} result={test.data} running={test.isPending} error={test.error} onRun={() => test.mutate(detail.id)} />
      {!editable && (
        <dl className="grid gap-2 text-sm sm:grid-cols-3">
          <div><dt className="text-foreground/70">Approve from score</dt><dd className="num font-medium">{detail.bands.approveMin}</dd></div>
          <div><dt className="text-foreground/70">Refer from score</dt><dd className="num font-medium">{detail.bands.referMin}</dd></div>
          <div><dt className="text-foreground/70">Largest automatic approval</dt><dd className="num font-medium">{fmt.money(detail.bands.maxAutoAmount)}</dd></div>
          {Object.entries(detail.authorityLimits).map(([id, amount]) => (
            <div key={id}><dt className="text-foreground/70">{approverLimitLabel(id, approvers)}</dt><dd className="num font-medium">{fmt.money(amount)}</dd></div>
          ))}
        </dl>
      )}
      {editable && (
        <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="grid max-w-3xl gap-3 sm:grid-cols-2" aria-label={`Edit ${detail.version}`}>
          {field('approve', 'Approve from score', 'approveMin', problems['bands.approveMin'])}
          {field('refer', 'Refer from score', 'referMin', problems['bands.referMin'])}
          {field('max', 'Largest automatic approval', 'maxAutoAmount', problems['bands.maxAutoAmount'])}
          {Object.keys(form.limits).map((id) => (
            <div key={id} className="flex flex-col gap-1.5">
              <label htmlFor={`${detail.id}-limit-${id}`} className="text-sm font-medium">{approverLimitLabel(id, approvers)}</label>
              <input id={`${detail.id}-limit-${id}`} className={`${inputClass} num`} inputMode="decimal" value={form.limits[id]} onChange={(e) => setForm({ ...form, limits: { ...form.limits, [id]: e.target.value } })} aria-invalid={problems[`authorityLimits.${id}`] ? true : undefined} aria-describedby={problems[`authorityLimits.${id}`] ? `${detail.id}-limit-${id}-err` : undefined} />
              {problems[`authorityLimits.${id}`] && <p id={`${detail.id}-limit-${id}-err`} className="text-sm text-danger">{problems[`authorityLimits.${id}`]}</p>}
            </div>
          ))}
          {problems.authorityLimits && <p id={`${detail.id}-limits-err`} role="alert" className="text-sm text-danger sm:col-span-2">{problems.authorityLimits}. Add a limit for at least one approver.</p>}
          {addable.length > 0 && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor={`${detail.id}-add-limit`} className="text-sm font-medium">Add a limit for another approver</label>
              <Select
                id={`${detail.id}-add-limit`}
                value=""
                onChange={(e) => {
                  if (!e.target.value) return;
                  added.current = e.target.value;
                  setForm({ ...form, limits: { ...form.limits, [e.target.value]: '' } });
                }}
              >
                <option value="">Choose an approver</option>
                {addable.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </div>
          )}
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor={`${detail.id}-effective`} className="text-sm font-medium">Takes effect (date and time in {timeZone}, optional)</label>
            <input
              id={`${detail.id}-effective`}
              type="datetime-local"
              className={inputClass}
              value={form.effectiveFrom}
              onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
              aria-invalid={problems.effectiveFrom ? true : undefined}
              aria-describedby={`${detail.id}-effective-hint`}
            />
            <p id={`${detail.id}-effective-hint`} className={problems.effectiveFrom ? 'text-sm text-danger' : 'text-sm text-foreground/70'}>
              {problems.effectiveFrom ?? 'Leave it empty to take effect when it is approved. Applications already in flight keep their version.'}
            </p>
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={edit.isPending || Object.keys(problems).length > 0} className="min-h-11 w-full sm:w-auto">Save draft</Button>
            <p role="status" className="mt-2 text-sm text-foreground/80">{Object.keys(problems).length > 0 ? `Fix ${Object.keys(problems).length === 1 ? '1 field' : `${Object.keys(problems).length} fields`} to save.` : dirty ? 'Unsaved changes. Submit and the test use the saved version.' : ''}</p>
          </div>
        </form>
      )}
    </div>
  );
}
