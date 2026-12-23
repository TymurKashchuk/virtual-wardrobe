export const ClothingStyle = {
  Casual: 1,
  Sport: 2,
  Business: 3,
  Evening: 4,
} as const

export type ClothingStyle = (typeof ClothingStyle)[keyof typeof ClothingStyle]

export const CLOTHING_STYLE_LABELS: Record<ClothingStyle, string> = {
  [ClothingStyle.Casual]: 'Повсякденний',
  [ClothingStyle.Sport]: 'Спортивний',
  [ClothingStyle.Business]: 'Діловий',
  [ClothingStyle.Evening]: 'Вечірній',
}

export const ItemAvailabilityStatus = {
  Available: 1,
  InLaundry: 2,
  Archived: 3,
} as const

export type ItemAvailabilityStatus =
  (typeof ItemAvailabilityStatus)[keyof typeof ItemAvailabilityStatus]

export const ITEM_AVAILABILITY_LABELS: Record<ItemAvailabilityStatus, string> = {
  [ItemAvailabilityStatus.Available]: 'Доступна',
  [ItemAvailabilityStatus.InLaundry]: 'У пранні',
  [ItemAvailabilityStatus.Archived]: 'Архів',
}

export const MannequinBodyType = {
  Male: 1,
  Female: 2,
} as const

export type MannequinBodyType =
  (typeof MannequinBodyType)[keyof typeof MannequinBodyType]

export const MANNEQUIN_BODY_TYPE_LABELS: Record<MannequinBodyType, string> = {
  [MannequinBodyType.Male]: 'Чоловіча',
  [MannequinBodyType.Female]: 'Жіноча',
}

export const MannequinAppearance = {
  Light: 1,
  Dark: 2,
} as const

export type MannequinAppearance =
  (typeof MannequinAppearance)[keyof typeof MannequinAppearance]

export const MANNEQUIN_APPEARANCE_LABELS: Record<MannequinAppearance, string> = {
  [MannequinAppearance.Light]: 'Білий',
  [MannequinAppearance.Dark]: 'Чорний',
}

export interface MannequinDto {
  id: string
  name: string
  bodyType: MannequinBodyType
  appearance: MannequinAppearance
  height: number
  weight: number
  shoulders: number
  waist: number
  hips: number
  isDefault: boolean
  createdAt: string
  updatedAt: string
}

export interface MannequinListResponse {
  items: MannequinDto[]
  maxPerUser: number
}

export interface CreateMannequinPayload {
  name: string
  bodyType: MannequinBodyType
  appearance: MannequinAppearance
  height: number
  weight: number
  shoulders: number
  waist: number
  hips: number
  setAsDefault?: boolean
}

export interface UpdateMannequinPayload {
  name: string
  bodyType: MannequinBodyType
  appearance: MannequinAppearance
  height: number
  weight: number
  shoulders: number
  waist: number
  hips: number
}

export interface VirtualTryOnPayload {
  mannequinId: string
  outfitId?: string
  itemIds?: string[]
  forceRegenerate?: boolean
}

export interface TryOnStatusResponse {
  cacheHash: string
  hasImage: boolean
  imageUrl: string | null
  hasModel3d: boolean
  model3dUrl: string | null
}

export interface VirtualTryOnResponse {
  status: string
  provider: string
  message: string
  cacheHash: string
  fromCache: boolean
  imageUrl: string | null
  hasModel3d: boolean
  model3dUrl: string | null
  mannequinId: string
  itemIds: string[]
}

export interface AuthResponse {
  accessToken: string
  refreshToken: string
  userId: string
  email: string
  displayName: string
}

export interface RegisterResponse {
  userId: string
  email: string
  displayName: string
  message: string
}

export interface CategoryDto {
  id: number
  code: string
  nameUk: string
  maxPerOutfit: number
  sortOrder: number
}

export interface GarmentTypeDto {
  id: number
  categoryId: number
  code: string
  nameUk: string
  meshKey: string
  sortOrder: number
}

export interface ColorDto {
  id: number
  code: string
  nameUk: string
  hex: string
  isNeutral: boolean
  sortOrder: number
}

export interface ItemColorDto {
  colorId: number
  code: string
  nameUk: string
  hex: string
  isNeutral: boolean
  isPrimary: boolean
}

export const ClothingSeason = {
  None: 0,
  Winter: 1,
  Spring: 2,
  Summer: 4,
  Autumn: 8,
  All: 15,
} as const

export type ClothingSeason = number

export interface ItemDto {
  id: string
  name: string
  categoryId: number
  categoryCode: string
  categoryNameUk: string
  style: ClothingStyle
  seasons: ClothingSeason
  availabilityStatus: ItemAvailabilityStatus
  notes: string | null
  photoKey: string
  thumbKey: string
  colors: ItemColorDto[]
  createdAt: string
  updatedAt: string
  garmentTypeId?: number | null
  garmentTypeCode?: string | null
  garmentTypeNameUk?: string | null
  hasCutout?: boolean
}

export interface AnalyzeItemConfidenceDto {
  category: number
  garmentType: number
  style: number
  seasons: number
}

export interface AnalyzeItemResponse {
  suggestedName: string | null
  categoryId: number | null
  garmentTypeId: number | null
  primaryColorId: number | null
  secondaryColorIds: number[]
  style: ClothingStyle | null
  seasons: ClothingSeason | null
  confidence: AnalyzeItemConfidenceDto
}

