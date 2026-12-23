import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react'
import { apiFetchBlob } from '../../api/client'
import type {
  TryOnStatusResponse,
  VirtualTryOnResponse,
} from '../../api/types'
import { AuthImage } from '../AuthImage'

interface TryOnPreviewPanelProps {
  hasSavedMannequin: boolean
  wornItemsCount: number
  isCheckingCache: boolean
  cacheStatus: TryOnStatusResponse | null
  isGenerating: boolean
  tryOnResult: VirtualTryOnResponse | null
  tryOnError: string | null
  onGenerate: (forceRegenerate: boolean) => void
}

export function TryOnPreviewPanel({
  hasSavedMannequin,
  wornItemsCount,
  isCheckingCache,
  cacheStatus,
  isGenerating,
  tryOnResult,
  tryOnError,
  onGenerate,
}: TryOnPreviewPanelProps) {
  const [confirmRegenerate, setConfirmRegenerate] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)

  const latestMatchesCurrentHash =
    Boolean(tryOnResult?.imageUrl) &&
    (!cacheStatus?.cacheHash ||
      tryOnResult?.cacheHash === cacheStatus.cacheHash)

  const activeImageUrl = latestMatchesCurrentHash
    ? tryOnResult!.imageUrl
    : (cacheStatus?.imageUrl ?? null)

  const isFromCache = latestMatchesCurrentHash
    ? tryOnResult!.fromCache
    : Boolean(cacheStatus?.hasImage)

  const statusMessage =
    tryOnResult && tryOnResult.status !== 'ready' ? tryOnResult.message : null

  const handleDownload = async () => {
    if (!activeImageUrl || isDownloading) {
      return
    }
    setIsDownloading(true)
    try {
      const blob = await apiFetchBlob(activeImageUrl)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `wardrobe-tryon-${cacheStatus?.cacheHash.slice(0, 8) ?? 'preview'}.webp`
      link.click()
      URL.revokeObjectURL(url)
    } finally {
      setIsDownloading(false)
    }
  }

  return (
    <div className="relative flex h-[520px] w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 p-4 shadow-inner sm:h-[600px]">
      {!hasSavedMannequin ? (
        <div className="max-w-sm text-center">
          <Sparkles className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-900">
            Спочатку збережіть манекен
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Натисніть «Створити манекен» у панелі праворуч, щоб ми могли
            прив'язати кеш AI-примірки до ваших параметрів.
          </p>
        </div>
      ) : wornItemsCount === 0 ? (
        <div className="max-w-sm text-center">
          <Sparkles className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-3 text-sm font-semibold text-slate-900">
            Оберіть образ або речі для примірки
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Додайте верх, низ, сукню або верхній одяг у панелі праворуч.
          </p>
        </div>
      ) : isGenerating ? (
        <div className="max-w-sm text-center">
          <Loader2 className="mx-auto h-9 w-9 animate-spin text-amber-500" />
          <p className="mt-3 text-sm font-semibold text-slate-900">
            Генеруємо фото-примірку...
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Це зазвичай займає 15–30 секунд на Hugging Face ZeroGPU. Результат
            автоматично збережеться в кеш.
          </p>
        </div>
      ) : activeImageUrl ? (
        <>
          <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-emerald-700 shadow-sm backdrop-blur">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {isFromCache ? 'З кешу • 0 AI-лімітів' : 'Згенеровано та збережено в кеш'}
            </span>
          </div>

          <AuthImage
            src={activeImageUrl}
            alt="Фотореалістична AI-примірка"
            className="h-full max-h-[480px] w-auto rounded-xl object-contain shadow-md"
          />

          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
            {!confirmRegenerate ? (
              <button
                type="button"
                onClick={() => setConfirmRegenerate(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur hover:bg-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Перегенерувати
              </button>
            ) : (
              <div className="flex items-center gap-1.5 rounded-xl bg-amber-50/95 px-2.5 py-1.5 text-xs text-amber-900 shadow-sm backdrop-blur">
                <span>Витратить ліміт (~20с). Точно?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmRegenerate(false)
                    onGenerate(true)
                  }}
                  className="rounded-lg bg-amber-600 px-2 py-0.5 font-medium text-white hover:bg-amber-700"
                >
                  Так
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRegenerate(false)}
                  className="rounded-lg bg-white px-2 py-0.5 font-medium text-amber-900 hover:bg-amber-100"
                >
                  Ні
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isDownloading}
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {isDownloading ? 'Збереження...' : 'Завантажити'}
            </button>
          </div>
        </>
      ) : (
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
          <Sparkles className="mx-auto h-8 w-8 text-amber-500" />
          <h3 className="mt-2.5 text-sm font-semibold text-slate-900">
            Фотореалістична AI-примірка
          </h3>
          <p className="mt-1.5 text-xs text-slate-600">
            Ця комбінація ще не генерувалась. Після першої генерації картинка
            збережеться в кеш за хешем, і повторні перегляди відкриватимуться
            миттєво без витрати лімітів.
          </p>

          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-left text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Орієнтовний час очікування: <strong>15–30 секунд</strong>{' '}
              (Hugging Face ZeroGPU).
            </span>
          </div>

          {(tryOnError || statusMessage) && (
            <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {tryOnError ?? statusMessage}
            </p>
          )}

          <button
            type="button"
            disabled={isCheckingCache}
            onClick={() => onGenerate(false)}
            className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            {isCheckingCache
              ? 'Перевіряємо кеш...'
              : 'Згенерувати фото-примірку'}
          </button>
        </div>
      )}
    </div>
  )
}
