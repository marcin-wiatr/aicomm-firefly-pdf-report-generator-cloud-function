# AICOMM Firefly PDF Report Generator - Cloud Function

Cloud Function that automatically generates PDFs from Firestore `ordersPdfData` documents using Firestore triggers.

## Overview

This Cloud Function is triggered when a new document is created in the `orders/{orderId}/ordersPdfData` subcollection. It:

1. Generates a PDF using the document data (using `proceduresFromTemplates` pre-populated by mobile app)
2. Uploads the PDF to Firebase Storage (`/pdftest/` folder)
3. Updates the `ordersPdfData` document status to `GENERATED` or `ERROR`

## Architecture

- **Service**: Google Cloud Function (2nd generation)
- **Trigger**: Firestore document creation (`onDocumentCreated`)
- **Storage**: Firebase Storage (`/pdftest/` path)
- **Authentication**: Workload Identity (GCP-native)
- **CI/CD**: GitHub Actions with Firebase CLI

## Project Structure

```
pdf-report-generator/
├── src/
│   ├── pdfGenerator.js       # PDF generation logic
│   ├── storageService.js     # Firebase Storage operations
│   ├── firestoreService.js   # Firestore update operations
│   ├── utils/                # Utility functions
│   └── locales/              # Translation files
├── assets/                   # Fonts and images (bundled with function)
│   ├── fonts/                # OpenSans font files
│   └── imges/                # Logo, thumbnails, background, stamp
├── index.js                  # Cloud Function entry point
├── package.json              # Dependencies
├── firebase.json             # Firebase configuration
├── .firebaserc               # Firebase project configuration
└── .github/workflows/        # GitHub Actions deployment
```

## Function Configuration

- **Timeout**: 600 seconds (10 minutes)
- **Memory**: 2Gi
- **CPU**: 2
- **Max Instances**: 10
- **Trigger Path**: `orders/{orderId}/ordersPdfData/{pdfDataId}`

## Setup

### Prerequisites

- Node.js 18+
- Firebase CLI
- Google Cloud Project with:
  - Firestore enabled
  - Firebase Storage enabled
  - Workload Identity configured for GitHub Actions

### Local Development

1. Install dependencies:
```bash
npm install
```

2. Set up Firebase (if not already done):
```bash
firebase login
firebase use aicomm-insp
```

3. Run emulator (optional):
```bash
npm start
```

### Deployment

Deployment is automated via GitHub Actions when code is pushed to `main` branch.

#### Manual Deployment

1. Authenticate:
```bash
firebase login
```

2. Deploy function:
```bash
npm run deploy
```

Or:
```bash
firebase deploy --only functions
```

## Required Secrets

The following secrets must be configured in the GitHub repository:

- `GCP_PROJECT_ID`: Google Cloud Project ID (e.g., `aicomm-insp`)
- `STORAGE_BUCKET_NAME`: Firebase Storage bucket name (e.g., `aicomm-insp.appspot.com`)
- `FIREBASE_TOKEN`: Firebase CLI authentication token (for GitHub Actions)
- `SERVICE_ACCOUNT_EMAIL`: Service account email for Workload Identity (e.g., `pdf-service-account@aicomm-insp.iam.gserviceaccount.com`)

### Getting Firebase Token

For GitHub Actions, you need a Firebase token:

```bash
firebase login:ci
```

This will output a token that should be added as `FIREBASE_TOKEN` secret in GitHub.

## How It Works

1. Mobile app creates a new document in `orders/{orderId}/ordersPdfData/{pdfDataId}`
2. Cloud Function is automatically triggered
3. Function reads the document data (including `proceduresFromTemplates`)
4. PDF is generated using PDFKit with bundled assets (fonts, images)
5. PDF is uploaded to Firebase Storage at `pdftest/{fileName}.pdf`
6. Document status is updated to `GENERATED` or `ERROR`

## Assets

All assets (fonts and images) are bundled with the Cloud Function deployment:
- **Fonts**: OpenSans (Regular, SemiBold, Bold) from `assets/fonts/`
- **Images**: Logo, thumbnails, background, stamp from `assets/imges/`

These are included in the deployment package and loaded at runtime (no external storage needed).

## Differences from Cloud Run Version

- **Event-driven**: One function invocation per document (no long-running service)
- **No HTTP server**: Functions don't need health check endpoints
- **No listeners**: Uses Firestore triggers instead of real-time listeners
- **Simpler deployment**: Firebase CLI instead of Docker + Cloud Build
- **Automatic scaling**: Cloud Functions handle scaling automatically

## Troubleshooting

### Function not triggering

- Verify the document path matches: `orders/{orderId}/ordersPdfData/{pdfDataId}`
- Check Firestore rules allow function to read documents
- Verify function is deployed and active

### PDF generation fails

- Check logs in Cloud Functions console
- Verify `proceduresFromTemplates` field exists in document
- Ensure assets (fonts/images) are included in deployment
- Check Firebase Storage permissions

### Deployment fails

- Verify Firebase token is valid
- Check Workload Identity is configured correctly
- Ensure service account has required permissions:
  - `roles/datastore.user`
  - `roles/storage.objectAdmin`
  - `roles/firebase.admin`

## License

ISC

