'use client';
import * as React from 'react';
import { DOCUMENT_TYPES, DOCUMENT_TYPE_LABELS, type DocumentGroupDto, type DocumentType, type DocumentVersionDto, type IncomeCheckDto, type ReviewDecision, type Role } from '@whitebank/core/shared';
import { Button, ConfirmDialog } from '@whitebank/ui';
import { errorMessage } from '../../lib/api';
import {
  base64ToBytes,
  bufferToBase64,
  canReviewVersion,
  canUploadDocuments,
  canViewDocuments,
  checkFileBeforeUpload,
  formatBytes,
  incomeCheckHelp,
  incomeCheckNeedsReview,
  incomeCheckView,
  latestVersion,
  rejectReasonError,
  reviewLine,
  statusWords,
  summaryText,
} from '../../lib/case/documents-model';
import type { Tone } from '../../lib/shared/status';
import { useDocumentContent, useDocuments, useReviewDocument, useUploadDocument } from '../../lib/queries';
import { useFormat } from '../../lib/shared/tenant-context';
import { useUser } from '../../lib/shared/user-context';
import { Alert, Disclosure, inputClass, Loading, Section, Select, SimulatedLabel, StatusBadge } from '../shared/primitives';

/** The case's document checklist, versions, upload and review (screens.md). Renders nothing for roles that cannot see documents, and fetches only while open. */
export function DocumentsPanel({ applicationId, applicantName }: { applicationId: string; applicantName: string }) {
  const { role } = useUser();
  const canView = canViewDocuments(role);
  const [open, setOpen] = React.useState(false);
  const query = useDocuments(applicationId, open && canView);
  const upload = useUploadDocument(applicationId);
  const review = useReviewDocument(applicationId);
  const content = useDocumentContent(applicationId);
  const [type, setType] = React.useState<DocumentType>('valid_id');
  const typeTouched = React.useRef(false);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [rowErrors, setRowErrors] = React.useState<Record<string, string>>({});
  const [announcement, setAnnouncement] = React.useState('');
  const [rejecting, setRejecting] = React.useState<{ group: DocumentGroupDto; version: DocumentVersionDto } | null>(null);
  const [reason, setReason] = React.useState('');
  const fileRef = React.useRef<HTMLInputElement>(null);

  const firstOutstanding = query.data?.required.find((g) => g.status === 'missing' || g.status === 'rejected')?.documentType;
  // The type defaults to the first document still outstanding, until the officer picks one.
  React.useEffect(() => {
    if (firstOutstanding && !typeTouched.current) setType(firstOutstanding);
  }, [firstOutstanding]);

  const wrapper = React.useRef<HTMLDivElement>(null);
  // The toggle event does not bubble, so the shared Disclosure is observed in the capture phase; only the panel's own details counts.
  React.useEffect(() => {
    const el = wrapper.current;
    if (!el) return;
    const onToggle = (e: Event) => {
      if (e.target === el.firstElementChild) setOpen((e.target as HTMLDetailsElement).open);
    };
    el.addEventListener('toggle', onToggle, true);
    return () => el.removeEventListener('toggle', onToggle, true);
  }, [canView]);

  if (!canView) return null;

  const setRowError = (id: string, message: string | null) => setRowErrors((p) => ({ ...p, [id]: message ?? '' }));

  async function submitUpload() {
    setUploadError(null);
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setUploadError('Choose a file to upload.');
      return;
    }
    const early = checkFileBeforeUpload(file);
    if (early) {
      setUploadError(early);
      return;
    }
    try {
      const contentBase64 = bufferToBase64(await file.arrayBuffer());
      await upload.mutateAsync({ documentType: type, fileName: file.name, contentBase64 });
      if (fileRef.current) fileRef.current.value = '';
      setAnnouncement(`${DOCUMENT_TYPE_LABELS[type]} is now ${statusWords('received')}`);
    } catch (e) {
      setUploadError(errorMessage(e));
    }
  }

  async function decide(group: DocumentGroupDto, version: DocumentVersionDto, decision: ReviewDecision, why?: string) {
    setRowError(version.id, null);
    try {
      await review.mutateAsync({ versionId: version.id, body: why ? { decision, reason: why.trim() } : { decision } });
      setAnnouncement(`${group.label} is now ${statusWords(decision)}. Upload a new version to start the check again.`);
    } catch (e) {
      setRowError(version.id, errorMessage(e));
    }
  }

  function startUpload(documentType: DocumentType) {
    typeTouched.current = true;
    setType(documentType);
    document.getElementById('doc-upload')?.scrollIntoView?.({ block: 'center' });
    fileRef.current?.focus();
  }

  function reject() {
    if (rejecting) void decide(rejecting.group, rejecting.version, 'rejected', reason);
  }

  async function download(version: DocumentVersionDto) {
    setRowError(version.id, null);
    try {
      const file = await content.mutateAsync(version.id);
      const url = URL.createObjectURL(new Blob([base64ToBytes(file.contentBase64) as BlobPart], { type: file.mediaType }));
      const link = document.createElement('a');
      link.href = url;
      link.download = file.fileName;
      link.click();
      // Revoked after the click has been handled, so Safari does not cancel the download.
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (e) {
      setRowError(version.id, errorMessage(e));
    }
  }

  const view = query.data;
  const rowProps = {
    role,
    busy: review.isPending,
    downloadingId: content.isPending ? content.variables : undefined,
    errors: rowErrors,
    onDownload: download,
    onVerify: (g: DocumentGroupDto, v: DocumentVersionDto) => void decide(g, v, 'verified'),
    onReject: (g: DocumentGroupDto, v: DocumentVersionDto) => setRejecting({ group: g, version: v }),
    onStartUpload: canUploadDocuments(role) ? startUpload : undefined,
  };

  return (
    <Section title="Documents">
      <div ref={wrapper}>
        <Disclosure summary={view ? `Checklist and files, ${summaryText(view)}` : 'Checklist and files'}>
          <div className="pb-1 pt-2">
            {open && query.isError && <Alert onRetry={() => void query.refetch()}>{errorMessage(query.error)}</Alert>}
            {open && !query.isError && !view && <Loading label="Loading documents…" />}
            {open && view && (
              <div className="flex flex-col gap-4">
                <p className="text-sm">
                  <span className="num font-medium">{summaryText(view)}</span>
                  <span className="ml-2 text-xs text-foreground/70">Checklist {view.checklistVersion}</span>
                </p>
                <div className="flex flex-col gap-4">
                  <div className="flex min-w-0 flex-col gap-4">
                    <div>
                      <h3 className="mb-2 text-sm font-semibold">Required documents</h3>
                      {view.required.length === 0 ? (
                        <p className="text-sm text-foreground/70">No documents are required for this case.</p>
                      ) : (
                        <ul className="flex flex-col gap-3">
                          {view.required.map((g) => (
                            <li key={g.documentType}><DocumentRow group={g} {...rowProps} /></li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {view.additional.length > 0 && (
                      <div>
                        <h3 className="text-sm font-semibold">Additional documents</h3>
                        <p className="mb-2 text-xs text-foreground/70">Not counted in the summary.</p>
                        <ul className="flex flex-col gap-3">
                          {view.additional.map((g) => (
                            <li key={g.documentType}><DocumentRow group={g} {...rowProps} /></li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                  {canUploadDocuments(role) && (
                    <div id="doc-upload" className="flex flex-col gap-3">
                      {uploadError && <Alert>{uploadError}</Alert>}
                      <div className="flex flex-col gap-3 rounded-md border border-border bg-muted/40 p-3">
                        <h3 className="text-sm font-semibold">Upload a document</h3>
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="doc-type" className="text-sm font-medium">Document type</label>
                          <Select id="doc-type" value={type} onChange={(e) => { typeTouched.current = true; setType(e.target.value as DocumentType); }}>
                            {DOCUMENT_TYPES.map((t) => <option key={t} value={t}>{DOCUMENT_TYPE_LABELS[t]}</option>)}
                          </Select>
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label htmlFor="doc-file" className="text-sm font-medium">Choose file</label>
                          <input id="doc-file" ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" aria-describedby="doc-file-hint" className={`${inputClass} h-auto min-h-11 py-2`} />
                          <p id="doc-file-hint" className="text-xs text-foreground/70">PDF, JPG or PNG, up to 5 MB</p>
                        </div>
                        <p className="text-xs text-foreground/70">A virus scan (simulated) runs before the file is saved.</p>
                        <Button className="min-h-11 w-full" onClick={() => void submitUpload()} disabled={upload.isPending}>
                          {upload.isPending ? 'Uploading…' : 'Upload'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </Disclosure>
      </div>
      <p role="status" aria-live="polite" className={announcement ? 'mt-2 text-sm font-medium' : 'sr-only'}>{announcement}</p>
      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(o) => {
          if (!o) {
            setRejecting(null);
            setReason('');
          }
        }}
        title="Reject this document?"
        description="The reason is recorded with this version and shown on the case."
        confirmLabel="Reject document"
        onConfirm={reject}
        pending={review.isPending || rejectReasonError(reason) !== null}
        confirmDescribedBy="reject-hint"
      >
        {rejecting && (
          <>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 rounded-md bg-muted p-3 text-sm">
              <div className="col-span-2">
                <dt className="text-foreground/70">Applicant</dt>
                <dd className="font-medium">{applicantName}</dd>
              </div>
              <div>
                <dt className="text-foreground/70">Document</dt>
                <dd className="font-medium">{rejecting.group.label}</dd>
              </div>
              <div>
                <dt className="text-foreground/70">Version</dt>
                <dd className="num font-medium">Version {rejecting.version.version}</dd>
              </div>
            </dl>
            <div className="mt-3 flex flex-col gap-1.5">
              <label htmlFor="reject-reason" className="text-sm font-medium">Reason (required)</label>
              <textarea id="reject-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} className={`${inputClass} h-auto py-2`} aria-describedby="reject-hint" />
              <p id="reject-hint" className="num text-sm text-foreground/80">{rejectReasonError(reason) ?? 'Ready to reject.'} {reason.trim().length} characters.</p>
            </div>
          </>
        )}
      </ConfirmDialog>
    </Section>
  );
}

interface RowProps {
  role: Role;
  busy: boolean;
  downloadingId: string | undefined;
  errors: Record<string, string>;
  onDownload: (v: DocumentVersionDto) => void;
  onVerify: (g: DocumentGroupDto, v: DocumentVersionDto) => void;
  onReject: (g: DocumentGroupDto, v: DocumentVersionDto) => void;
  /** Set for the loan officer: a Missing or Rejected row starts an upload of its own type. */
  onStartUpload: ((t: DocumentType) => void) | undefined;
}

function DocumentRow({ group, role, busy, downloadingId, errors, onDownload, onVerify, onReject, onStartUpload }: RowProps & { group: DocumentGroupDto }) {
  const latest = latestVersion(group);
  const reviewable = latest !== null && group.status !== 'missing' && canReviewVersion(role, group, latest);
  const name = group.label;
  // A proof of income whose check is not a match: Verify loses its weight and the officer can upload a corrected file (S5b).
  const flagged = latest !== null && incomeCheckNeedsReview(latest.incomeCheck);
  return (
    <div role="group" aria-label={name} className="rounded-md border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">{group.label}</h4>
        <StatusBadge status={statusWords(group.status)} />
      </div>
      {latest ? <VersionFacts version={latest} current /> : <p className="mt-2 text-sm text-foreground/70">Nothing uploaded yet.</p>}
      {(latest || (onStartUpload && (group.status === 'missing' || group.status === 'rejected'))) && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {latest && (
            <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={downloadingId === latest.id} onClick={() => onDownload(latest)} aria-label={`Download latest ${group.label} (version ${latest.version})`}>
              {downloadingId === latest.id ? 'Downloading…' : 'Download'}
            </Button>
          )}
          {onStartUpload && (group.status === 'missing' || group.status === 'rejected' || flagged) && (
            <Button variant={flagged ? 'outline' : undefined} className="min-h-11 w-full sm:w-auto" onClick={() => onStartUpload(group.documentType)} aria-label={`Upload ${group.label}`}>
              {group.status === 'missing' ? 'Upload' : 'Upload a new version'}
            </Button>
          )}
          {reviewable && latest && group.status !== 'verified' && (
            <Button variant={flagged ? 'outline' : undefined} className="min-h-11 w-full sm:w-auto" disabled={busy} onClick={() => onVerify(group, latest)} aria-label={`Verify ${group.label} version ${latest.version}`}>Verify</Button>
          )}
          {reviewable && latest && group.status !== 'rejected' && (
            <Button variant="outline" className="min-h-11 w-full sm:w-auto" disabled={busy} onClick={() => onReject(group, latest)} aria-label={`Reject ${group.label} version ${latest.version}`}>Reject</Button>
          )}
        </div>
      )}
      {reviewable && group.status === 'received' && <p className="mt-2 text-xs text-foreground/70">Your decision is recorded on this version. Uploading a new version starts the check again.</p>}
      {latest && errors[latest.id] && <div className="mt-3"><Alert>{errors[latest.id]}</Alert></div>}
      {group.versions.length > 0 && (
        <Disclosure summary={`Versions (${group.versions.length})`} className="mt-2">
          <ol className="flex flex-col gap-3 pb-1">
            {group.versions.map((v) => (
              <li key={v.id} className="rounded-md bg-muted/50 p-3">
                <p className="text-sm font-medium">
                  Version {v.version}
                  {v.id === latest?.id && <span className="ml-2 rounded bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent-ink">Latest</span>}
                </p>
                {/* The latest version's income check is shown in the row above; the list adds the checks of earlier versions. */}
                <VersionFacts version={v} current={false} incomeCheck={v.id !== latest?.id} />
                <Button variant="outline" className="mt-3 min-h-11 w-full sm:w-auto" disabled={downloadingId === v.id} onClick={() => onDownload(v)} aria-label={`Download ${group.label} version ${v.version}`}>
                  {downloadingId === v.id ? 'Downloading…' : 'Download'}
                </Button>
                {v.id !== latest?.id && errors[v.id] && <div className="mt-3"><Alert>{errors[v.id]}</Alert></div>}
              </li>
            ))}
          </ol>
        </Disclosure>
      )}
    </div>
  );
}

const CHECK_TONES: Record<Tone, string> = {
  neutral: 'bg-muted text-foreground',
  info: 'bg-info-soft text-info',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
};

/** The payslip income check of a proof of income version (S5b screens.md section 1). */
function IncomeCheckBlock({ check, current }: { check: IncomeCheckDto; current: boolean }) {
  const fmt = useFormat();
  const v = incomeCheckView(check, { current, money: fmt.money });
  const figures = check.statedMonthlyIncome !== null;
  const helpText = incomeCheckHelp(check);
  return (
    <div className="mt-2" role="group" aria-label="Income check">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium ${CHECK_TONES[v.tone]}`}>
          <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
          {v.label}
        </span>
        {v.currentLabel && <span className="rounded bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent-ink">{v.currentLabel}</span>}
        {!figures && <SimulatedLabel />}
      </div>
      {figures && (
        <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-foreground/70">Stated on the payslip</dt>
            <dd className="num font-medium">{v.statedText} <SimulatedLabel /></dd>
          </div>
          <div>
            <dt className="text-foreground/70">Declared by the applicant</dt>
            <dd className="num font-medium">{v.declaredText}</dd>
          </div>
          <div>
            <dt className="text-foreground/70">Difference</dt>
            <dd className="num font-medium">{v.differenceText}</dd>
          </div>
        </dl>
      )}
      {helpText && <p className="mt-2 text-xs text-foreground/70">{helpText}</p>}
    </div>
  );
}

function VersionFacts({ version: v, current = false, incomeCheck = true }: { version: DocumentVersionDto; current?: boolean; incomeCheck?: boolean }) {
  const fmt = useFormat();
  return (
    <div className="mt-2 space-y-0.5 text-sm">
      <p className="[overflow-wrap:anywhere]">
        {v.fileName} <span className="num text-foreground/70">{formatBytes(v.sizeBytes)}</span>
      </p>
      {incomeCheck && v.incomeCheck && <IncomeCheckBlock check={v.incomeCheck} current={current} />}
      {v.review && <p className="font-medium [overflow-wrap:anywhere]">{reviewLine(v.review)}, {fmt.dateTime(v.review.createdAt)}</p>}
      <p className="text-foreground/70">Uploaded by {v.uploadedByName}, {fmt.dateTime(v.createdAt)}</p>
      <p className="text-xs text-foreground/70">
        <span>Virus scan: clean</span><SimulatedLabel /> <span aria-hidden="true">&middot;</span> <span>Keep until {fmt.dateTime(v.retainUntil)}</span>
      </p>
    </div>
  );
}
