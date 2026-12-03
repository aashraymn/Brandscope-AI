'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Loader2,
  AlertCircle,
  LockKeyhole,
  CheckCircle2
} from 'lucide-react'

export default function ResetPasswordPage() {
  const [token, setToken] = useState('')
  const [tokenReady, setTokenReady] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const router = useRouter()

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setToken(params.get('token') || '')
    setTokenReady(true)
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!token) {
      setError('This reset link is invalid. Please request a new one.')
      return
    }

    if (password.length < 6 || password.length > 128) {
      setError('Password must be between 6 and 128 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)

    try {
      await api.auth.resetPassword({
        token,
        newPassword: password
      })

      setSuccess(true)
      setPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(err.message || 'Password reset failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="pt-24 min-h-screen bg-radial-coral flex items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <Card className="border-border glow-shadow">

          <CardHeader className="text-center">

            <div className="flex items-center justify-center gap-2.5 mb-4">
              <div className="w-8 h-8 rounded-full bg-coral flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>

              <div className="font-bold text-xl">
                BrandScope <span className="text-coral">AI</span>
              </div>
            </div>

            <div className="flex justify-center mb-3">
              <div className="w-14 h-14 rounded-full bg-coral/10 flex items-center justify-center">
                {success ? (
                  <CheckCircle2 className="w-7 h-7 text-green-600" />
                ) : (
                  <LockKeyhole className="w-7 h-7 text-coral" />
                )}
              </div>
            </div>

            <CardTitle className="font-display text-2xl">
              {success
                ? 'Password Updated!'
                : 'Create New Password'}
            </CardTitle>

            <p className="text-sm text-muted mt-2">
              {success
                ? 'Your password has been successfully changed. You can now log in using your new password.'
                : 'Choose a new password for your BrandScope AI account.'}
            </p>

          </CardHeader>

          <CardContent>

            {error && (
              <div className="flex items-center gap-2 p-3 mb-4 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {success ? (

              <Button
                onClick={() => router.push('/login')}
                className="w-full bg-coral text-white hover:bg-coral-dark h-11"
              >
                Back to Login
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>

            ) : !tokenReady ? (

              <div className="flex justify-center py-6">
                <Loader2 className="w-6 h-6 animate-spin text-coral" />
              </div>

            ) : !token ? (

              <div className="space-y-4">
                <p className="text-sm text-muted text-center">
                  This reset link is missing its security token.
                </p>

                <Link
                  href="/forgot-password"
                  className="block text-center text-coral font-semibold hover:underline"
                >
                  Request a new reset link
                </Link>
              </div>

            ) : (

              <form onSubmit={handleSubmit} className="space-y-4">

                <div>
                  <Label className="text-sm font-medium">
                    New Password
                  </Label>

                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="mt-1.5"
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={128}
                    required
                  />
                </div>

                <div>
                  <Label className="text-sm font-medium">
                    Confirm New Password
                  </Label>

                  <Input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="mt-1.5"
                    autoComplete="new-password"
                    minLength={6}
                    maxLength={128}
                    required
                  />
                </div>

                <p className="text-xs text-muted">
                  Password must contain at least 6 characters.
                </p>

                <Button
                  type="submit"
                  disabled={loading || !password || !confirmPassword}
                  className="w-full bg-coral text-white hover:bg-coral-dark h-11"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Updating Password...
                    </>
                  ) : (
                    <>
                      Reset Password
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>

              </form>
            )}

            {!success && (
              <div className="text-center mt-6">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 text-sm text-coral font-semibold hover:underline"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to Login
                </Link>
              </div>
            )}

          </CardContent>
        </Card>
      </div>
    </div>
  )
}