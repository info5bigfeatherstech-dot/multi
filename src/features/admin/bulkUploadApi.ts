import { apiClient, normalizeApiError } from '../../api/client';

export const CSV_MAX_BYTES = 10 * 1024 * 1024;
export const ZIP_MAX_BYTES = 500 * 1024 * 1024;
const IN_MEMORY_CLONE_MAX_BYTES = 32 * 1024 * 1024;

export type BulkImageMode = 'url' | 'zip';

export type BulkPreviewVariant = {
  rowNumber?: number;
  productCode?: string;
  isValid?: boolean;
  errors: string[];
  warnings: string[];
  hasImages?: boolean;
  imageCount?: number;
};

export type BulkPreviewProduct = {
  name: string;
  category: string;
  variantCount: number;
  productCode: string[];
  totalQuantity: number;
  imageUrlCount: number;
  hasErrors: boolean;
  errors: string[];
  variants: BulkPreviewVariant[];
};

export type BulkPreviewResult = {
  totalProducts: number;
  validCount: number;
  invalidCount: number;
  importBlocked: boolean;
  hasImageUrls: boolean;
  uploadType: string;
  downloadUrl: string | null;
  errorReportFileName: string | null;
  warning: string | null;
  preview: BulkPreviewProduct[];
};

export type BulkImportResult = {
  totalRows: number;
  uniqueProducts: number;
  insertedProducts: number;
  updatedProducts: number;
  failedCount: number;
  downloadUrl: string | null;
  errorReportFileName: string | null;
  imageMode: BulkImageMode;
  aborted: boolean;
  abortMessage: string | null;
};

export type BulkUploadApiError = Error & {
  status?: number;
  downloadUrl?: string | null;
  aborted?: boolean;
  failed?: number;
  totalRows?: number;
};

const PREVIEW_TIMEOUT_MS = 60_000;
const IMPORT_TIMEOUT_MS = 600_000;

export async function stabilizeUploadFile(file: File | null): Promise<File | null> {
  if (!file) return null;
  // Cloning a 500 MB ZIP would double browser RAM. Keep the original File for large uploads.
  if (file.size > IN_MEMORY_CLONE_MAX_BYTES) {
    return file;
  }
  const buffer = await file.arrayBuffer();
  const name = file.name || 'upload.bin';
  const type = file.type || 'application/octet-stream';
  return new File([buffer], name, { type, lastModified: Date.now() });
}

export function assertCsvFile(file: File): void {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
    throw new Error('Save the Excel template as CSV first. This upload accepts .csv only.');
  }
  if (!name.endsWith('.csv')) {
    throw new Error('Please upload a .csv file.');
  }
  if (file.size <= 0) {
    throw new Error('The CSV file is empty.');
  }
  if (file.size > CSV_MAX_BYTES) {
    throw new Error('CSV file must be 10 MB or smaller.');
  }
}

export function assertZipFile(file: File): void {
  const name = file.name.toLowerCase();
  if (!name.endsWith('.zip')) {
    throw new Error('Please upload a .zip file of product images.');
  }
  if (file.size <= 0) {
    throw new Error('The ZIP file is empty.');
  }
  if (file.size > ZIP_MAX_BYTES) {
    throw new Error('ZIP file must be 500 MB or smaller.');
  }
}

function wrapBulkError(err: unknown): BulkUploadApiError {
  const axiosErr = err as {
    response?: { status?: number; data?: any };
    code?: string;
    message?: string;
  };
  const data = axiosErr?.response?.data;
  let message =
    (typeof data?.message === 'string' && data.message) ||
    normalizeApiError(err);
  if (Array.isArray(data?.foundColumns) && data.foundColumns.length > 0) {
    message = `${message} Found columns: ${data.foundColumns.join(', ')}`;
  }
  const wrapped = new Error(message) as BulkUploadApiError;
  wrapped.status = axiosErr?.response?.status;
  wrapped.downloadUrl = data?.downloadUrl || null;
  wrapped.aborted = Boolean(data?.aborted);
  wrapped.failed = typeof data?.failed === 'number' ? data.failed : undefined;
  wrapped.totalRows = typeof data?.totalRows === 'number' ? data.totalRows : undefined;

  const raw = String(axiosErr?.message || '');
  if (/ERR_UPLOAD_FILE_CHANGED/i.test(raw) || /Upload.*changed/i.test(raw)) {
    wrapped.message =
      'Upload failed because the CSV/ZIP file changed on disk after you selected it. Re-select the files and try again.';
  } else if (axiosErr?.code === 'ECONNABORTED' || /timeout/i.test(raw)) {
    wrapped.message = 'Upload timed out. Keep this window open and retry with a smaller batch if needed.';
  }
  return wrapped;
}

