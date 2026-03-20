# TMS Lite + ePOD (Demo Producto)

Demo móvil + API para transporte/logística enfocada en el flujo:
**Entrega -> Evidencia -> Listo para cobrar**.

## Estructura

- `backend/` Laravel API REST + MySQL
  - `app/Models`: `User`, `Customer`, `Vehicle`, `Trip`, `TripEvent`, `PodEvidence`, `Incident`
  - `app/Http/Controllers/Api`: `AuthController`, `TripController`, `BillingController`
  - `database/migrations`: tablas MVP del dominio logístico
  - `database/seeders/DemoDataSeeder.php`: seed demo comercial
  - `routes/api.php`: endpoints de demo
- `mobile/` React Native (Expo + TypeScript)
  - `App.tsx`: login rápido, modo Operaciones y Operador, ePOD, offline-first, sync queue y export PDF/CSV.

## Entidades (MVP)

- `users` (role: `operations` | `driver`)
- `customers`
- `vehicles`
- `trips`
- `trip_events` (timeline)
- `pod_evidences` (firma/fotos/meta)
- `incidents`

## Backend - correr

1. Requisitos:
   - PHP 8.3+, Composer, MySQL.
   - Extensiones PHP: `xml`, `dom`, `xmlwriter` (necesarias para Artisan/Composer scripts).
2. Configura DB en `backend/.env`:
   - `DB_DATABASE=tms_lite`
   - `DB_USERNAME=root`
   - `DB_PASSWORD=...`
3. Ejecuta:
   - `cd backend`
   - `composer install`
   - `php artisan key:generate`
   - `php artisan migrate --seed`
   - `php artisan storage:link`
   - `php artisan serve`

### Credenciales demo

- Operaciones: `operations@demo.com` / `demo1234`
- Operadores: `luis@demo.com`, `ana@demo.com`, `marco@demo.com`, `sofia@demo.com`, `diego@demo.com` (password: `demo1234`)

## App móvil - correr

1. `cd mobile`
2. `npm install`
3. `npx expo start`
4. Abre en Expo Go (Android/iOS) o simulador.

> La app está preparada para demo offline con seed local y cola de sincronización.  
> Si hay internet y backend levantado, intenta enviar la cola automáticamente.

## Endpoints API MVP

- `POST /api/auth/login`
- `GET /api/trips?role=driver|operations`
- `POST /api/trips`
- `POST /api/trips/{id}/assign`
- `POST /api/trips/{id}/status`
- `POST /api/trips/{id}/pod`
- `POST /api/trips/{id}/incident`
- `GET /api/billing/ready`

## Script de demo (2 minutos)

1. Abre app -> `Entrar como Operaciones`.
2. Muestra dashboard y crea un viaje rápido.
3. Abre detalle y asigna operador + unidad.
4. Cambia modo -> `Entrar como Operador`.
5. En `Mis viajes`: `Iniciar ruta` -> `Llegué` -> capturar firma + 1 foto -> `Entregué`.
6. Regresa a Operaciones: el viaje aparece como **Entregado** y **Listo para cobrar**.
7. Presiona `Exportar PDF` o `Exportar CSV` y compartir archivo desde el celular.

## Alcance fuera de MVP

- Sin optimización de rutas, mapas avanzados, CFDI o integraciones ERP/GPS empresariales.
