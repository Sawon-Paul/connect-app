'use client';

import { useEffect, useState } from 'react';
import { supabase } from '../utils/supabase';
import Dashboard from './Dashboard'; // Make sure you have Dashboard.tsx!
import Link from 'next/link';

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check if user is already logged in
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  if (loading) return <div className="flex h-screen items-center justify-center text-blue-600">Loading...</div>;

  // 1. If Logged In -> Show Dashboard
  if (session) {
    return <Dashboard session={session} />;
  }

  // 2. If Not Logged In -> Show Landing Page
  return (
    <div className="flex flex-col min-h-screen bg-white">
      {/* Navbar */}
      <nav className="flex items-center justify-between p-6 max-w-7xl mx-auto w-full">
        <div className="text-2xl font-bold text-blue-600 tracking-tight">Connect.</div>
        <div className="space-x-6">
          <Link href="/auth?view=login" className="text-gray-600 hover:text-blue-600 font-medium transition">
            Log In
          </Link>
          <Link href="/auth?view=signup" className="bg-blue-600 text-white px-5 py-2.5 rounded-full font-medium hover:bg-blue-700 transition shadow-lg shadow-blue-200">
            Sign Up
          </Link>
        </div>
      </nav>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center text-center px-4">
        <h1 className="text-5xl md:text-7xl font-extrabold text-gray-900 tracking-tight mb-6 leading-tight">
          Connect with your world <br className="hidden md:block" /> in <span className="text-blue-600">Real-Time.</span>
        </h1>
        <p className="text-lg md:text-xl text-gray-500 max-w-2xl mb-10 leading-relaxed">
          Experience seamless messaging, instant friend connections, and crystal clear communication. 
          Simple, fast, and secure.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
          <Link href="/auth?view=signup" className="bg-blue-600 text-white px-8 py-4 rounded-xl text-lg font-bold hover:bg-blue-700 transition shadow-xl shadow-blue-200">
            Get Started Free
          </Link>
          <Link href="/auth?view=login" className="bg-gray-50 text-gray-700 px-8 py-4 rounded-xl text-lg font-bold hover:bg-gray-100 transition border border-gray-200">
            Log In
          </Link>
        </div>
      </main>
      
      <footer className="py-8 text-center text-gray-400 text-sm border-t border-gray-100">
        © 2026 Connect App. All rights reserved.
      </footer>
    </div>
  );
}