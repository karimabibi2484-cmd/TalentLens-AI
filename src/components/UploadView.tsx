import { useEffect, useRef, useState, type DragEvent } from 'react';
import { AlertCircle, CheckCircle2, FileText, RefreshCw, Trash2, Upload, XCircle } from 'lucide-react';
import { api } from '../lib/api';
import type { JobDescription, ScreeningSession } from '../types/domain';

const MAX_RESUMES = 1500;
const CHUNK_SIZE = 20;
const ALLOWED_EXT = ['.pdf', '.docx', '.txt'];

interface SelectedFileItem {
  id: string;
  file: File;
  status: 'ready' | 'uploading' | 'uploaded' | 'duplicate' | 'invalid' | 'failed';
  message?: string;
}

interface UploadViewProps {
  preselectedJobId?: string | null;
  onSessionCreated: (session: ScreeningSession) => void;
  onOpenProcessing: (sessionId: string) => void;
}

export function UploadView({ preselectedJobId, onSessionCreated, onOpenProcessing }: UploadViewProps) {
  const [jobs, setJobs] = useState<JobDescription[]>([]);
  const [selectedJobId, setSelectedJobId] = useState(preselectedJobId || '');
  const [batchName, setBatchName] = useState('');
  const [files, setFiles] = useState<SelectedFileItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [demoCount, setDemoCount] = useState(25);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    api.getJobs().then((res) => {
      setJobs(res.jobs);
      if (preselectedJobId) {
        setSelectedJobId(preselectedJobId);
        const match = res.jobs.find((j) => j.id === preselectedJobId);
        if (match && !batchName) setBatchName(`${match.title} — Batch`);
      } else if (res.jobs[0]) {
        setSelectedJobId((prev) => prev || res.jobs[0].id);
        setBatchName((prev) => prev || `${res.jobs[0].title} — Screening Batch`);
      }
    });
  }, [preselectedJobId]);

  const addIncomingFiles = (incoming: FileList | File[]) => {
    setError('');
    const list = Array.from(incoming);
    setFiles((prev) => {
      const seenKeys = new Set(prev.map((p) => `${p.file.name}:${p.file.size}:${p.file.lastModified}`));
      const next = [...prev];
      for (const f of list) {
        if (next.length >= MAX_RESUMES) {
          setError(`Maximum ${MAX_RESUMES} resumes allowed per screening session.`);
          break;
        }
        const key = `${f.name}:${f.size}:${f.lastModified}`;
        const ext = f.name.includes('.') ? f.name.slice(f.name.lastIndexOf('.')).toLowerCase() : '';
        if (!ALLOWED_EXT.includes(ext)) {
          next.push({
            id: `${key}-${Math.random()}`,
            file: f,
            status: 'invalid',
            message: `Unsupported format "${ext || 'unknown'}" (PDF, DOCX, TXT only)`,
          });
          continue;
        }
        if (f.size === 0) {
          next.push({
            id: `${key}-${Math.random()}`,
            file: f,
            status: 'invalid',
            message: 'Empty 0-byte file',
          });
          continue;
        }
        if (f.size > 10 * 1024 * 1024) {
          next.push({
            id: `${key}-${Math.random()}`,
            file: f,
            status: 'invalid',
            message: 'Exceeds 10 MB file size limit',
          });
          continue;
        }
        if (seenKeys.has(key)) {
          next.push({
            id: `${key}-${Math.random()}`,
            file: f,
            status: 'duplicate',
            message: 'Already selected in this queue',
          });
          continue;
        }
        seenKeys.add(key);
        next.push({ id: `${key}-${Math.random()}`, file: f, status: 'ready' });
      }
      return next;
    });
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      addIncomingFiles(e.dataTransfer.files);
    }
  };

  const ensureSession = async (): Promise<string> => {
    if (activeSessionId) return activeSessionId;
    if (!selectedJobId) throw new Error('Please select a job description first.');
    const finalName = batchName.trim() || `Screening Batch ${new Date().toLocaleDateString()}`;
    const res = await api.createScreening(selectedJobId, finalName);
    setActiveSessionId(res.session.id);
    onSessionCreated(res.session);
    return res.session.id;
  };

  const uploadReadyChunks = async (onlyFailed = false) => {
    setError('');
    setStatusMsg('');
    const targets = files.filter((f) => (onlyFailed ? f.status === 'failed' : f.status === 'ready'));
    if (targets.length === 0) {
      setError(onlyFailed ? 'No failed uploads to retry.' : 'Select at least one valid PDF, DOCX, or TXT file.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const sessionId = await ensureSession();
      let done = 0;

      for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
        if (controller.signal.aborted) break;
        const chunk = targets.slice(i, i + CHUNK_SIZE);
        const chunkIds = new Set(chunk.map((c) => c.id));

        setFiles((prev) =>
          prev.map((item) => (chunkIds.has(item.id) ? { ...item, status: 'uploading' } : item))
        );

        try {
          const res = await api.uploadChunk(
            sessionId,
            chunk.map((c) => c.file),
            controller.signal
          );
          const dupNames = new Set(res.duplicates.map((d) => d.fileName));
          setFiles((prev) =>
            prev.map((item) => {
              if (!chunkIds.has(item.id)) return item;
              const safeName = item.file.name.replace(/[^\w.\- ]/g, '_');
              if (dupNames.has(safeName)) {
                return { ...item, status: 'duplicate', message: 'Duplicate content detected by server' };
              }
              return { ...item, status: 'uploaded', message: 'Queued for NLP extraction' };
            })
          );
        } catch (chunkErr) {
          if (controller.signal.aborted) {
            setFiles((prev) =>
              prev.map((item) => (chunkIds.has(item.id) ? { ...item, status: 'ready' } : item))
            );
            break;
          }
          const msg = chunkErr instanceof Error ? chunkErr.message : 'Chunk upload failed';
          setFiles((prev) =>
            prev.map((item) => (chunkIds.has(item.id) ? { ...item, status: 'failed', message: msg } : item))
          );
        }

        done += chunk.length;
        setUploadProgress(Math.round((done / targets.length) * 100));
      }

      if (!controller.signal.aborted) {
        setStatusMsg(`Uploaded ${targets.length} resumes in chunks. Redirecting to live Processing Center...`);
        setTimeout(() => onOpenProcessing(sessionId), 550);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start screening session.');
    } finally {
      setUploading(false);
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setUploading(false);
    setStatusMsg('Upload cancelled. Remaining files stay ready to retry.');
  };

  const handleDemoBatch = async () => {
    setError('');
    setStatusMsg('');
    setUploading(true);
    try {
      const sessionId = await ensureSession();
      const res = await api.enqueueDemoBatch(sessionId, demoCount);
      setStatusMsg(`Enqueued ${res.enqueued} clearly labeled demo resumes into the live FIFO queue.`);
      onOpenProcessing(sessionId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enqueue demo batch.');
    } finally {
      setUploading(false);
    }
  };

  const validCount = files.filter((f) => f.status === 'ready').length;
  const failedCount = files.filter((f) => f.status === 'failed').length;
  const invalidCount = files.filter((f) => f.status === 'invalid').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Bulk Resume Upload
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Chunked multipart uploads (20 files/request) keep browser memory light even at full 1,500-resume capacity.
          </p>
        </div>
        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
          Total selected: {files.length} / {MAX_RESUMES}
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}

      {/* Session Configuration */}
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <label htmlFor="upload-job" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Target job description
          </label>
          <select
            id="upload-job"
            value={selectedJobId}
            onChange={(e) => {
              setSelectedJobId(e.target.value);
              const job = jobs.find((j) => j.id === e.target.value);
              if (job) setBatchName(`${job.title} — Batch`);
              setActiveSessionId(null);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            {jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title} — {j.company}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="upload-batch-name" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Screening batch name
          </label>
          <input
            id="upload-batch-name"
            type="text"
            value={batchName}
            onChange={(e) => {
              setBatchName(e.target.value);
              setActiveSessionId(null);
            }}
            placeholder="Engineering Q4 Screening Batch"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Drop Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
          dragging
            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
        }`}
      >
        <Upload className="h-8 w-8 text-blue-600 dark:text-blue-400" />
        <p className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
          Drag and drop PDF, DOCX, or TXT resumes here
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Max 1,500 files per session · 10 MB per file · Automatic SHA-256 duplicate detection
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700"
          >
            Select Files
          </button>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt"
            onChange={(e) => {
              if (e.target.files?.length) addIncomingFiles(e.target.files);
              e.target.value = '';
            }}
            className="sr-only"
            aria-label="Choose resume files"
          />
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 tabular-nums dark:text-slate-400">
          <span>{validCount} ready</span>
          <span aria-hidden="true">·</span>
          <span>{invalidCount} invalid</span>
          <span aria-hidden="true">·</span>
          <span>{failedCount} failed</span>
          {uploading && uploadProgress > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium text-blue-700 dark:text-blue-400">
                Chunk upload {uploadProgress}%
              </span>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {failedCount > 0 && !uploading && (
            <button
              type="button"
              onClick={() => uploadReadyChunks(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry Failed</span>
            </button>
          )}
          {uploading ? (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Cancel Upload</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={validCount === 0}
              onClick={() => uploadReadyChunks(false)}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Start Screening ({validCount})
            </button>
          )}
        </div>
      </div>

      {/* Clearly labeled Demo Batch Generator */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-100/70 p-4 dark:border-slate-800 dark:bg-slate-900/60">
        <div>
          <p className="text-sm font-medium text-slate-900 dark:text-white">
            Need sample resumes to test the async queue? (Demo Mode)
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Generates realistic text resumes and runs them through the real FIFO worker queue, NLP extractor, and TF-IDF scorer.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Sample batch size"
            value={demoCount}
            onChange={(e) => setDemoCount(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-950"
          >
            <option value={15}>15 resumes</option>
            <option value={25}>25 resumes</option>
            <option value={50}>50 resumes</option>
            <option value={100}>100 resumes</option>
          </select>
          <button
            type="button"
            disabled={uploading || !selectedJobId}
            onClick={handleDemoBatch}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            Run Demo Batch
          </button>
        </div>
      </div>

      {/* File List Preview (capped at 100 visible rows for DOM speed) */}
      {files.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Selected Files ({files.length})
            </h3>
            <button
              type="button"
              disabled={uploading}
              onClick={() => setFiles([])}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
            >
              Clear list
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {files.slice(0, 100).map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">{item.file.name}</span>
                  <span className="shrink-0 font-mono text-slate-400 tabular-nums">
                    {(item.file.size / 1024).toFixed(0)} KB
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      item.status === 'uploaded'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : item.status === 'failed' || item.status === 'invalid'
                        ? 'text-red-700 dark:text-red-400'
                        : item.status === 'duplicate'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {item.status === 'uploaded' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {(item.status === 'invalid' || item.status === 'failed') && (
                      <AlertCircle className="h-3.5 w-3.5" />
                    )}
                    <span>{item.message || item.status}</span>
                  </span>
                  {!uploading && (
                    <button
                      type="button"
                      onClick={() => setFiles((prev) => prev.filter((f) => f.id !== item.id))}
                      aria-label={`Remove ${item.file.name}`}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {files.length > 100 && (
            <div className="border-t border-slate-200 px-4 py-2 text-center text-xs text-slate-500 dark:border-slate-800">
              Showing first 100 of {files.length} selected files to keep the browser responsive.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
