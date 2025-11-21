<!-- 958cfd63-c112-4de5-9d73-45971b25d314 911961de-f5ca-4584-9ba4-5a8dee657528 -->
# Migrate PDF Service from Cloud Run to Cloud Function

## Overview

Convert the existing Cloud Run PDF generation service to a Cloud Function, copying all code to the `pdf-report-generator` folder and setting up Firebase Functions deployment with GitHub Actions.

## Repository Details

- **New Repository**: `aicomm-firefly-pdf-report-generator-cloud-function`
- **Target Folder**: `/home/dev/Workspace/AICOMM/aicomm-cloud-functions/pdf-report-generator`
- **Deployment**: Firebase Functions via GitHub Actions
- **Secrets**: Same structure as Cloud Run (GCP_PROJECT_ID, STORAGE_BUCKET_NAME, etc.)

## Implementation Steps

### Phase 1: Project Structure Setup

1. **Copy Core Source Code**

   - Copy `src/` directory from `pdf-cloud-run-service/` to `pdf-report-generator/`
   - Copy `assets/` directory (fonts and images) to `pdf-report-generator/`
   - Copy `src/locales/` translation files if they exist

2. **Create Firebase Functions Entry Point**

   - Create new `index.js` in `pdf-report-generator/` root
   - Convert from Cloud Run listener pattern to Firestore trigger
   - Use `onDocumentCreated` from `firebase-functions/v2/firestore`
   - Remove HTTP server code and Firestore listener setup
   - Keep `processPdfData` logic but adapt for function context

3. **Update Dependencies**

   - Copy `package.json` from `pdf-cloud-run-service/`
   - Add `firebase-functions` dependency (v2 for 2nd gen functions)
   - Keep all existing dependencies (firebase-admin, pdfkit, sharp, axios, etc.)
   - Update scripts for Firebase Functions

### Phase 2: Firebase Configuration

4. **Create Firebase Configuration Files**

   - Create `firebase.json` with functions configuration
   - Create `.firebaserc` with project ID configuration
   - Create `.gcloudignore` to exclude unnecessary files from deployment
   - Ensure `assets/` folder is included in deployment

5. **Update Image Loading for Cloud Functions**

   - Verify `src/utils/imageLoader.js` works with bundled assets
   - Ensure `__dirname` paths resolve correctly in Cloud Functions context
   - Test that `assets/imges/` and `assets/fonts/` are accessible

### Phase 3: Code Conversion

6. **Convert Main Entry Point**

   - Replace `index.js` Cloud Run service with Cloud Function trigger
   - Path pattern: `orders/{orderId}/ordersPdfData/{pdfDataId}`
   - Configure function with:
     - `timeoutSeconds: 600` (10 minutes)
     - `memory: '2Gi'`
     - `cpu: 2`
     - `maxInstances: 10`
   - Remove graceful shutdown handlers (not needed for functions)

7. **Update Processing Logic**

   - Keep `processPdfCore` function unchanged
   - Adapt `processPdfData` to work with Firestore trigger event
   - Extract `orderId` and `pdfDataId` from trigger parameters
   - Remove listener-specific code

8. **Remove Cloud Run Specific Code**

   - Remove HTTP server setup (`startHttpServer`)
   - Remove Firestore listener setup (`setupFirestoreListeners`)
   - Remove `SIGTERM` handlers
   - Remove Dockerfile (not needed for Cloud Functions)

### Phase 4: GitHub Actions Setup

9. **Create GitHub Actions Workflow**

   - Create `.github/workflows/deploy.yml` in `pdf-report-generator/`
   - Use Firebase CLI for deployment
   - Steps:
     - Checkout code
     - Authenticate to Google Cloud (Workload Identity)
     - Install Firebase CLI
     - Install Node.js dependencies
     - Deploy functions: `firebase deploy --only functions`
   - Use same secrets structure as Cloud Run deployment

10. **Configure Workflow Secrets**

    - Document required secrets:
      - `GCP_PROJECT_ID`
      - `STORAGE_BUCKET_NAME`
      - `SERVICE_ACCOUNT_EMAIL` (for Workload Identity)
      - `GCP_REGION` (optional, for reference)
    - Note: Secrets need to be added to new repository

### Phase 5: Documentation & Cleanup

11. **Create Documentation**

    - Create `README.md` with Cloud Function setup instructions
    - Document Firebase Functions deployment process
    - Update any references from Cloud Run to Cloud Function
    - Document required secrets

12. **Create Configuration Files**

    - `.gitignore` - exclude node_modules, output, .env, etc.
    - `.firebaserc` - project configuration
    - `firebase.json` - functions configuration
    - `.gcloudignore` - deployment exclusions

13. **Initialize Git Repository**

    - Initialize git in `pdf-report-generator/`
    - Create initial commit
    - Prepare for push to new GitHub repository

## Files to Create/Modify

### New Files:

- `pdf-report-generator/index.js` (Cloud Function entry point)
- `pdf-report-generator/firebase.json`
- `pdf-report-generator/.firebaserc`
- `pdf-report-generator/.gcloudignore`
- `pdf-report-generator/.gitignore`
- `pdf-report-generator/README.md`
- `pdf-report-generator/.github/workflows/deploy.yml`
- `pdf-report-generator/package.json` (updated)

### Copied Files:

- `pdf-report-generator/src/` (entire directory)
- `pdf-report-generator/assets/` (entire directory)

### Files NOT Copied:

- `Dockerfile` (not needed for Cloud Functions)
- `.github/workflows/deploy.yml` from Cloud Run (replaced with new one)
- Cloud Run specific configuration files

## Key Code Changes

### index.js Conversion:

```javascript
// OLD (Cloud Run): Long-running service with listeners
setupFirestoreListeners(firestore);
startHttpServer();

// NEW (Cloud Function): Event-driven trigger
export const generatePdfOnDocumentCreate = onDocumentCreated(
  { document: 'orders/{orderId}/ordersPdfData/{pdfDataId}', ... },
  async (event) => { ... }
);
```

### Function Configuration:

- Timeout: 600 seconds (10 minutes)
- Memory: 2Gi
- CPU: 2
- Max instances: 10
- Trigger: Firestore document creation

## Deployment Process

1. Code is pushed to GitHub repository
2. GitHub Actions workflow triggers
3. Authenticates using Workload Identity
4. Installs Firebase CLI and dependencies
5. Deploys function using `firebase deploy --only functions`
6. Function is live and listening to Firestore triggers

## Verification Steps

- Verify function deploys successfully
- Test with a new `ordersPdfData` document creation
- Verify PDF generation works correctly
- Check logs for any errors
- Verify assets (images/fonts) load correctly
- Confirm PDF uploads to Storage correctly

### To-dos

- [ ] Copy src/ and assets/ directories from pdf-cloud-run-service to pdf-report-generator
- [ ] Create firebase.json, .firebaserc, and .gcloudignore configuration files
- [ ] Create package.json with firebase-functions dependency and update scripts
- [ ] Create new index.js with Cloud Function trigger replacing Cloud Run service code
- [ ] Remove HTTP server, Firestore listeners, and SIGTERM handlers from codebase
- [ ] Create .github/workflows/deploy.yml for Firebase Functions deployment via GitHub Actions
- [ ] Create README.md and update documentation for Cloud Function deployment
- [ ] Initialize git repository, create .gitignore, and prepare for GitHub push