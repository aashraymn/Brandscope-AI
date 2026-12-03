'use client'

import { useState } from 'react'
import Link from 'next/link'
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
  Mail,
  CheckCircle2
} from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!email.trim()) return

    setLoading(true)
    setError('')

    try {
      await api.auth.forgotPassword({
        email: email.trim().toLowerCase()
      })

      setSent(true)
    } catch (err) {
      setError(
        err.message || 'Something went wrong. Please try again.'
      )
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
                {sent ? (
                  <CheckCircle2 className="w-7 h-7 text-green-600" />
                ) : (
                  <Mail className="w-7 h-7 text-coral" />
                )}
              </div>
            </div>

            <CardTitle className="font-display text-2xl">
              {sent ? 'Check your inbox' : 'Forgot Password?'}
            </CardTitle>

            <p className="text-sm text-muted mt-2">
              {sent
                ? 'If an account exists with this email, you will receive a password reset link shortly.'
                : 'Enter your registered email address and we will send you a link to reset your password.'}
            </p>

          </CardHeader>

          <CardContent>

            {error && (
              <div className="flex items-center gap-2 p-3 mb-4 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {!sent ? (

              <form onSubmit={handleSubmit} className="space-y-4">

                <div>
                  <Label className="text-sm font-medium">
                    Email Address
                  </Label>

                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="mt-1.5"
                    autoComplete="email"
                    required
                  />
                </div>

                <Button
                  type="submit"
                  disabled={loading || !email.trim()}
                  className="w-full bg-coral text-white hover:bg-coral-dark h-11"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      Send Reset Link
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>

              </form>

            ) : (

              <div className="space-y-4">

                <div className="p-4 rounded-lg bg-green-50 border border-green-100 text-green-800 text-sm">
                  Please check your inbox and spam folder. The reset link, when sent, expires in 15 minutes.
                </div>

                <Button
                  onClick={() => {
                    setSent(false)
                    setEmail('')
                  }}
                  variant="outline"
                  className="w-full h-11"
                >
                  Try another email
                </Button>

              </div>

            )}

            <div className="text-center mt-6">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 text-sm text-coral font-semibold hover:underline"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Login
              </Link>
            </div>

          </CardContent>

        </Card>

      </div>
    </div>
  )
}