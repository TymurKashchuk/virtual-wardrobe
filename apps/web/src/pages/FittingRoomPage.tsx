import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Box, Sparkles } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { ApiError } from '../api/client'
import { getItems } from '../api/items'
import { getOutfit, getOutfits } from '../api/outfits'
import {
  MannequinAppearance,
  MannequinBodyType,
  type ItemDto,
  type MannequinDto,
} from '../api/types'
import { AppHeader } from '../components/AppHeader'
import { FittingRoomCanvas } from '../components/fittingRoom/FittingRoomCanvas'
import { FittingRoomOutfitPanel } from '../components/fittingRoom/FittingRoomOutfitPanel'
import {
  MannequinControlsPanel,
  type MannequinDraft,
} from '../components/fittingRoom/MannequinControlsPanel'
import { OutfitGarmentsGroup } from '../components/fittingRoom/OutfitGarmentsGroup'
import { TryOnPreviewPanel } from '../components/fittingRoom/TryOnPreviewPanel'
import {
  useCreateMannequin,
  useDeleteMannequin,
  useMannequins,
  useSetDefaultMannequin,
  useTryOnStatus,
  useUpdateMannequin,
  useVirtualTryOn,
} from '../hooks/useMannequinQueries'
import { useCategories } from '../hooks/useWardrobeQueries'

const DEFAULT_DRAFT: MannequinDraft = {
  name: 'Мій манекен',
  bodyType: MannequinBodyType.Female,
  appearance: MannequinAppearance.Light,
  height: 175,
  weight: 50,
  shoulders: 50,
  waist: 50,
  hips: 50,
}

function toDraft(m: MannequinDto): MannequinDraft {
  return {
    name: m.name,
    bodyType: m.bodyType,
    appearance: m.appearance,
    height: m.height,
    weight: m.weight,
    shoulders: m.shoulders,
    waist: m.waist,
    hips: m.hips,
  }
}

function toggleItemWithSlotRules(
  current: ItemDto[],
  target: ItemDto,
): ItemDto[] {
  if (current.some((item) => item.id === target.id)) {
    return current.filter((item) => item.id !== target.id)
  }

  const code = target.categoryCode.toLowerCase()
  if (code === 'accessories') {
    const accessories = current.filter(
      (i) => i.categoryCode.toLowerCase() === 'accessories',
    )
    if (accessories.length >= 3) {
      const dropId = accessories[0].id
      return [...current.filter((i) => i.id !== dropId), target]
    }
    return [...current, target]
  }

  const next = current.filter((item) => {
    const itemCode = item.categoryCode.toLowerCase()
    if (itemCode === code) {
      return false
    }
    if (code === 'dress' && (itemCode === 'top' || itemCode === 'bottom')) {
      return false
    }
    if ((code === 'top' || code === 'bottom') && itemCode === 'dress') {
      return false
    }
    return true
  })

  return [...next, target]
}

