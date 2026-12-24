import { useState } from 'react'
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { useAuth } from '../context/useAuth'

interface GoogleSignInButtonProps {
  onError: (message: string | null) => void
  text?: 'signin_with' | 'signup_with' | 'continue_with'
}

export function GoogleSignInButton({
  onError,
  text = 'continue_with',
}: GoogleSignInButtonProps) {
  const { loginWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [isSubmitting, setIsSubmitting] = useState(false)

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
  if (!googleClientId) {
    return null
  }

  const handleSuccess = async (response: CredentialResponse) => {
    if (!response.credential) {
      onError('Не вдалося отримати токен Google.')
      return
    }

    onError(null)
    setIsSubmitting(true)
    try {
      await loginWithGoogle(response.credential)
      navigate('/wardrobe', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        onError(err.message)
      } else {
        onError('Не вдалося увійти через Google. Спробуйте ще раз.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="mt-4">
      <div className="relative my-4 flex items-center">
        <div className="flex-1 border-t border-slate-200" />
        <span className="px-3 text-xs text-slate-400">або</span>
        <div className="flex-1 border-t border-slate-200" />
      </div>

      <div className={`flex justify-center ${isSubmitting ? 'pointer-events-none opacity-60' : ''}`}>
        <GoogleLogin
          onSuccess={(res) => void handleSuccess(res)}
          onError={() => onError('Не вдалося виконати вхід через Google.')}
          text={text}
          locale="uk"
          theme="outline"
          size="large"
          width="334"
        />
      </div>
    </div>
  )
}
