import { useState } from 'react'
import { Check, Copy, Link2, RefreshCw, ShieldOff, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { ApiError } from '../api/client'
import type { ShareExpirationHours } from '../api/types'
import {
  useCreateOutfitShareLink,
  useOutfitShareStatus,
  useRevokeOutfitShareLink,
} from '../hooks/useOutfitsQueries'

interface ShareOutfitModalProps {
  outfitId: string
  outfitName: string
  onClose: () => void
}

const EXPIRATION_OPTIONS: { value: ShareExpirationHours; label: string }[] = [
  { value: 24, label: '24 години' },
  { value: 168, label: '7 днів' },
  { value: null, label: 'Безстроково' },
]

function formatExpirationDate(iso: string | null): string {
  if (!iso) {
    return 'без обмеження терміну дії'
  }
  const date = new Date(iso)
  return `до ${date.toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })}`
}

export function ShareOutfitModal({
  outfitId,
  outfitName,
  onClose,
}: ShareOutfitModalProps) {
  const { data: status, isLoading: isStatusLoading } = useOutfitShareStatus(outfitId)
  const createMutation = useCreateOutfitShareLink()
  const revokeMutation = useRevokeOutfitShareLink()

  const [expiresInHours, setExpiresInHours] = useState<ShareExpirationHours>(24)
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null)
  const [generatedExpiresAt, setGeneratedExpiresAt] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isBusy = createMutation.isPending || revokeMutation.isPending

  const handleGenerate = async () => {
    setError(null)
    setCopied(false)
    try {
      const result = await createMutation.mutateAsync({
        id: outfitId,
        payload: { expiresInHours },
      })
      const url = `${window.location.origin}/shared/outfits/${encodeURIComponent(result.token)}`
      setGeneratedUrl(url)
      setGeneratedExpiresAt(result.expiresAt)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Не вдалося створити посилання.',
      )
    }
  }

  const handleRevoke = async () => {
    setError(null)
    setCopied(false)
    try {
      await revokeMutation.mutateAsync(outfitId)
      setGeneratedUrl(null)
      setGeneratedExpiresAt(null)
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Не вдалося закрити доступ.',
      )
    }
  }

  const handleCopy = async () => {
    if (!generatedUrl) {
      return
    }
    try {
      await navigator.clipboard.writeText(generatedUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Не вдалося скопіювати посилання. Скопіюйте його вручну з поля нижче.')
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-outfit-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isBusy) {
          onClose()
        }
      }}
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2 id="share-outfit-title" className="text-base font-bold text-slate-900">
              Поділитися образом
            </h2>
            <p className="truncate text-xs text-slate-500">{outfitName}</p>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            aria-label="Закрити"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <p className="text-xs leading-relaxed text-slate-600">
            Гість побачить лише назву, стиль і речі цього образу. Особисті нотатки, email та інші речі шафи залишаються приватними.
          </p>

          {isStatusLoading ? (
            <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
          ) : status?.isActive ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">Посилання активне</span>
                <span className="text-emerald-700">
                  {formatExpirationDate(generatedUrl ? generatedExpiresAt : status.expiresAt)}
                </span>
              </div>
              {!generatedUrl && (
                <p className="mt-1 text-[11px] text-emerald-800/90">
                  З міркувань безпеки попередній токен не зберігається у відкритому вигляді. Ви можете створити нове посилання (старе перестане працювати) або закрити доступ.
                </p>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              Образ зараз приватний. Оберіть термін дії та створіть посилання.
            </div>
          )}

          <div>
            <span className="block text-xs font-medium text-slate-700">
              Термін дії посилання
            </span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {EXPIRATION_OPTIONS.map((option) => {
                const selected = expiresInHours === option.value
                return (
                  <button
                    key={String(option.value)}
                    type="button"
                    disabled={isBusy}
                    onClick={() => setExpiresInHours(option.value)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleGenerate()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {status?.isActive ? (
              <RefreshCw className="h-3.5 w-3.5" />
            ) : (
              <Link2 className="h-3.5 w-3.5" />
            )}
            {createMutation.isPending
              ? 'Створення посилання...'
              : status?.isActive
                ? 'Створити нове посилання'
                : 'Створити посилання'}
          </button>

          {generatedUrl && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div>
                <label
                  htmlFor="share-link-input"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Посилання для перегляду
                </label>
                <div className="mt-1 flex gap-2">
                  <input
                    id="share-link-input"
                    type="text"
                    readOnly
                    value={generatedUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Скопійовано
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Копіювати
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
                <QRCodeSVG
                  value={generatedUrl}
                  size={176}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#0f172a"
                />
                <span className="text-[11px] text-slate-500">
                  Відскануйте камерою телефона поруч
                </span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}

          {status?.isActive && (
            <div className="border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleRevoke()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 px-4 py-2 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                <ShieldOff className="h-3.5 w-3.5" />
                {revokeMutation.isPending ? 'Закриваємо доступ...' : 'Закрити доступ'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
