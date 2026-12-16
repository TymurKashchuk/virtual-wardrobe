import { useState } from 'react'
import { Download, Link2Off, Shirt, Sparkles, User } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { CLOTHING_STYLE_LABELS } from '../api/types'
import { useSharedOutfit } from '../hooks/useOutfitsQueries'
import { exportOutfitPng } from '../utils/exportOutfitPng'

function formatExpiresAt(iso: string | null): string | null {
  if (!iso) {
    return null
  }
  return new Date(iso).toLocaleString('uk-UA', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function SharedOutfitPage() {
  const { token } = useParams<{ token: string }>()
  const { data: outfit, isLoading, isError } = useSharedOutfit(token)

  const [isExportingPng, setIsExportingPng] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({})

  const handleDownloadPng = async () => {
    if (!outfit) {
      return
    }
    setExportError(null)
    setIsExportingPng(true)
    try {
      await exportOutfitPng({
        name: outfit.name,
        style: outfit.style,
        authorDisplayName: outfit.authorDisplayName,
        isPublic: true,
        items: outfit.items.map((item) => ({
          name: item.name,
          categoryNameUk: item.categoryNameUk,
          primaryColorHex: item.primaryColorHex,
          thumbSrc: item.thumbUrl,
        })),
      })
    } catch {
      setExportError('Не вдалося згенерувати PNG-картку. Спробуйте ще раз.')
    } finally {
      setIsExportingPng(false)
    }
  }

  const expiresLabel = outfit ? formatExpiresAt(outfit.expiresAt) : null

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <Link
            to="/wardrobe"
            className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-slate-900"
          >
            <Shirt className="h-4 w-4 text-slate-700" />
            Virtual Wardrobe
          </Link>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            Спільний образ
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        {isLoading && (
          <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="space-y-2">
              <div className="h-7 w-56 animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-36 animate-pulse rounded bg-slate-200" />
            </div>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="aspect-[3/4] animate-pulse rounded-xl bg-slate-200"
                />
              ))}
            </div>
          </div>
        )}

        {(isError || (!isLoading && !outfit)) && (
          <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
              <Link2Off className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-lg font-bold text-slate-900">
              Посилання недійсне або термін дії вичерпано
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Власник образу міг закрити доступ, створити нове посилання або видалити цей образ.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Перейти у Virtual Wardrobe
            </Link>
          </div>
        )}

        {outfit && (
          <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-7">
            <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  {outfit.name}
                </h1>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  {outfit.style !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                      <Sparkles className="h-3 w-3 text-slate-500" />
                      {CLOTHING_STYLE_LABELS[outfit.style]}
                    </span>
                  )}

                  {outfit.authorDisplayName && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                      <User className="h-3 w-3 text-slate-500" />
                      {outfit.authorDisplayName}
                    </span>
                  )}

                  {expiresLabel && (
                    <span className="text-slate-500">
                      Доступно до {expiresLabel}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={isExportingPng || outfit.items.length === 0}
                onClick={() => void handleDownloadPng()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                {isExportingPng ? 'Генерація PNG...' : 'Завантажити PNG'}
              </button>
            </div>

            {exportError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {exportError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              {outfit.items.map((item) => {
                const hasImageError = Boolean(failedImageIds[item.itemId])
                return (
                  <div
                    key={item.itemId}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="aspect-[3/4] bg-slate-100">
                      {hasImageError ? (
                        <div className="flex h-full w-full items-center justify-center px-2 text-center text-xs text-slate-400">
                          Фото недоступне
                        </div>
                      ) : (
                        <img
                          src={item.thumbUrl}
                          alt={item.name}
                          loading="lazy"
                          onError={() =>
                            setFailedImageIds((prev) => ({
                              ...prev,
                              [item.itemId]: true,
                            }))
                          }
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>

                    <div className="p-3">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {item.name}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5">
                        {item.primaryColorHex && (
                          <span
                            className="h-3 w-3 shrink-0 rounded-full border border-slate-300"
                            style={{ backgroundColor: item.primaryColorHex }}
                          />
                        )}
                        <span className="truncate text-xs text-slate-500">
                          {item.categoryNameUk}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
