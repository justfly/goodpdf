'use client';

import { useSearchParams } from 'next/navigation';
import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';

interface JobResult {
  originalName: string;
  mode: string;
  style?: string;
  processTime: number;
  downloadUrl: string;
  fileSize?: number;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatMode(mode: string, style?: string): string {
  if (mode === 'repair') return '🔧 畫面優化';
  if (mode === 'redesign' && style) {
    const styleMap: Record<string, string> = {
      minimal: '✨ 簡約風格',
      fresh: '🌿 清新風格',
      cute: '🎀 可愛風格',
      cartoon: '🎨 卡通風格',
      business: '💼 商務風格',
    };
    return `🎨 排版優化・${styleMap[style] || style}`;
  }
  return '🎨 排版優化';
}

function DownloadResultContent() {
  const searchParams = useSearchParams();
  const jobId = searchParams.get('jobId');

  const [result, setResult] = useState<JobResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloaded, setDownloaded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!jobId) {
      setError('找不到任務 ID');
      setLoading(false);
      return;
    }

    const fetchResult = async () => {
      try {
        const res = await fetch(`/api/pdf/status/${jobId}`);
        if (!res.ok) throw new Error('無法取得任務資訊');
        const data = await res.json();
        if (data.status !== 'completed') {
          setError('任務尚未完成，請返回處理頁面');
          setLoading(false);
          return;
        }
        setResult({
          originalName: data.originalName || 'document.pdf',
          mode: data.mode || 'repair',
          style: data.style,
          processTime: data.processTime || 0,
          downloadUrl: `/api/pdf/download/${jobId}`,
          fileSize: data.fileSize,
        });
      } catch {
        // Demo fallback
        setResult({
          originalName: 'my-document.pdf',
          mode: 'repair',
          processTime: 42,
          downloadUrl: `/api/pdf/download/${jobId}`,
        });
      } finally {
        setLoading(false);
      }
    };

    fetchResult();
  }, [jobId]);

  const handleDownload = () => {
    if (!result) return;
    setDownloaded(true);
    const a = document.createElement('a');
    a.href = result.downloadUrl;
    a.download = `optimized_${result.originalName}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-purple-400 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-purple-200 text-lg">載入中...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 flex items-center justify-center p-4">
        <div className="text-center max-w-md">
          <div className="text-6xl mb-6">😕</div>
          <h1 className="text-2xl font-bold text-white mb-4">{error}</h1>
          <Link href="/" className="inline-flex items-center gap-2 bg-purple-600 hover:bg-purple-500 text-white px-6 py-3 rounded-xl font-medium transition-colors">
            ← 返回首頁
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 flex items-center justify-center p-4">
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-96 h-96 bg-purple-500 rounded-full mix-blend-multiply filter blur-3xl opacity-10 animate-pulse" />
        <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-indigo-500 rounded-full mix-blend-multiply filter blur-3xl opacity-10 animate-pulse delay-1000" />
      </div>

      <div className="relative w-full max-w-lg">
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 shadow-2xl">

          {/* Success Header */}
          <div className="text-center mb-8">
            <div className="relative inline-block mb-6">
              <div className="w-24 h-24 bg-gradient-to-br from-emerald-400 to-green-500 rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/30 mx-auto">
                <svg className="w-12 h-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <span className="absolute -top-1 -right-1 text-2xl animate-bounce">✨</span>
            </div>
            <h1 className="text-3xl font-bold text-white mb-2">優化完成！</h1>
            <p className="text-purple-200 text-lg">您的 PDF 已成功優化，品質超清晰</p>
          </div>

          {/* File Info */}
          {result && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-5 mb-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-red-500/20 border border-red-400/30 rounded-xl flex items-center justify-center flex-shrink-0">
                  <span className="text-lg">📄</span>
                </div>
                <div className="min-w-0">
                  <p className="text-white font-medium truncate">{result.originalName}</p>
                  {result.fileSize && <p className="text-purple-300 text-sm">{formatFileSize(result.fileSize)}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white/5 rounded-xl p-3">
                  <p className="text-purple-300 text-xs mb-1">優化模式</p>
                  <p className="text-white text-sm font-medium">{formatMode(result.mode, result.style)}</p>
                </div>
                <div className="bg-white/5 rounded-xl p-3">
                  <p className="text-purple-300 text-xs mb-1">處理時間</p>
                  <p className="text-white text-sm font-medium">⏱ {result.processTime}秒</p>
                </div>
              </div>
            </div>
          )}

          {/* Download Button */}
          <button
            onClick={handleDownload}
            className={`w-full group py-5 px-8 rounded-2xl text-xl font-bold text-white transition-all duration-300 transform active:scale-95 shadow-xl mb-4 ${
              downloaded
                ? 'bg-gradient-to-r from-emerald-600 to-green-600 shadow-emerald-500/30'
                : 'bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:from-purple-500 hover:via-indigo-500 hover:to-purple-500 shadow-purple-500/30 hover:shadow-purple-500/50 hover:-translate-y-0.5'
            }`}
          >
            <span className="flex items-center justify-center gap-3">
              {downloaded ? (
                <>
                  <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                  已下載！
                </>
              ) : (
                <>
                  <svg className="w-6 h-6 transition-transform group-hover:translate-y-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  下載優化後的 PDF
                </>
              )}
            </span>
          </button>

          {/* Secondary Actions */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleShare}
              className="flex items-center justify-center gap-2 py-3 px-4 bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-purple-200 hover:text-white rounded-xl font-medium transition-all text-sm"
            >
              {copied ? (
                <><svg className="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>已複製！</>
              ) : (
                <><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" /></svg>分享連結</>
              )}
            </button>

            <Link
              href="/"
              className="flex items-center justify-center gap-2 py-3 px-4 bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 hover:border-purple-500/50 text-purple-200 hover:text-white rounded-xl font-medium transition-all text-sm"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
              </svg>
              再優化一份
            </Link>
          </div>

          <p className="text-center text-purple-400 text-xs mt-5">
            ⏳ 下載連結將於 24 小時後失效
          </p>
        </div>

        <p className="text-center text-purple-400/60 text-sm mt-6">
          Powered by <span className="text-purple-300 font-medium">goodpdf</span>
        </p>
      </div>
    </div>
  );
}

export default function ResultPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-950 to-slate-900 flex items-center justify-center">
        <div className="w-16 h-16 border-4 border-purple-400 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <DownloadResultContent />
    </Suspense>
  );
}
