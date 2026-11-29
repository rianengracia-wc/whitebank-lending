import { createHash } from 'node:crypto';
import type { DocumentGroupDto, DocumentType, DocumentVersionDto, DocumentsViewDto } from '@whitebank/core';
import { S3Ctx, S3User, call, created, newApplicant } from '../s3/s3-support';

export * from '../s3/s3-support';
export { boot3 as boot5 } from '../s3/s3-support';
export { approveCase } from '../f2/f2-support';

export const MIB = 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 5 * MIB;
export const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

/** Minimal valid files, recognised by their content signature. `tag` makes each file's bytes unique. */
export const pdf = (tag = 'a'): Buffer => Buffer.from(`%PDF-1.4\n% ${tag}\n%%EOF`);
export const png = (tag = 'a'): Buffer => Buffer.concat([Buffer.from('89504E470D0A1A0A', 'hex'), Buffer.from(tag)]);
export const jpeg = (tag = 'a'): Buffer => Buffer.concat([Buffer.from('FFD8FF', 'hex'), Buffer.from(tag)]);
/** A valid PDF of exactly `size` bytes. */
export const pdfOfSize = (size: number): Buffer => {
  const base = pdf('size');
  return Buffer.concat([base, Buffer.alloc(size - base.length, 0x20)]);
};
export const sha256 = (b: Buffer): string => createHash('sha256').update(b).digest('hex');
let n = 0;
export const uniquePdf = (): Buffer => pdf(`u${++n}-${Date.now()}`);

export const upload = (ctx: S3Ctx, id: string, documentType: string, bytes: Buffer | string, fileName = 'file.pdf', user: S3User = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/documents`, ctx.tokens[user], {
    documentType,
    fileName,
    contentBase64: typeof bytes === 'string' ? bytes : bytes.toString('base64'),
  });

export const view = (ctx: S3Ctx, id: string, user: S3User = 'paolo') => call(ctx, 'get', `/applications/${id}/documents`, ctx.tokens[user]);
export const viewOk = async (ctx: S3Ctx, id: string): Promise<DocumentsViewDto> => {
  const res = await view(ctx, id);
  expect(res.status).toBe(200);
  return res.body as DocumentsViewDto;
};
export const review = (ctx: S3Ctx, id: string, versionId: string, body: unknown, user: S3User | null = 'paolo') =>
  call(ctx, 'post', `/applications/${id}/documents/${versionId}/review`, user === null ? undefined : ctx.tokens[user], body);
export const download = (ctx: S3Ctx, id: string, versionId: string, user: S3User = 'paolo') =>
  call(ctx, 'get', `/applications/${id}/documents/${versionId}/content`, ctx.tokens[user]);

export interface HistoryRow {
  actorName: string;
  action: string;
  fromStatus: string;
  toStatus: string;
  note: unknown;
  simulated: boolean;
  createdAt: string;
}
export const history = async (ctx: S3Ctx, id: string): Promise<HistoryRow[]> =>
  (await call(ctx, 'get', `/applications/${id}/history`, ctx.tokens.paolo)).body as HistoryRow[];

/** Uploads and returns the stored version (asserts 201). */
export async function put(ctx: S3Ctx, id: string, type: DocumentType, bytes: Buffer = uniquePdf(), fileName = 'file.pdf'): Promise<DocumentVersionDto> {
  const res = await upload(ctx, id, type, bytes, fileName);
  expect(res.status).toBe(201);
  return res.body as DocumentVersionDto;
}

export const group = (v: DocumentsViewDto, type: DocumentType): DocumentGroupDto | undefined =>
  [...v.required, ...v.additional].find((g) => g.documentType === type);
export const requiredTypes = (v: DocumentsViewDto): string[] => v.required.map((g) => g.documentType).sort();

/** A new Maria-style case (PHP 150,000.00 unless overridden) created through the API. */
export const newCase = async (ctx: S3Ctx, over: Record<string, unknown> = {}): Promise<string> => (await created(ctx, await newApplicant(ctx), over)).id;

export const versionRows = async (ctx: S3Ctx, id: string): Promise<number> =>
  (await ctx.ds.query(`SELECT count(*)::int AS n FROM document_versions WHERE application_id = $1`, [id]))[0].n;