export interface PagedResult<T> {
  items: T[]
  totalCount: number
  page: number
  pageSize: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
}

export interface ItemFilterParams {
  categoryIds?: number[]
  colorIds?: number[]
  seasons?: ClothingSeason
  availabilityStatus?: ItemAvailabilityStatus
  search?: string
  sortBy?: 'newest' | 'name'
  page?: number
  pageSize?: number
}

export interface ItemAvailabilityResponse {
  id: string
  availabilityStatus: ItemAvailabilityStatus
}

export interface ClearLaundryResponse {
  updatedCount: number
}

export const UserRole = {
  User: 1,
  Admin: 2,
} as const

export type UserRole = (typeof UserRole)[keyof typeof UserRole]

export interface UserProfileDto {
  id: string
  email: string
  displayName: string
  hasAvatar: boolean
  hasPassword: boolean
  role: UserRole
  createdAt: string
  cityName: string | null
  cityLat: number | null
  cityLon: number | null
}

export interface ApiErrorPayload {
  message?: string
  error?: string
  errors?: Record<string, string[]>
}

export const OutfitSource = {
  Manual: 1,
  Recommendation: 2,
} as const

export type OutfitSource = (typeof OutfitSource)[keyof typeof OutfitSource]

export const OUTFIT_SOURCE_LABELS: Record<OutfitSource, string> = {
  [OutfitSource.Manual]: 'Створено вручну',
  [OutfitSource.Recommendation]: 'Рекомендація',
}

export interface OutfitItemDto {
  itemId: string
  name: string
  categoryId: number
  categoryCode: string
  categoryNameUk: string
  thumbKey: string | null
  position: number
  primaryColorHex: string | null
  availabilityStatus: ItemAvailabilityStatus
}

export interface OutfitSummaryDto {
  id: string
  name: string
  style: ClothingStyle | null
  isFavorite: boolean
  source: OutfitSource
  itemsCount: number
  itemThumbKeys: string[]
  itemIds: string[]
  createdAt: string
  updatedAt: string
  unavailableItemsCount: number
}

export interface OutfitDto {
  id: string
  name: string
  style: ClothingStyle | null
  notes: string | null
  isFavorite: boolean
  source: OutfitSource
  items: OutfitItemDto[]
  createdAt: string
  updatedAt: string
}

export interface OutfitFilterParams {
  search?: string
  isFavorite?: boolean
  style?: ClothingStyle
  page?: number
  pageSize?: number
}

export interface CreateOutfitRequest {
  name: string
  itemIds: string[]
  style?: ClothingStyle | null
  notes?: string | null
  source?: OutfitSource
}

export interface UpdateOutfitRequest {
  name: string
  itemIds: string[]
  style?: ClothingStyle | null
  notes?: string | null
}

export interface ToggleFavoriteResponse {
  isFavorite: boolean
}

export type ShareExpirationHours = 24 | 168 | null

export interface CreateShareLinkRequest {
  expiresInHours: ShareExpirationHours
}

export interface ShareLinkResponse {
  token: string
  shareUrl: string
  expiresAt: string | null
}

export interface ShareLinkStatusResponse {
  isActive: boolean
  expiresAt: string | null
  createdAt: string | null
}

export interface SharedOutfitItemDto {
  itemId: string
  name: string
  categoryNameUk: string
  primaryColorHex: string | null
  thumbUrl: string
}

export interface SharedOutfitDto {
  name: string
  style: ClothingStyle | null
  authorDisplayName: string | null
  items: SharedOutfitItemDto[]
  expiresAt: string | null
}

export interface CategorySummaryDto {
  categoryId: number
  code: string
  nameUk: string
  count: number
}

export interface WardrobeSummaryDto {
  totalCount: number
  maxItemsLimit: number
  categories: CategorySummaryDto[]
  inLaundryCount: number
  archivedCount: number
}

export interface RecommendationRequest {
  style?: ClothingStyle | null
  anchorItemId?: string | null
  excludeHashes?: string[]
  count?: number
  includeLaundry?: boolean
  useWeather?: boolean
}

export interface WeatherContextDto {
  cityName: string | null
  temperatureC: number | null
  feelsLikeC: number | null
  descriptionUk: string | null
  advisoryUk: string | null
  weatherUnavailable: boolean
}

export interface RecommendedOutfitDto {
  combinationHash: string
  score: number
  colorHarmonyScore: number
  styleUnityScore: number
  freshnessScore: number
  explanation: string
  items: ItemDto[]
}

export interface RecommendationResponse {
  outfits: RecommendedOutfitDto[]
  missingRequirements: string[]
  hasMore: boolean
  hasLaundryExcluded: boolean
  availabilityNotice: string | null
  weatherContext: WeatherContextDto | null
}

export interface CitySearchResultDto {
  name: string
  admin1: string | null
  country: string
  latitude: number
  longitude: number
}

export interface CurrentWeatherDto {
  cityName: string
  temperatureC: number
  feelsLikeC: number
  weatherCode: number
  descriptionUk: string
  isPrecipitating: boolean
  recommendedSeasons: ClothingSeason
  suggestOuterwear: boolean
  advisoryUk: string | null
  fetchedAt: string
}
