'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ArrowRight, Sparkles, Loader2, AlertCircle, ShieldCheck } from 'lucide-react'

export default function LoginPage() {
  const [step, setStep] = useState('credentials') // 'credentials' | 'otp'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const { login, verifyLoginOtp } = useAuth()
  const router = useRouter()

  const handleCredentialsSubmit = async (e) => {
    e.preventDefault()
    if (!email || !password) return
    setLoading(true)
    setError('')
    try {
      const data = await login(email, password)
      if (data.otpRequired) {
        setStep('otp')
        setInfo('We emailed a 6-digit code to ' + email + '. Enter it below to finish logging in.')
      }
    } catch (err) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  const handleOtpSubmit = async (e) => {
    e.preventDefault()
    if (!code) return
    setLoading(true)
    setError('')
    try {
      await verifyLoginOtp(email, code)
      router.push('/dashboard')
    } catch (err) {
      setError(err.message || 'Incorrect or expired code')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    setLoading(true)
    setError('')
    setInfo('')
    try {
      await login(email, password)
      setInfo('A new code has been sent to ' + email + '.')
    } catch (err) {
      setError(err.message || 'Could not resend code')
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
              <div className="font-bold text-xl">BrandScope <span className="text-coral">AI</span></div>
            </div>
            <CardTitle className="font-display text-2xl">
              {step === 'credentials' ? 'Welcome back' : 'Enter your code'}
            </CardTitle>
            <p className="text-sm text-muted">
              {step === 'credentials' ? 'Sign in to your dashboard' : 'Check your email for a 6-digit code'}
            </p>
          </CardHeader>
          <CardContent>
            {error && (
              <div className="flex items-center gap-2 p-3 mb-4 rounded-lg bg-red-50 border border-red-100 text-red-700 text-sm">
                <AlertCircle className="w-4 h-4 shrink-0" />{error}
              </div>
            )}
            {info && !error && (
              <div className="flex items-center gap-2 p-3 mb-4 rounded-lg bg-blue-50 border border-blue-100 text-blue-700 text-sm">
                <ShieldCheck className="w-4 h-4 shrink-0" />{info}
              </div>
            )}

            {step === 'credentials' && (
              <form onSubmit={handleCredentialsSubmit} className="space-y-4">
                <div>
                  <Label className="text-sm font-medium">Email</Label>
                  <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="mt-1.5" required />
                </div>
                <div>
                  <Label className="text-sm font-medium">Password</Label>
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="mt-1.5" required />
                </div>
                <div className="flex justify-end -mt-2">
                  <Link
                   href="/forgot-password"
                   className="text-sm text-coral font-semibold hover:underline"
                   >
                    Forgot Password?
                    </Link>
                </div>
                <Button type="submit" disabled={loading} className="w-full bg-coral text-white hover:bg-coral-dark h-11">
                  {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Signing in...</> : <>Log In <ArrowRight className="w-4 h-4 ml-2" /></>}
                </Button>
              </form>
            )}

            {step === 'otp' && (
              <form onSubmit={handleOtpSubmit} className="space-y-4">
                <div>
                  <Label className="text-sm font-medium">6-digit code</Label>
                  <Input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="123456"
                    className="mt-1.5 text-center text-lg tracking-[0.5em]"
                    required
                  />
                </div>
                <Button type="submit" disabled={loading} className="w-full bg-coral text-white hover:bg-coral-dark h-11">
                  {loading ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Verifying...</> : <>Verify & Log In <ArrowRight className="w-4 h-4 ml-2" /></>}
                </Button>
                <div className="flex items-center justify-between text-sm">
                  <button type="button" onClick={() => { setStep('credentials'); setCode(''); setError(''); setInfo('') }} className="text-muted hover:underline">
                    Back
                  </button>
                  <button type="button" onClick={handleResend} disabled={loading} className="text-coral font-semibold hover:underline">
                    Resend code
                  </button>
                </div>
              </form>
            )}

            {step === 'credentials' && (
              <div className="text-center text-sm text-muted mt-6">
                Don&apos;t have an account?{' '}
                <button onClick={() => router.push('/register')} className="text-coral font-semibold hover:underline">Sign up</button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}