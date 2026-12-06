# VUDesk

A responsive creator-workspace prototype for VUDesk, an independent commission-management platform for the IMVU community.

## Stack
- React + TypeScript + Vite
- Custom CSS
- GSAP for restrained page entrance motion
- Lucide React icons

## Current scope
This first slice implements the creator overview dashboard, a working create-commission dialog, searchable commission preview, notification popover, responsive navigation, and browser-local persistence for demo commissions.

The data is demo data. It is stored in the current browser's localStorage and is not shared or backed up. Authentication, Supabase, real messaging, payment processing, and other workspace pages are intentionally not implemented yet.

## Run locally
`npm install`
`npm run dev`

## Build
`npm run build`

## Deploy
Connect the repository to Cloudflare Pages. Build command: `npm run build`. Output directory: `dist`.
