# CRM + HRMS Enterprise Frontend (v3.1.0)

Independent Next.js 15 App Router frontend application for the CRM + HRMS Enterprise Suite.

---

## Architecture Highlights
- **Framework**: Next.js 15 (App Router, React 19, TypeScript strict mode)
- **Styling**: Tailwind CSS + shadcn/ui design tokens
- **Data & State**: TanStack Query v5 + Zustand v5
- **Forms & Validation**: React Hook Form + Zod
- **Notifications**: Sonner toast system
- **Dark/Light Mode**: next-themes
- **Backend API Integration**: Independent REST client targeting `-crm-hrms-api-`

---

## Getting Started

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Environment Configuration
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Verify the following variables:
- `NEXT_PUBLIC_API_BASE_URL`: URL of the NestJS backend API (default: `http://localhost:3000/api/v1`)
- `NEXT_PUBLIC_TENANT_ID`: Tenant ID header (default: `demo`)

### 3. Run Development Server
```bash
pnpm run dev
```
Open [http://localhost:3001](http://localhost:3001) in your browser.

---

## Project Structure
```text
src/
├── app/                  # App Router layouts, routes, error boundaries
├── components/
│   ├── ui/               # shadcn/ui primitives (Button, etc.)
│   ├── layout/           # AppSidebar, AppHeader, AppShell, Breadcrumbs
│   ├── forms/            # Form controls
│   ├── tables/           # Data tables
│   ├── feedback/         # ToastProvider, Modals, Empty states
│   └── providers/        # QueryClientProvider, ThemeProvider
├── features/             # Feature domain modules (CRM, HR)
├── lib/
│   ├── api/              # Enterprise typed apiClient.ts
│   ├── error/            # ApiError normalizer
│   └── permissions/      # Permission keys
├── schemas/              # designTokens.ts, Zod schemas
├── stores/               # Zustand state (uiStore.ts)
└── utils/                # cn.ts helper
```