export function FittingRoomPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlOutfitId = searchParams.get('outfitId')
  const urlItemIdsRaw = searchParams.get('itemIds')

  const mannequinsQuery = useMannequins()
  const categoriesQuery = useCategories()
  const itemsQuery = useQuery({
    queryKey: ['fitting-room-items'],
    queryFn: () => getItems({ page: 1, pageSize: 100 }),
  })
  const outfitsQuery = useQuery({
    queryKey: ['fitting-room-outfits'],
    queryFn: () => getOutfits({ page: 1, pageSize: 50 }),
  })

  const [selectedOutfitId, setSelectedOutfitId] = useState<string | null>(
    urlOutfitId,
  )
  const activeOutfitId = selectedOutfitId ?? urlOutfitId

  const activeOutfitQuery = useQuery({
    queryKey: ['outfit', activeOutfitId],
    queryFn: () => getOutfit(activeOutfitId!),
    enabled: Boolean(activeOutfitId),
  })

  const createMannequinMutation = useCreateMannequin()
  const updateMannequinMutation = useUpdateMannequin()
  const deleteMannequinMutation = useDeleteMannequin()
  const setDefaultMutation = useSetDefaultMannequin()
  const tryOnMutation = useVirtualTryOn()

  const mannequins = useMemo(
    () => mannequinsQuery.data?.items ?? [],
    [mannequinsQuery.data?.items],
  )
  const maxPerUser = mannequinsQuery.data?.maxPerUser ?? 10

  const [selectedId, setSelectedId] = useState<string | 'new' | null>(null)
  const effectiveSelectedId =
    selectedId === 'new'
      ? null
      : selectedId && mannequins.some((m) => m.id === selectedId)
        ? selectedId
        : (mannequins[0]?.id ?? null)

  const selectedMannequin =
    mannequins.find((m) => m.id === effectiveSelectedId) ?? null

  const draftKey = effectiveSelectedId ?? 'new'
  const [draftState, setDraftState] = useState<{
    key: string
    draft: MannequinDraft
  } | null>(null)

  const baseDraft = selectedMannequin ? toDraft(selectedMannequin) : DEFAULT_DRAFT
  const draft = draftState?.key === draftKey ? draftState.draft : baseDraft
  const isDirty =
    selectedMannequin === null ||
    draft.name !== baseDraft.name ||
    draft.bodyType !== baseDraft.bodyType ||
    draft.appearance !== baseDraft.appearance ||
    draft.height !== baseDraft.height ||
    draft.weight !== baseDraft.weight ||
    draft.shoulders !== baseDraft.shoulders ||
    draft.waist !== baseDraft.waist ||
    draft.hips !== baseDraft.hips

  const [mannequinError, setMannequinError] = useState<string | null>(null)
  const [manualWornIds, setManualWornIds] = useState<string[] | null>(null)
  const [viewMode, setViewMode] = useState<'3d' | 'photo'>('3d')

  const wardrobeItems = useMemo(
    () => itemsQuery.data?.items ?? [],
    [itemsQuery.data?.items],
  )

  const wornItems = useMemo(() => {
    const byId = new Map(wardrobeItems.map((item) => [item.id, item]))
    let ids: string[] = []

    if (manualWornIds !== null) {
      ids = manualWornIds
    } else if (activeOutfitQuery.data) {
      ids = activeOutfitQuery.data.items.map((item) => item.itemId)
    } else if (urlItemIdsRaw) {
      ids = urlItemIdsRaw.split(',').filter(Boolean)
    }

    return ids
      .map((id) => byId.get(id))
      .filter((item): item is ItemDto => Boolean(item))
  }, [wardrobeItems, manualWornIds, activeOutfitQuery.data, urlItemIdsRaw])

  const wornItemIds = useMemo(() => wornItems.map((i) => i.id), [wornItems])
  const tryOnStatusQuery = useTryOnStatus(
    selectedMannequin?.id ?? null,
    wornItemIds,
    activeOutfitId && manualWornIds === null ? activeOutfitId : undefined,
  )

  const handleChangeDraft = (patch: Partial<MannequinDraft>) => {
    setMannequinError(null)
    setDraftState({
      key: draftKey,
      draft: { ...draft, ...patch },
    })
  }

  const handleSaveMannequin = async () => {
    setMannequinError(null)
    try {
      if (selectedMannequin) {
        await updateMannequinMutation.mutateAsync({
          id: selectedMannequin.id,
          payload: {
            name: draft.name.trim(),
            bodyType: draft.bodyType,
            appearance: draft.appearance,
            height: draft.height,
            weight: draft.weight,
            shoulders: draft.shoulders,
            waist: draft.waist,
            hips: draft.hips,
          },
        })
        setDraftState(null)
      } else {
        const created = await createMannequinMutation.mutateAsync({
          name: draft.name.trim(),
          bodyType: draft.bodyType,
          appearance: draft.appearance,
          height: draft.height,
          weight: draft.weight,
          shoulders: draft.shoulders,
          waist: draft.waist,
          hips: draft.hips,
          setAsDefault: mannequins.length === 0,
        })
        setSelectedId(created.id)
        setDraftState(null)
      }
    } catch (err) {
      setMannequinError(
        err instanceof ApiError
          ? err.message
          : 'Не вдалося зберегти манекен. Спробуйте ще раз.',
      )
    }
  }

  const handleDeleteMannequin = async (id: string) => {
    setMannequinError(null)
    try {
      await deleteMannequinMutation.mutateAsync(id)
      setSelectedId(null)
      setDraftState(null)
    } catch (err) {
      setMannequinError(
        err instanceof ApiError ? err.message : 'Не вдалося видалити манекен.',
      )
    }
  }

  const handleSelectOutfit = (outfitId: string) => {
    setSelectedOutfitId(outfitId)
    setManualWornIds(null)
    setSearchParams({ outfitId }, { replace: true })
  }

  const handleToggleItem = (item: ItemDto) => {
    const next = toggleItemWithSlotRules(wornItems, item)
    setSelectedOutfitId(null)
    setManualWornIds(next.map((i) => i.id))
  }

  const handleClearWorn = () => {
    setSelectedOutfitId(null)
    setManualWornIds([])
    setSearchParams({}, { replace: true })
  }

  const handleRunTryOn = (forceRegenerate = false) => {
    if (!selectedMannequin || wornItems.length === 0) {
      return
    }
    setViewMode('photo')
    tryOnMutation.mutate({
      mannequinId: selectedMannequin.id,
      outfitId: activeOutfitId && manualWornIds === null ? activeOutfitId : undefined,
      itemIds: wornItemIds,
      forceRegenerate,
    })
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-4">
          <h1 className="text-xl font-bold text-slate-900">3D-Примірочна</h1>
          <p className="text-xs text-slate-500">
            Налаштуйте параметри манекена та приміряйте речі чи готові образи в
            реальному часі
          </p>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
            <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  viewMode === '3d'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Box className="h-3.5 w-3.5" />
                3D-огляд (360°)
              </button>
              <button
                type="button"
                onClick={() => setViewMode('photo')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  viewMode === 'photo'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Sparkles
                  className={`h-3.5 w-3.5 ${
                    viewMode === 'photo' ? 'text-amber-400' : 'text-amber-500'
                  }`}
                />
                Фото-примірка (AI)
                {tryOnStatusQuery.data?.hasImage && (
                  <span
                    title="Вже є в кеші"
                    className="h-2 w-2 rounded-full bg-emerald-400"
                  />
                )}
              </button>
            </div>

            {viewMode === '3d' ? (
              <FittingRoomCanvas params={draft}>
                <OutfitGarmentsGroup params={draft} items={wornItems} />
              </FittingRoomCanvas>
            ) : (
              <TryOnPreviewPanel
                hasSavedMannequin={Boolean(selectedMannequin)}
                wornItemsCount={wornItems.length}
                isCheckingCache={tryOnStatusQuery.isFetching}
                cacheStatus={tryOnStatusQuery.data ?? null}
                isGenerating={tryOnMutation.isPending}
                tryOnResult={tryOnMutation.data ?? null}
                tryOnError={
                  tryOnMutation.error instanceof ApiError
                    ? tryOnMutation.error.message
                    : tryOnMutation.error
                      ? 'Помилка запуску AI-примірки.'
                      : null
                }
                onGenerate={(force) => handleRunTryOn(force)}
              />
            )}
          </div>

          <div className="space-y-4">
            <MannequinControlsPanel
              mannequins={mannequins}
              maxPerUser={maxPerUser}
              selectedId={effectiveSelectedId}
              draft={draft}
              isDirty={isDirty}
              isSaving={
                createMannequinMutation.isPending ||
                updateMannequinMutation.isPending
              }
              isDeleting={deleteMannequinMutation.isPending}
              isSettingDefault={setDefaultMutation.isPending}
              errorMessage={mannequinError}
              onSelect={(m) => {
                setSelectedId(m.id)
                setDraftState(null)
                setMannequinError(null)
              }}
              onStartNew={() => {
                setSelectedId('new')
                setDraftState({
                  key: 'new',
                  draft: {
                    ...DEFAULT_DRAFT,
                    name: `Манекен ${mannequins.length + 1}`,
                  },
                })
                setMannequinError(null)
              }}
              onChangeDraft={handleChangeDraft}
              onSave={() => void handleSaveMannequin()}
              onSetDefault={(id) => void setDefaultMutation.mutateAsync(id)}
              onDelete={(id) => void handleDeleteMannequin(id)}
            />

            <FittingRoomOutfitPanel
              categories={categoriesQuery.data ?? []}
              wardrobeItems={wardrobeItems}
              outfits={outfitsQuery.data?.items ?? []}
              selectedOutfitId={
                manualWornIds === null ? activeOutfitId : null
              }
              wornItems={wornItems}
              canRunTryOn={Boolean(selectedMannequin) && wornItems.length > 0}
              isRunningTryOn={tryOnMutation.isPending}
              tryOnResult={tryOnMutation.data ?? null}
              tryOnError={
                tryOnMutation.error instanceof ApiError
                  ? tryOnMutation.error.message
                  : tryOnMutation.error
                    ? 'Помилка запуску AI-примірки.'
                    : null
              }
              onSelectOutfit={handleSelectOutfit}
              onToggleItem={handleToggleItem}
              onClearWorn={handleClearWorn}
              onRunTryOn={() => handleRunTryOn(false)}
            />
          </div>
        </div>
      </main>
    </div>
  )
}

export default FittingRoomPage