function errorReportPath(urlOrName: string): string {
  const raw = String(urlOrName || '').trim();
  const marker = '/admin/products/download-error-report/';
  const idx = raw.indexOf(marker);
  const fileName = idx !== -1 ? raw.slice(idx + marker.length) : raw.split('/').pop() || '';
  if (
    !fileName ||
    !fileName.endsWith('.csv') ||
    fileName.includes('..') ||
    fileName.includes('/') ||
    fileName.includes('\\') ||
    !(fileName.startsWith('failed-import-') || fileName.startsWith('failed-upload-'))
  ) {
    throw new Error('Invalid error report file.');
  }
  return `/admin/products/download-error-report/${encodeURIComponent(fileName)}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const downloadUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = downloadUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(downloadUrl);
}

async function blobErrorMessage(blob: Blob): Promise<string | null> {
  if (!blob) return null;
  const type = String(blob.type || '');
  if (!type.includes('json') && !type.includes('text') && blob.size > 2048) return null;
  try {
    const text = await blob.text();
    const parsed = JSON.parse(text);
    return parsed?.message || parsed?.error || null;
  } catch {
    return null;
  }
}

function normalizePreview(data: any): BulkPreviewResult {
  const summary = data?.summary || {};
  const rawProducts = Array.isArray(data?.products) ? data.products : [];
  const invalidCount =
    summary.invalidProducts ?? rawProducts.filter((p: any) => p.hasErrors).length;
  const validCount =
    summary.validProducts ?? rawProducts.filter((p: any) => !p.hasErrors).length;

  return {
    totalProducts: summary.totalProducts ?? rawProducts.length,
    validCount,
    invalidCount,
    importBlocked: Boolean(summary.importBlocked ?? invalidCount > 0),
    hasImageUrls: rawProducts.some(
      (p: any) =>
        p.hasImages ||
        (p.variants || []).some((v: any) => v.hasImages || (v.imageCount || 0) > 0)
    ),
    uploadType: data?.uploadType || 'CSV only',
    downloadUrl: data?.downloadUrl || null,
    errorReportFileName: data?.errorReportFileName || null,
    warning: data?.warning || null,
    preview: rawProducts.map((p: any) => ({
      name: p.name || 'Unknown',
      category: p.category || '',
      variantCount: p.variantCount ?? (p.variants || []).length,
      productCode: (p.variants || []).map((v: any) => v.productCode).filter(Boolean),
      totalQuantity: p.totalQuantity ?? 0,
      imageUrlCount:
        p.variants?.reduce((sum: number, v: any) => sum + (v.imageCount || 0), 0) ??
        (p.hasImages ? 1 : 0),
      hasErrors: Boolean(p.hasErrors),
      errors: p.errors || p.productErrors || [],
      variants: (p.variants || []).map((v: any) => ({
        rowNumber: v.rowNumber,
        productCode: v.productCode,
        isValid: v.isValid,
        errors: v.errors || [],
        warnings: v.warnings || [],
        hasImages: v.hasImages,
        imageCount: v.imageCount,
      })),
    })),
  };
}

function normalizeImportResult(data: any, mode: BulkImageMode): BulkImportResult {
  const inserted = data?.inserted ?? data?.successful ?? 0;
  const updated = data?.updated ?? 0;
  const failed = data?.failed ?? 0;
  return {
    totalRows: data?.totalRows ?? data?.total ?? inserted + updated + failed,
    uniqueProducts: data?.uniqueProducts ?? inserted + updated + failed,
    insertedProducts: inserted,
    updatedProducts: updated,
    failedCount: failed,
    downloadUrl: data?.downloadUrl || null,
    errorReportFileName: data?.errorReportFileName || null,
    imageMode: mode,
    aborted: Boolean(data?.aborted),
    abortMessage: data?.aborted ? data?.message || null : null,
  };
}

export const adminBulkUploadApi = {
  downloadTemplate: async () => {
    try {
      const res = await apiClient.get('/admin/products/bulk-upload-template', {
        responseType: 'blob',
        timeout: PREVIEW_TIMEOUT_MS,
      });
      const blob = res.data as Blob;
      const errMsg = await blobErrorMessage(blob);
      if (errMsg) throw new Error(errMsg);
      triggerBlobDownload(
        new Blob([blob], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        'bulk_upload_template.xlsx'
      );
    } catch (err) {
      const data = (err as any)?.response?.data;
      if (data instanceof Blob) {
        const msg = await blobErrorMessage(data);
        if (msg) throw new Error(msg);
      }
      throw wrapBulkError(err);
    }
  },

  downloadErrorReport: async (urlOrName: string) => {
    try {
      const path = errorReportPath(urlOrName);
      const res = await apiClient.get(path, {
        responseType: 'blob',
        timeout: PREVIEW_TIMEOUT_MS,
      });
      const blob = res.data as Blob;
      const errMsg = await blobErrorMessage(blob);
      if (errMsg) throw new Error(errMsg);
      const filename = path.split('/').pop() || `error-report-${Date.now()}.csv`;
      triggerBlobDownload(new Blob([blob], { type: 'text/csv' }), filename);
    } catch (err) {
      const data = (err as any)?.response?.data;
      if (data instanceof Blob) {
        const msg = await blobErrorMessage(data);
        if (msg) throw new Error(msg);
      }
      throw wrapBulkError(err);
    }
  },

  previewCsv: async (
    file: File,
    mode: BulkImageMode = 'zip',
    onProgress?: (pct: number) => void
  ) => {
    assertCsvFile(file);
    try {
      const fd = new FormData();
      fd.append('csvFile', file);
      // URL imports must use the same validator as /import-csv.
      // ZIP imports preview CSV-only; ZIP folders are checked at import time.
      const previewPath =
        mode === 'url'
          ? '/admin/products/preview-import-csv'
          : '/admin/products/preview-csv';
      const res = await apiClient.post(previewPath, fd, {
        timeout: PREVIEW_TIMEOUT_MS,
        onUploadProgress: (event) => {
          if (event.total && onProgress) {
            onProgress(Math.round((event.loaded / event.total) * 100));
          }
        },
      });
      return normalizePreview(res.data);
    } catch (err) {
      throw wrapBulkError(err);
    }
  },

  importWithUrls: async (file: File, onProgress?: (pct: number) => void) => {
    assertCsvFile(file);
    try {
      const fd = new FormData();
      fd.append('csvFile', file);
      fd.append('imageMode', 'url');
      const res = await apiClient.post('/admin/products/import-csv', fd, {
        timeout: IMPORT_TIMEOUT_MS,
        onUploadProgress: (event) => {
          if (event.total && onProgress) {
            onProgress(Math.round((event.loaded / event.total) * 40));
          }
        },
      });
      return normalizeImportResult(res.data, 'url');
    } catch (err) {
      const wrapped = wrapBulkError(err);
      if (wrapped.aborted || wrapped.downloadUrl) {
        return {
          ...normalizeImportResult(
            {
              totalRows: wrapped.totalRows,
              inserted: 0,
              updated: 0,
              failed: wrapped.failed ?? 0,
              downloadUrl: wrapped.downloadUrl,
              aborted: true,
              message: wrapped.message,
            },
            'url'
          ),
        };
      }
      throw wrapped;
    }
  },

  importWithZip: async (
    csvFile: File,
    zipFile: File,
    onProgress?: (pct: number) => void
  ) => {
    assertCsvFile(csvFile);
    assertZipFile(zipFile);
    try {
      const fd = new FormData();
      fd.append('csvFile', csvFile);
      fd.append('imagesZip', zipFile);
      fd.append('imageMode', 'zip');
      const res = await apiClient.post('/admin/products/bulk-new-products', fd, {
        timeout: IMPORT_TIMEOUT_MS,
        onUploadProgress: (event) => {
          if (event.total && onProgress) {
            onProgress(Math.round((event.loaded / event.total) * 60));
          }
        },
      });
      return normalizeImportResult(res.data, 'zip');
    } catch (err) {
      const wrapped = wrapBulkError(err);
      if (wrapped.aborted || wrapped.downloadUrl) {
        return normalizeImportResult(
          {
            totalRows: wrapped.totalRows,
            successful: 0,
            failed: wrapped.failed ?? 0,
            downloadUrl: wrapped.downloadUrl,
            aborted: true,
            message: wrapped.message,
          },
          'zip'
        );
      }
      throw wrapped;
    }
  },
};
