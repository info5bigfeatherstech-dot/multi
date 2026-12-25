import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Link2,
  Loader2,
  Package,
  UploadCloud,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  adminBulkUploadApi,
  assertCsvFile,
  assertZipFile,
  stabilizeUploadFile,
  type BulkImageMode,
  type BulkImportResult,
  type BulkPreviewResult,
} from '../../bulkUploadApi';

type WizardStep = 'mode' | 'upload' | 'preview' | 'zip' | 'importing' | 'result';

interface BulkUploadWizardProps {
  variant?: 'modal' | 'page';
  onClose?: () => void;
  onImported?: () => void;
}

const fmt = (n: number) => Number(n || 0).toLocaleString();

function useSimulatedProgress(active: boolean, uploadPct: number) {
  const [displayPct, setDisplayPct] = useState(uploadPct);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef(0);

  useEffect(() => {
    setDisplayPct(uploadPct);
  }, [uploadPct]);

  useEffect(() => {
    if (!active) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    startRef.current = performance.now();
    const startVal = uploadPct;
    const tick = (now: number) => {
      const elapsed = now - startRef.current;
      const progress = 1 - Math.exp(-elapsed / 90000);
      setDisplayPct(Math.round(Math.min(95, startVal + (95 - startVal) * progress)));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [active, uploadPct]);

  return displayPct;
}

const ProgressBar = ({ pct, color = 'bg-indigo-500' }: { pct: number; color?: string }) => (
  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
    <div
      className={`h-2 rounded-full transition-all duration-500 ${color}`}
      style={{ width: `${Math.min(100, pct)}%` }}
    />
  </div>
);

const DropZone = ({
  accept,
  label,
  hint,
  file,
  disabled,
  onFile,
}: {
  accept: string;
  label: string;
  hint: string;
  file: File | null;
  disabled?: boolean;
  onFile: (file: File) => void;
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  return (
    <div
      onClick={() => !disabled && inputRef.current?.click()}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const next = e.dataTransfer.files[0];
        if (next && !disabled) onFile(next);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDrag(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setDrag(false);
      }}
      className={`relative border-2 border-dashed rounded-xl p-6 text-center transition-all ${
        disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'
      } ${
        drag
          ? 'border-indigo-400 bg-indigo-50'
          : file
            ? 'border-emerald-400 bg-emerald-50'
            : 'border-slate-200 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/40'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.files?.[0];
          if (next) onFile(next);
          e.target.value = '';
        }}
      />
      <div className="flex justify-center mb-2">
        {file ? (
          <CheckCircle2 className="w-8 h-8 text-emerald-600" />
        ) : (
          <UploadCloud className="w-8 h-8 text-slate-400" />
        )}
      </div>
      {file ? (
        <p className="text-sm font-medium text-emerald-700 truncate">
          {file.name}{' '}
          <span className="text-emerald-500">({(file.size / 1024 / 1024).toFixed(1)} MB)</span>
        </p>
      ) : (
        <>
          <p className="text-sm font-semibold text-slate-700">{label}</p>
          <p className="text-xs text-slate-400 mt-1">{hint}</p>
        </>
      )}
    </div>
  );
};

export const BulkUploadWizard: React.FC<BulkUploadWizardProps> = ({
  variant = 'modal',
  onClose,
  onImported,
}) => {
  const [step, setStep] = useState<WizardStep>('mode');
  const [imageMode, setImageMode] = useState<BulkImageMode | null>(null);
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [fileBusy, setFileBusy] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [csvPct, setCsvPct] = useState(0);
  const [importPct, setImportPct] = useState(0);
  const [previewData, setPreviewData] = useState<BulkPreviewResult | null>(null);
  const [csvError, setCsvError] = useState('');
  const [importError, setImportError] = useState('');
  const [result, setResult] = useState<BulkImportResult | null>(null);
  const [templateDownloading, setTemplateDownloading] = useState(false);
  const importedRef = useRef(false);

  const displayImportPct = useSimulatedProgress(importing, importPct);
  const displayCsvPct = useSimulatedProgress(previewing, csvPct);
  const busy = previewing || importing || fileBusy;
  const importBlocked = Boolean(
    previewData?.importBlocked || (previewData?.invalidCount || 0) > 0 || !previewData?.validCount
  );

  const resetFlow = useCallback(() => {
    setStep('mode');
    setImageMode(null);
    setCsvFile(null);
    setZipFile(null);
    setPreviewData(null);
    setCsvError('');
    setImportError('');
    setResult(null);
    setCsvPct(0);
    setImportPct(0);
    importedRef.current = false;
  }, []);

  const handleClose = () => {
    if (importing) {
      toast.error('Import is running. Keep this window open until it finishes.');
      return;
    }
    resetFlow();
    onClose?.();
  };

  const pickCsv = async (file: File) => {
    setFileBusy(true);
    setCsvError('');
    try {
      assertCsvFile(file);
      const stable = await stabilizeUploadFile(file);
      setCsvFile(stable);
      setPreviewData(null);
      setZipFile(null);
    } catch (err: any) {
      setCsvFile(null);
      setCsvError(err?.message || 'Could not read CSV file.');
      toast.error(err?.message || 'Could not read CSV file.');
    } finally {
      setFileBusy(false);
    }
  };

  const pickZip = async (file: File) => {
    setFileBusy(true);
    setImportError('');
    try {
      assertZipFile(file);
      const stable = await stabilizeUploadFile(file);
      setZipFile(stable);
    } catch (err: any) {
      setZipFile(null);
      setImportError(err?.message || 'Could not read ZIP file.');
      toast.error(err?.message || 'Could not read ZIP file.');
    } finally {
      setFileBusy(false);
    }
  };

  const handleDownloadTemplate = async () => {
    if (templateDownloading) return;
    setTemplateDownloading(true);
    const toastId = toast.loading('Generating template...');
    try {
      await adminBulkUploadApi.downloadTemplate();
      toast.success('Template downloaded. Fill it, then Save As CSV before upload.', { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to download template.', { id: toastId });
    } finally {
      setTemplateDownloading(false);
    }
  };

  const handleDownloadReport = async (url?: string | null) => {
    if (!url) return;
    const toastId = toast.loading('Downloading error report...');
    try {
      await adminBulkUploadApi.downloadErrorReport(url);
      toast.success('Error report downloaded.', { id: toastId });
    } catch (err: any) {
      toast.error(err?.message || 'Failed to download error report.', { id: toastId });
    }
  };

  const handlePreview = async () => {
    if (!csvFile) {
      toast.error('Please select a CSV file first.');
      return;
    }
    setPreviewing(true);
    setCsvError('');
    setCsvPct(0);
    try {
      const data = await adminBulkUploadApi.previewCsv(csvFile, imageMode || 'zip', setCsvPct);
      setPreviewData(data);
      setStep('preview');
    } catch (err: any) {
      const message = err?.message || 'CSV preview failed.';
      setCsvError(message);
      toast.error(message);
    } finally {
      setPreviewing(false);
    }
  };

  const finishImport = (data: BulkImportResult) => {
    setResult(data);
    setStep('result');
    if (data.failedCount === 0 && !data.aborted) {
      const saved = data.insertedProducts + data.updatedProducts;
      toast.success(`Import complete — ${fmt(saved)} product${saved === 1 ? '' : 's'} saved.`);
      if (!importedRef.current) {
        importedRef.current = true;
        onImported?.();
      }
    } else {
      toast.error(data.abortMessage || 'Import blocked. Nothing from this batch was listed.');
    }
  };

  const handleUrlImport = async () => {
    if (!csvFile || importBlocked) return;
    setImporting(true);
    setImportError('');
    setImportPct(0);
    setStep('importing');
    try {
      const data = await adminBulkUploadApi.importWithUrls(csvFile, setImportPct);
      finishImport(data);
    } catch (err: any) {
      const message = err?.message || 'CSV import failed.';
      setImportError(message);
      setStep('preview');
      toast.error(message);
    } finally {
      setImporting(false);
    }
  };

  const handleZipImport = async () => {
    if (!csvFile || !zipFile || importBlocked) return;
    setImporting(true);
    setImportError('');
    setImportPct(0);
    setStep('importing');
    try {
      const data = await adminBulkUploadApi.importWithZip(csvFile, zipFile, setImportPct);
      finishImport(data);
    } catch (err: any) {
      const message = err?.message || 'ZIP import failed.';
      setImportError(message);
      setStep('zip');
      toast.error(message);
    } finally {
      setImporting(false);
    }
  };

  const steps =
    imageMode === 'zip'
      ? ['Choose mode', 'Upload CSV', 'Preview', 'Upload ZIP', 'Done']
      : ['Choose mode', 'Upload CSV', 'Preview', 'Done'];
  const stepIndexMap: Record<WizardStep, number> = {
    mode: 0,
    upload: 1,
    preview: 2,
    zip: 3,
    importing: imageMode === 'zip' ? 4 : 3,
    result: imageMode === 'zip' ? 4 : 3,
  };
  const currentStepIdx = stepIndexMap[step] ?? 0;
  const progressColor = imageMode === 'zip' ? 'bg-violet-500' : 'bg-indigo-500';

  const body = (
    <div className={variant === 'modal' ? 'flex flex-col max-h-[90vh]' : 'flex flex-col'}>
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Bulk Product Upload</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Preview the CSV first. Import is blocked if any row or ZIP folder is invalid.
          </p>
        </div>
        {variant === 'modal' && (
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {step !== 'mode' && (
        <div className="px-6 py-3 border-b border-slate-50 flex items-center gap-2">
          {steps.map((label, i) => {
            const done = i < currentStepIdx;
            const active = i === currentStepIdx;
            return (
              <React.Fragment key={label}>
                <div
                  className={`flex items-center gap-1.5 text-xs font-medium ${
                    done ? 'text-emerald-600' : active ? 'text-indigo-700' : 'text-slate-300'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      done
                        ? 'bg-emerald-500 text-white'
                        : active
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-400'
                    }`}
                  >
                    {done ? '✓' : i + 1}
                  </span>
                  <span className="hidden sm:block">{label}</span>
                </div>
                {i < steps.length - 1 && (
                  <div className={`flex-1 h-px ${done ? 'bg-emerald-200' : 'bg-slate-100'}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
        {step === 'mode' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-indigo-50 border border-indigo-100 rounded-xl">
              <div className="space-y-0.5">
                <h4 className="text-sm font-semibold text-indigo-900">Need the official template?</h4>
                <p className="text-xs text-indigo-700">
                  Download the Excel template, fill it, then Save As CSV. Headers must stay exactly as given.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={templateDownloading}
                className="flex-shrink-0 flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg disabled:opacity-50"
              >
                {templateDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                Download Excel Template
              </button>
            </div>

            <p className="text-sm text-slate-600 font-medium">How are you providing product images?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => {
                  resetFlow();
                  setImageMode('url');
                  setStep('upload');
                }}
                className="border-2 border-slate-200 rounded-2xl p-5 text-left hover:border-indigo-400 hover:bg-indigo-50/40"
              >
                <Link2 className="w-7 h-7 text-indigo-600 mb-3" />
                <div className="font-semibold text-slate-800 mb-1">Image URLs in CSV</div>
                <div className="text-xs text-slate-500 leading-relaxed">
                  The `images` column already has comma-separated image URLs. Upload only the CSV.
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  resetFlow();
                  setImageMode('zip');
                  setStep('upload');
                }}
                className="border-2 border-slate-200 rounded-2xl p-5 text-left hover:border-violet-400 hover:bg-violet-50/40"
              >
                <Package className="w-7 h-7 text-violet-600 mb-3" />
                <div className="font-semibold text-slate-800 mb-1">Upload images separately</div>
                <div className="text-xs text-slate-500 leading-relaxed">
                  Images are in a ZIP. Each folder name must match the row `productCode`.
                </div>
              </button>
            </div>

            <div className="bg-slate-50 rounded-xl p-4 text-xs text-slate-500 leading-relaxed border border-slate-100">
              Required columns include `name`, `title`, `category`, `basePrice`, and `productCode`.
              Multi-variant products use `1001-1`, `1001-2`. One invalid row blocks the whole batch.
            </div>
          </div>
        )}

        {step === 'upload' && (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2">
              {imageMode === 'url'
                ? 'Mode: Image URLs in CSV. Keep an images column with http(s) URLs.'
                : 'Mode: Separate ZIP images. Preview the CSV first, then upload the ZIP.'}
            </p>
            <DropZone
              accept=".csv,text/csv"
              label="Drop your CSV file"
              hint="CSV only, max 10 MB. Excel files must be saved as CSV."
              file={csvFile}
              onFile={pickCsv}
              disabled={busy}
            />
            {csvError && <p className="text-xs text-red-600 bg-red-50 rounded-lg px-3 py-2">{csvError}</p>}
            {previewing && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Validating CSV…</span>
                  <span>{displayCsvPct}%</span>
                </div>
                <ProgressBar pct={displayCsvPct} color={progressColor} />
              </div>
            )}
          </div>
        )}

        {step === 'preview' && previewData && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Total products', value: previewData.totalProducts, color: 'text-slate-800' },
                { label: 'Valid', value: previewData.validCount, color: 'text-emerald-700' },
                { label: 'Has errors', value: previewData.invalidCount, color: 'text-red-600' },
              ].map(({ label, value, color }) => (
                <div key={label} className="bg-slate-50 rounded-xl p-3 text-center border border-slate-100">
                  <div className={`text-2xl font-bold ${color}`}>{fmt(value)}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{label}</div>
                </div>
              ))}
            </div>

            {imageMode === 'url' && previewData.hasImageUrls && (
              <div className="bg-indigo-50 border border-indigo-100 rounded-lg px-3 py-2 text-xs text-indigo-700">
                Image URLs detected. They will be downloaded and uploaded on import.
              </div>
            )}
            {imageMode === 'url' && !previewData.hasImageUrls && (
              <div className="bg-amber-50 border border-amber-100 rounded-lg px-3 py-2 text-xs text-amber-700">
                No image URLs found. Products can import without images in URL mode. Use ZIP mode if every variant must have photos.
              </div>
            )}

            <div className="border border-slate-100 rounded-xl overflow-hidden">
              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 border-b border-slate-100 sticky top-0">
                    <tr>
                      {['Product', 'Category', 'Variants', 'Product Codes', 'Qty', 'Images', 'Status'].map((h) => (
                        <th key={h} className="py-2 px-3 text-xs font-semibold text-slate-500 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewData.preview.map((product, i) => {
                      const productErrors = (product.errors || []).map((text) => ({ text, productCode: '' }));
                      const variantErrors = (product.variants || []).flatMap((v) =>
                        (v.errors || []).map((text) => ({ text, productCode: v.productCode || '' }))
                      );
                      const warnings = (product.variants || []).flatMap((v) =>
                        (v.warnings || []).map((text) => ({ text, productCode: v.productCode || '' }))
                      );
                      const allErrors = [...productErrors, ...variantErrors];
                      return (
                        <tr key={`${product.name}-${i}`} className={`border-b border-slate-50 ${product.hasErrors ? 'bg-red-50/30' : ''}`}>
                          <td className="py-2 px-3 text-xs font-medium text-slate-800 max-w-[140px] truncate">{product.name}</td>
                          <td className="py-2 px-3 text-xs text-slate-500">{product.category}</td>
                          <td className="py-2 px-3 text-xs text-center">{product.variantCount}</td>
                          <td className="py-2 px-3 text-xs text-slate-500 max-w-[120px] truncate">{product.productCode.join(', ')}</td>
                          <td className="py-2 px-3 text-xs text-center">{fmt(product.totalQuantity)}</td>
                          <td className="py-2 px-3 text-xs text-center">
                            {imageMode === 'url' ? product.imageUrlCount || '—' : 'ZIP'}
                          </td>
                          <td className="py-2 px-3 align-top">
                            {product.hasErrors ? (
                              <div className="space-y-1 max-w-[360px]">
                                {allErrors.map((err, idx) => (
                                  <div key={idx} className="text-[11px] leading-snug text-red-600 break-words">
                                    {err.productCode ? <span className="font-mono">[{err.productCode}] </span> : null}
                                    {err.text}
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-xs text-emerald-600">OK</span>
                            )}
                            {warnings.map((w, idx) => (
                              <div key={`w-${idx}`} className="text-[11px] leading-snug text-amber-700 break-words">
                                {w.productCode ? <span className="font-mono">[{w.productCode}] </span> : null}
                                {w.text}
                              </div>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {previewData.invalidCount > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                  {previewData.invalidCount} product(s) have validation errors. Import is blocked until every row is fixed.
                </p>
                {previewData.downloadUrl && (
                  <button
                    type="button"
                    onClick={() => handleDownloadReport(previewData.downloadUrl)}
                    className="text-xs font-medium px-3 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700"
                  >
                    Download error report (CSV)
                  </button>
                )}
              </div>
            )}
            {previewData.warning && previewData.invalidCount === 0 && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                {previewData.warning}
              </p>
            )}
          </div>
        )}

        {step === 'zip' && (
          <div className="space-y-4">
            {previewData && (
              <div className="bg-violet-50 border border-violet-100 rounded-lg px-3 py-2 text-xs text-violet-700 space-y-1">
                <p>
                  Ready to import {previewData.validCount} product(s). ZIP folder names must match each productCode.
                  If any folder is missing, nothing will be listed.
                </p>
                <p>After selecting files, do not open or re-save them until upload finishes.</p>
              </div>
            )}
            <DropZone
              accept=".zip,application/zip"
              label="Drop your ZIP file of product images"
              hint="Max 500 MB. One folder per productCode."
              file={zipFile}
              onFile={pickZip}
              disabled={busy}
            />
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 text-xs text-slate-600 space-y-2">
              <p className="font-semibold text-slate-700">ZIP folder structure:</p>
              <pre className="font-mono text-slate-500 leading-relaxed bg-white rounded-lg p-3 border border-slate-100 text-[11px]">
{`images.zip
├── 665563/
│   ├── front.jpg
│   └── back.jpg
├── 1001-1/
│   └── photo1.webp
└── 1001-2/
    └── main.jpg`}
              </pre>
              <p className="text-slate-400">Supported: JPG, PNG, GIF, WEBP. Leave the CSV images column blank.</p>
            </div>
            {importError && (
              <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{importError}</p>
            )}
          </div>
        )}

        {step === 'importing' && (
          <div className="py-8 text-center space-y-4">
            <Loader2 className="w-10 h-10 animate-spin text-indigo-600 mx-auto" />
            <p className="font-semibold text-slate-800">Importing products…</p>
            <p className="text-xs text-slate-400 max-w-xs mx-auto">
              {imageMode === 'url'
                ? 'Downloading image URLs and saving products. This may take a few minutes.'
                : 'Extracting ZIP, matching productCode folders, and uploading images…'}
            </p>
            <div className="max-w-xs mx-auto space-y-2">
              <ProgressBar pct={displayImportPct} color={progressColor} />
              <div className="flex justify-between text-xs text-slate-400">
                <span>
                  {displayImportPct < 40
                    ? 'Uploading file…'
                    : displayImportPct < 70
                      ? 'Processing products…'
                      : displayImportPct < 90
                        ? 'Uploading images…'
                        : 'Finishing up…'}
                </span>
                <span>{displayImportPct}%</span>
              </div>
            </div>
            <p className="text-xs text-slate-300">Do not close this window.</p>
          </div>
        )}

        {step === 'result' && result && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Total rows', value: result.totalRows, color: 'text-slate-800' },
                { label: 'Inserted', value: result.insertedProducts, color: 'text-emerald-700' },
                { label: 'Updated', value: result.updatedProducts, color: 'text-indigo-700' },
                { label: 'Failed', value: result.failedCount, color: 'text-red-600' },
              ].map(({ label, value, color }) => (
                <div key={label} className="bg-slate-50 rounded-xl p-3 text-center border border-slate-100">
                  <div className={`text-2xl font-bold ${color}`}>{fmt(value)}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{label}</div>
                </div>
              ))}
            </div>

            {result.failedCount === 0 && !result.aborted ? (
              <div className="bg-emerald-50 border border-emerald-100 rounded-lg px-3 py-2 text-xs text-emerald-700 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" />
                All products imported successfully. Catalog has been refreshed.
              </div>
            ) : (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-red-800">Upload blocked — nothing was listed</p>
                    <p className="text-xs text-red-700 leading-relaxed">
                      {result.abortMessage ||
                        'No products from this batch were saved and no images were uploaded. Download the error report, fix every row, then retry the full file.'}
                    </p>
                  </div>
                </div>
                {result.downloadUrl && (
                  <button
                    type="button"
                    onClick={() => handleDownloadReport(result.downloadUrl)}
                    className="text-sm font-medium px-4 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700"
                  >
                    Download error report (CSV)
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={variant === 'modal' ? handleClose : resetFlow}
          className="text-sm text-slate-400 hover:text-slate-600"
        >
          {step === 'result' ? 'Close' : 'Cancel'}
        </button>

        <div className="flex items-center gap-2">
          {step === 'upload' && (
            <button
              type="button"
              onClick={() => setStep('mode')}
              className="text-sm px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              Back
            </button>
          )}
          {step === 'preview' && (
            <button
              type="button"
              onClick={() => setStep('upload')}
              className="text-sm px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              Back
            </button>
          )}
          {step === 'zip' && (
            <button
              type="button"
              onClick={() => setStep('preview')}
              className="text-sm px-4 py-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
            >
              Back
            </button>
          )}

          {step === 'upload' && (
            <button
              type="button"
              disabled={!csvFile || busy}
              onClick={handlePreview}
              className={`text-sm px-5 py-2 rounded-lg text-white font-medium disabled:opacity-40 ${
                imageMode === 'zip' ? 'bg-violet-600 hover:bg-violet-700' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {previewing || fileBusy ? 'Validating…' : 'Preview'}
            </button>
          )}

          {step === 'preview' && imageMode === 'url' && (
            <button
              type="button"
              disabled={busy || importBlocked}
              onClick={handleUrlImport}
              className="text-sm px-5 py-2 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700 disabled:opacity-40"
            >
              {importBlocked
                ? 'Fix errors to import'
                : `Import ${previewData?.validCount || 0} product${previewData?.validCount === 1 ? '' : 's'}`}
            </button>
          )}

          {step === 'preview' && imageMode === 'zip' && (
            <button
              type="button"
              disabled={busy || importBlocked}
              onClick={() => setStep('zip')}
              className="text-sm px-5 py-2 rounded-lg bg-violet-600 text-white font-medium hover:bg-violet-700 disabled:opacity-40"
            >
              {importBlocked ? 'Fix errors first' : 'Next: Upload ZIP'}
            </button>
          )}

          {step === 'zip' && (
            <button
              type="button"
              disabled={!zipFile || !csvFile || busy || importBlocked}
              onClick={handleZipImport}
              className="text-sm px-5 py-2 rounded-lg bg-violet-600 text-white font-medium hover:bg-violet-700 disabled:opacity-40"
            >
              {importing ? 'Importing…' : fileBusy ? 'Preparing…' : `Import ${previewData?.validCount || 0} products`}
            </button>
          )}

          {step === 'result' && (
            <button
              type="button"
              onClick={resetFlow}
              className="text-sm px-5 py-2 rounded-lg bg-indigo-600 text-white font-medium hover:bg-indigo-700"
            >
              Import another batch
            </button>
          )}
        </div>
      </div>
    </div>
  );

  if (variant === 'page') {
    return <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">{body}</div>;
  }
  return body;
};

export default BulkUploadWizard;
