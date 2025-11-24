# Firebase Hosting Deployment Guide

This guide will help you deploy your Yard Domino app to Firebase Hosting.

## Prerequisites

1. **Firebase CLI** - Already installed ✅
2. **Firebase Project** - `yard-domino-d4b68` is configured ✅
3. **Build the app** - Run `npm run build` to create the `dist` folder

## Initial Setup (One-time)

If you haven't initialized Firebase Hosting yet, run:

```bash
firebase init hosting
```

When prompted:
- **What do you want to use as your public directory?** → `dist`
- **Configure as a single-page app?** → `Yes`
- **Set up automatic builds and deploys with GitHub?** → `No` (optional)

## Deployment Steps

### 1. Build the App

```bash
npm run build
```

This creates the production build in the `dist` folder.

### 2. Deploy to Firebase

**Option A: Build and Deploy in one command**
```bash
npm run deploy
```

**Option B: Deploy only (if already built)**
```bash
npm run deploy:hosting
```

**Option C: Manual deployment**
```bash
firebase deploy --only hosting
```

### 3. Verify Deployment

After deployment, Firebase will provide you with:
- **Hosting URL**: `https://yard-domino-d4b68.web.app`
- **Custom Domain** (if configured): Your custom domain

## Configuration

The `firebase.json` file is configured with:
- **Public directory**: `dist` (Vite build output)
- **SPA routing**: All routes redirect to `index.html` for React Router
- **Caching**: Optimized cache headers for assets and HTML

## Custom Domain (Optional)

To add a custom domain:

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project: `yard-domino-d4b68`
3. Navigate to **Hosting** → **Add custom domain**
4. Follow the instructions to verify domain ownership

## Continuous Deployment (Optional)

You can set up automatic deployments with GitHub Actions:

1. Create `.github/workflows/deploy.yml`
2. Add Firebase service account credentials as GitHub secrets
3. Configure the workflow to build and deploy on push to main

## Troubleshooting

### Build fails
- Check that all dependencies are installed: `npm install`
- Verify TypeScript compilation: `npm run build`

### Deployment fails
- Ensure you're logged in: `firebase login`
- Check project selection: `firebase use yard-domino-d4b68`
- Verify `dist` folder exists after build

### 404 errors on routes
- Ensure the rewrite rule in `firebase.json` is correct
- All routes should redirect to `/index.html`

## Useful Commands

```bash
# Login to Firebase
firebase login

# Check current project
firebase use

# List hosting sites
firebase hosting:sites:list

# Preview locally (after build)
npm run preview

# View deployment history
firebase hosting:channel:list
```

