import type { ReactNode } from 'react'
import { Box, Layers, LogOut, Shirt, Sparkles, Star, User } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'

interface AppHeaderProps {
  actions?: ReactNode
}

export function AppHeader({ actions }: AppHeaderProps) {
  const { user, logout } = useAuth()
  const location = useLocation()

  const searchParams = new URLSearchParams(location.search)
  const isFavoritesTab =
    location.pathname === '/outfits' && searchParams.get('favorites') === '1'

  const navItems = [
    {
      label: 'Шафа',
      to: '/wardrobe',
      icon: Shirt,
      active: location.pathname === '/wardrobe',
    },
    {
      label: 'Образи',
      to: '/outfits',
      icon: Layers,
      active: location.pathname.startsWith('/outfits') && !isFavoritesTab,
    },
    {
      label: 'Обране',
      to: '/outfits?favorites=1',
      icon: Star,
      active: isFavoritesTab,
    },
    {
      label: 'Підбір',
      to: '/recommendations',
      icon: Sparkles,
      active: location.pathname === '/recommendations',
    },
    {
      label: 'Примірочна',
      to: '/fitting-room',
      icon: Box,
      active: location.pathname === '/fitting-room',
    },
  ]

  const isProfileActive = location.pathname === '/profile'

  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto max-w-5xl px-4 py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link
              to="/wardrobe"
              className="text-base font-bold tracking-tight text-slate-900"
            >
              Virtual Wardrobe
            </Link>

            <nav aria-label="Основна навігація" className="hidden items-center gap-1 md:flex">
              {navItems.map(({ label, to, icon: Icon, active }) => (
                <Link
                  key={to}
                  to={to}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      to === '/recommendations' && !active
                        ? 'text-amber-500'
                        : to === '/outfits?favorites=1' && !active
                          ? 'text-amber-500'
                          : ''
                    }`}
                  />
                  {label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {actions}

            <Link
              to="/profile"
              title={user?.displayName ?? 'Профіль'}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                isProfileActive
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {user?.displayName ?? 'Профіль'}
              </span>
            </Link>

            <button
              type="button"
              onClick={() => void logout()}
              aria-label="Вийти"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Вийти</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Мобільна навігація"
          className="mt-2 flex items-center gap-1 overflow-x-auto pb-0.5 md:hidden"
        >
          {navItems.map(({ label, to, icon: Icon, active }) => (
            <Link
              key={to}
              to={to}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  )
}
