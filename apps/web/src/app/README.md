# Angular application structure

This app uses standalone Angular components and feature-first organization. Route URLs stay in `app.routes.ts`; feature services own API base paths and HTTP transport.

```text
src/app/
|-- app.config.ts                 # Application providers
|-- app.routes.ts                 # Lazy routes; public URLs are kept here
|-- core/
|   |-- auth/                     # Session, guards, and auth interceptor
|   |-- http/                     # Shared authenticated API transport
|   |-- i18n/                     # Language state and translation setup
|   `-- tenant/                   # Tenant config and branding
`-- features/
    |-- auth/pages/               # School and Super Admin login pages
    |-- parent/                   # Parent portal page and service
    |-- platform/
    |   |-- billing/              # Platform billing page
    |   |-- console/              # Schools, users, finance, and workspace pages
    |   |-- dashboard/            # Platform dashboard page
    |   |-- layout/               # Shared Super Admin shell
    |   |-- operations/           # Platform operations page
    |   |-- schools/              # School registration page
    |   |-- services/             # Platform API and reporting services
    |   `-- styles/               # Shared platform styles
    |-- public/pages/             # Public welcome page
    `-- school/                   # School feature pages and domain services
```

## Component files

Keep a routed page's implementation together in its feature folder:

```text
students/
|-- students.page.ts
|-- students.page.html
|-- students.page.scss
`-- students.page.spec.ts
```

Components use external templates and SCSS. The Angular CLI defaults in `angular.json` keep those files and a spec when generating new components.

## Services

Keep cross-cutting services in `core/`. Keep domain API services in the owning feature's `services/` folder. Feature API services extend `ApiClientService`, which provides typed HTTP verbs and applies the feature's API root to resource paths. Components should inject their domain service rather than `HttpClient`.

## Existing workflows

- Start the Angular web app: `pnpm --filter @smart-school/web start`
- Build the Angular web app: `pnpm --filter @smart-school/web build`
- The Angular app remains separate from the Ionic mobile app under `apps/mobile`.
