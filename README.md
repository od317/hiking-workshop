# Workshop

Monorepo for the Workshop management system:

- `apps/api` - NestJS API and Prisma database layer
- `apps/mobile` - Expo and React Native mobile application
- `packages/shared` - Shared workspace package
- `infra/docker-compose.dev.yml` - Local PostgreSQL development service

## Prerequisites

- Node.js 20.19 or newer
- pnpm 12.23.0
- Docker Desktop (for PostgreSQL)
- For mobile devices: Expo Go or an Expo development build

Install the pinned pnpm version with Corepack:

```powershell
corepack enable
corepack prepare pnpm@12.23.0 --activate
```

## Install dependencies

From the repository root:

```powershell
pnpm install
```

## Start PostgreSQL

```powershell
docker compose -f infra/docker-compose.dev.yml up -d
```

PostgreSQL is available at:

```text
host: localhost
port: 55432
database: workshop
username: workshop
password: workshop
```

Check the database container:

```powershell
docker compose -f infra/docker-compose.dev.yml ps
```

Stop PostgreSQL when it is no longer needed:

```powershell
docker compose -f infra/docker-compose.dev.yml down
```

Use `down -v` only when you also want to delete the local database volume.

## Configure the API

The API reads `apps/api/.env` from the workspace root. Create it if it does not exist:

```powershell
if (-not (Test-Path apps/api/.env)) { Copy-Item .env.example apps/api/.env }
```

Update `apps/api/.env` with local values. The API requires every value below:

```dotenv
DATABASE_URL="postgresql://workshop:workshop@127.0.0.1:55432/workshop?schema=public"
JWT_ACCESS_SECRET="replace-with-a-random-string-at-least-32-characters"

S3_ENDPOINT="http://localhost:9000"
S3_REGION="auto"
S3_BUCKET="workshop-photos"
S3_ACCESS_KEY="minioadmin"
S3_SECRET_KEY="minioadmin"
```

Optional settings:

```dotenv
PORT=3000
NODE_ENV=development
GEMINI_API_KEY="optional"
ACCESS_TTL_SECONDS=900
REFRESH_TTL_DAYS=30
UPLOAD_DIR="C:/absolute/path/to/uploads"
```

The development database and S3 endpoint values are local examples. S3/MinIO configuration must be provided when file and attachment features are used.

Generate the Prisma client and apply migrations:

```powershell
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
```

## Run the API

From the repository root:

```powershell
pnpm --filter api start:dev
```

The API runs at <http://localhost:3000> by default. The health endpoint is available at:

```text
http://localhost:3000/health
```

You can also create an initial API user:

```powershell
pnpm --filter api create-user <username> <password-8-plus-chars> "Full Name"
```

Run the script with the arguments and environment expected by `apps/api/src/scripts/create-user.ts`.

## Configure and run the mobile app

Set `apps/mobile/.env` to the address where the API is reachable:

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:3000
```

Use a host address reachable from the mobile device or emulator, rather than `localhost`, when running Expo on a physical device or an emulator with network isolation.

Start Expo from the workspace root:

```powershell
pnpm --filter mobile start
```

On the **موديل جديد** screen, **مسح ورقة مواد الطلب** opens the offline sheet scanner before model creation. Print the matching [order materials sheet v3](./apps/docs/order_sheet_v3.html) on A4 at 100% with no margins. The scanner runs locally; review the marks and quantities, return to create the model, then open the prefilled fabric/accessory forms. Review and save each form as usual. See [the document guide](./apps/docs/README.md) for details.

In the Expo terminal, press:

- `w` for web
- `a` for Android
- `i` for iOS on macOS

You can also run commands directly from the app directories:

```powershell
cd apps/api
pnpm start:dev

cd ../mobile
pnpm start
```

## Available validation commands

API build:

```powershell
pnpm --filter api build
```

API lint and tests:

```powershell
pnpm --filter api lint
pnpm --filter api test
pnpm --filter api test:e2e
```

Mobile lint:

```powershell
pnpm --filter mobile lint
```

Prisma schema status:

```powershell
pnpm --filter api exec prisma migrate status
```
