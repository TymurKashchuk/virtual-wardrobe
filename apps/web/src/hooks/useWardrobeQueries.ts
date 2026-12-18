import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import {
  clearLaundry,
  createItem,
  deleteItem,
  getCategories,
  getColors,
  getGarmentTypes,
  getItemOutfits,
  getItems,
  getWardrobeSummary,
  updateItem,
  updateItemAvailability,
  type CreateItemPayload,
  type UpdateItemPayload,
} from '../api/items'
import type {
  ItemAvailabilityStatus,
  ItemDto,
  ItemFilterParams,
  PagedResult,
} from '../api/types'

const DICTIONARY_STALE_TIME_MS = 30 * 60 * 1000
const ITEMS_PAGE_SIZE = 24

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: getCategories,
    staleTime: DICTIONARY_STALE_TIME_MS,
  })
}

export function useGarmentTypes() {
  return useQuery({
    queryKey: ['garment-types'],
    queryFn: getGarmentTypes,
    staleTime: DICTIONARY_STALE_TIME_MS,
  })
}

export function useColors() {
  return useQuery({
    queryKey: ['colors'],
    queryFn: getColors,
    staleTime: DICTIONARY_STALE_TIME_MS,
  })
}

export type ItemsQueryFilters = Omit<ItemFilterParams, 'page' | 'pageSize'>

export function useInfiniteItems(filters: ItemsQueryFilters) {
  return useInfiniteQuery({
    queryKey: ['items', filters],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getItems({
        ...filters,
        page: pageParam,
        pageSize: ITEMS_PAGE_SIZE,
      }),
    getNextPageParam: (lastPage) =>
      lastPage.hasNextPage ? lastPage.page + 1 : undefined,
  })
}

export function useWardrobeSummary() {
  return useQuery({
    queryKey: ['items-summary'],
    queryFn: getWardrobeSummary,
  })
}

export function useItemOutfits(itemId: string | undefined) {
  return useQuery({
    queryKey: ['item-outfits', itemId],
    queryFn: () => getItemOutfits(itemId!),
    enabled: Boolean(itemId),
  })
}

export function useCreateItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateItemPayload) => createItem(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['items'] })
      void queryClient.invalidateQueries({ queryKey: ['items-summary'] })
    },
  })
}

export interface UpdateItemVariables {
  id: string
  payload: UpdateItemPayload
}

export function useUpdateItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, payload }: UpdateItemVariables) =>
      updateItem(id, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['items'] })
      void queryClient.invalidateQueries({ queryKey: ['items-summary'] })
      void queryClient.invalidateQueries({ queryKey: ['item-outfits'] })
      void queryClient.invalidateQueries({ queryKey: ['outfits'] })
    },
  })
}

export function useDeleteItem() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => deleteItem(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['items'] })
      void queryClient.invalidateQueries({ queryKey: ['items-summary'] })
      void queryClient.invalidateQueries({ queryKey: ['item-outfits'] })
      void queryClient.invalidateQueries({ queryKey: ['outfits'] })
    },
  })
}

export interface UpdateItemAvailabilityVariables {
  id: string
  status: ItemAvailabilityStatus
}

export function useUpdateItemAvailability() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id, status }: UpdateItemAvailabilityVariables) =>
      updateItemAvailability(id, status),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: ['items'] })

      const previousLists = queryClient.getQueriesData<
        InfiniteData<PagedResult<ItemDto>>
      >({ queryKey: ['items'] })

      queryClient.setQueriesData<InfiniteData<PagedResult<ItemDto>>>(
        { queryKey: ['items'] },
        (old) => {
          if (!old) {
            return old
          }
          return {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              items: page.items.map((item) =>
                item.id === id ? { ...item, availabilityStatus: status } : item,
              ),
            })),
          }
        },
      )

      return { previousLists }
    },
    onError: (_err, _vars, context) => {
      if (!context) {
        return
      }
      for (const [queryKey, data] of context.previousLists) {
        queryClient.setQueryData(queryKey, data)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['items'] })
      void queryClient.invalidateQueries({ queryKey: ['items-summary'] })
      void queryClient.invalidateQueries({ queryKey: ['outfits'] })
    },
  })
}

export function useClearLaundry() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => clearLaundry(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['items'] })
      void queryClient.invalidateQueries({ queryKey: ['items-summary'] })
      void queryClient.invalidateQueries({ queryKey: ['outfits'] })
    },
  })
}
