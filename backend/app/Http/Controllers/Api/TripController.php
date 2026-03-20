<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Incident;
use App\Models\PodEvidence;
use App\Models\Trip;
use App\Models\TripEvent;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class TripController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $role = $request->query('role', 'operations');
        $driverId = $request->query('driver_id');

        $query = Trip::with(['customer', 'driver', 'vehicle', 'events', 'incidents', 'podEvidence'])
            ->orderByDesc('appointment_at');

        if ($role === 'driver' && $driverId) {
            $query->where('driver_id', $driverId);
        }

        return response()->json(['data' => $query->get()]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'origin' => ['required', 'string'],
            'destination' => ['required', 'string'],
            'appointment_at' => ['required', 'date'],
            'estimated_fare' => ['required', 'numeric'],
            'notes' => ['nullable', 'string'],
        ]);

        $trip = Trip::create(array_merge($validated, [
            'code' => 'TRP-'.Str::upper(Str::random(6)),
            'status' => 'pending',
        ]));

        TripEvent::create([
            'trip_id' => $trip->id,
            'event_type' => 'created',
            'notes' => 'Viaje creado desde Operaciones',
            'event_at' => now(),
        ]);

        return response()->json(['data' => $trip], 201);
    }

    public function assign(Request $request, Trip $trip): JsonResponse
    {
        $validated = $request->validate([
            'driver_id' => ['required', 'integer', 'exists:users,id'],
            'vehicle_id' => ['required', 'integer', 'exists:vehicles,id'],
        ]);

        $trip->update([
            'driver_id' => $validated['driver_id'],
            'vehicle_id' => $validated['vehicle_id'],
            'status' => 'assigned',
        ]);

        TripEvent::create([
            'trip_id' => $trip->id,
            'user_id' => $validated['driver_id'],
            'event_type' => 'assigned',
            'notes' => 'Unidad y operador asignados',
            'event_at' => now(),
        ]);

        return response()->json(['data' => $trip->fresh(['driver', 'vehicle'])]);
    }

    public function status(Request $request, Trip $trip): JsonResponse
    {
        $validated = $request->validate([
            'event_type' => ['required', 'string'],
            'status' => ['required', 'string'],
            'notes' => ['nullable', 'string'],
            'lat' => ['nullable', 'numeric'],
            'lng' => ['nullable', 'numeric'],
            'event_at' => ['nullable', 'date'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        $trip->update(['status' => $validated['status']]);

        $event = TripEvent::create([
            'trip_id' => $trip->id,
            'user_id' => $validated['user_id'] ?? null,
            'event_type' => $validated['event_type'],
            'notes' => $validated['notes'] ?? null,
            'lat' => $validated['lat'] ?? null,
            'lng' => $validated['lng'] ?? null,
            'event_at' => isset($validated['event_at']) ? Carbon::parse($validated['event_at']) : now(),
        ]);

        return response()->json(['data' => $event]);
    }

    public function pod(Request $request, Trip $trip): JsonResponse
    {
        $validated = $request->validate([
            'signature' => ['required', 'string'],
            'photos' => ['required', 'array', 'min:1', 'max:3'],
            'photos.*' => ['required', 'string'],
            'notes' => ['nullable', 'string'],
            'lat' => ['nullable', 'numeric'],
            'lng' => ['nullable', 'numeric'],
            'delivered_at' => ['nullable', 'date'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        $signaturePath = $this->storeBase64($validated['signature'], 'signatures');
        $photoPaths = [];

        foreach ($validated['photos'] as $photoBase64) {
            $photoPaths[] = $this->storeBase64($photoBase64, 'photos');
        }

        $pod = PodEvidence::create([
            'trip_id' => $trip->id,
            'user_id' => $validated['user_id'] ?? null,
            'signature_path' => $signaturePath,
            'photo_paths' => $photoPaths,
            'notes' => $validated['notes'] ?? null,
            'lat' => $validated['lat'] ?? null,
            'lng' => $validated['lng'] ?? null,
            'delivered_at' => isset($validated['delivered_at']) ? Carbon::parse($validated['delivered_at']) : now(),
        ]);

        $trip->update([
            'status' => 'delivered',
            'evidence_ok' => true,
            'ready_for_billing' => true,
        ]);

        TripEvent::create([
            'trip_id' => $trip->id,
            'user_id' => $validated['user_id'] ?? null,
            'event_type' => 'delivered',
            'notes' => 'Entrega con evidencia ePOD',
            'lat' => $validated['lat'] ?? null,
            'lng' => $validated['lng'] ?? null,
            'event_at' => $pod->delivered_at,
        ]);

        return response()->json(['data' => $pod], 201);
    }

    public function incident(Request $request, Trip $trip): JsonResponse
    {
        $validated = $request->validate([
            'reason' => ['required', 'string'],
            'photo' => ['nullable', 'string'],
            'notes' => ['nullable', 'string'],
            'reported_at' => ['nullable', 'date'],
            'user_id' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        $photoPath = isset($validated['photo']) ? $this->storeBase64($validated['photo'], 'incidents') : null;

        $incident = Incident::create([
            'trip_id' => $trip->id,
            'user_id' => $validated['user_id'] ?? null,
            'reason' => $validated['reason'],
            'photo_path' => $photoPath,
            'notes' => $validated['notes'] ?? null,
            'reported_at' => isset($validated['reported_at']) ? Carbon::parse($validated['reported_at']) : now(),
        ]);

        $trip->update([
            'status' => 'incident',
            'ready_for_billing' => false,
        ]);

        TripEvent::create([
            'trip_id' => $trip->id,
            'user_id' => $validated['user_id'] ?? null,
            'event_type' => 'incident',
            'notes' => $validated['reason'],
            'event_at' => $incident->reported_at,
        ]);

        return response()->json(['data' => $incident], 201);
    }

    private function storeBase64(string $base64, string $folder): string
    {
        $content = $base64;
        $extension = 'png';

        if (str_contains($base64, ',')) {
            [$meta, $content] = explode(',', $base64, 2);
            if (preg_match('/data:image\/(\w+);base64/', $meta, $matches)) {
                $extension = $matches[1];
            }
        }

        $path = $folder.'/'.Str::uuid().'.'.$extension;
        Storage::disk('public')->put($path, base64_decode($content));

        return $path;
    }
}
