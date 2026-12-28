# Connect App

A small one-to-one chat app: find people, become friends and message them in real time.

Live app: https://connect-app-khaki.vercel.app

## Features

- Sign up and log in with email and password
- Search for people, and send, cancel, accept or decline friend requests
- Real-time messages, unread counts, and a sound when a message arrives
- The open chat is kept in the page address, so a refresh returns to it

## Built with

Next.js, React, TypeScript, Tailwind CSS, Supabase (database, sign-in and real-time updates)

## Run it

Create `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

```
npm install
npm run dev
```

Then open http://localhost:3000.

The database setup is not in this repo. The app expects `profiles`, `friend_requests` and `messages` tables.

Most of the app is in `app/Dashboard.tsx`. See also [JogaJog](https://github.com/Sawon-Paul/JogaJog), a messaging app with profiles and account settings.
