import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { GuestOnlyRoute, ProtectedRoute } from './components/RouteGuards'
import { AuthProvider } from './context/AuthContext'
import { ConfirmEmailPage } from './pages/ConfirmEmailPage'
import { LoginPage } from './pages/LoginPage'
import { OutfitBuilderPage } from './pages/OutfitBuilderPage'
import { OutfitsPage } from './pages/OutfitsPage'
import { ProfilePage } from './pages/ProfilePage'
import { RecommendationsPage } from './pages/RecommendationsPage'
import { RegisterPage } from './pages/RegisterPage'
import { SharedOutfitPage } from './pages/SharedOutfitPage'
import { WardrobePage } from './pages/WardrobePage'

const FittingRoomPage = lazy(() => import('./pages/FittingRoomPage'))

function FittingRoomFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
      Завантаження 3D-примірочної...
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/confirm-email" element={<ConfirmEmailPage />} />
          <Route path="/shared/outfits/:token" element={<SharedOutfitPage />} />

          <Route element={<GuestOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/wardrobe" element={<WardrobePage />} />
            <Route path="/outfits" element={<OutfitsPage />} />
            <Route path="/outfits/new" element={<OutfitBuilderPage />} />
            <Route path="/outfits/:id/edit" element={<OutfitBuilderPage />} />
            <Route path="/recommendations" element={<RecommendationsPage />} />
            <Route
              path="/fitting-room"
              element={
                <Suspense fallback={<FittingRoomFallback />}>
                  <FittingRoomPage />
                </Suspense>
              }
            />
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route path="*" element={<Navigate to="/wardrobe" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
