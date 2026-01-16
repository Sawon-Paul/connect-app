'use client';

import { useState, Suspense, useEffect } from 'react';
import { supabase } from '../../utils/supabase'; // Note: We go up two levels (../..)
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

function AuthContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // 1. Read the URL to decide: Login or Signup?
  const view = searchParams.get('view') === 'signup' ? 'signup' : 'login';

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        router.replace('/'); // "Replace" prevents going back to this page
      }
    });
  }, [router]);
  
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [message, setMessage] = useState<{ text: string; type: 'error' | 'success' } | null>(null);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    if (view === 'signup') {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error) setMessage({ text: error.message, type: 'error' });
      else setMessage({ text: 'Success! Check your email.', type: 'success' });
    } else {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) {
        setMessage({ text: error.message, type: 'error' });
      } else {
        router.push('/'); // Send to Dashboard on success
        router.refresh();
      }
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 space-y-8">
        <div className="text-center">
          <h2 className="text-3xl font-extrabold text-gray-900 tracking-tight">
            {view === 'login' ? 'Welcome Back' : 'Create Account'}
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            {view === 'login' ? 'Sign in to access your account' : 'Start connecting in seconds'}
          </p>
        </div>

        <form onSubmit={handleAuth} className="space-y-5">
          {view === 'signup' && (
             <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
              <input
                type="text"
                placeholder="John Doe"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 outline-none transition"
                required
              />
            </div>
          )}
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
            <input
              type="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 outline-none transition"
              required
              suppressHydrationWarning
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
            <input
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 outline-none transition"
              required
            />
          </div>

          {message && (
            <div className={`p-4 rounded-lg text-sm font-medium text-center ${message.type === 'error' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700 border border-green-200'}`}>
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 transition disabled:opacity-70"
          >
            {loading ? 'Processing...' : view === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <div className="flex flex-col items-center space-y-4 text-sm">
          <div className="text-gray-600">
            {view === 'login' ? (
              <>
                Don't have an account?{' '}
                <Link href="/auth?view=signup" className="font-bold text-blue-600 hover:text-blue-500 transition">
                  Sign Up
                </Link>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <Link href="/auth?view=login" className="font-bold text-blue-600 hover:text-blue-500 transition">
                  Log In
                </Link>
              </>
            )}
          </div>
          
           <Link href="/" className="text-gray-400 hover:text-gray-600 transition">
             ← Back to Home
           </Link>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center text-blue-600">Loading...</div>}>
      <AuthContent />
    </Suspense>
  );
}