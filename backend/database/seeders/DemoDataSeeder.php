<?php

namespace Database\Seeders;

use App\Models\Customer;
use App\Models\Trip;
use App\Models\TripEvent;
use App\Models\User;
use App\Models\Vehicle;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $operations = User::create([
            'name' => 'Equipo Operaciones',
            'email' => 'operations@demo.com',
            'password' => Hash::make('demo1234'),
            'role' => 'operations',
        ]);

        $drivers = collect([
            ['Luis Mendoza', 'luis@demo.com'],
            ['Ana Rojas', 'ana@demo.com'],
            ['Marco Pineda', 'marco@demo.com'],
            ['Sofia Paredes', 'sofia@demo.com'],
            ['Diego Luna', 'diego@demo.com'],
        ])->map(fn ($driver) => User::create([
            'name' => $driver[0],
            'email' => $driver[1],
            'password' => Hash::make('demo1234'),
            'role' => 'driver',
        ]));

        $customers = collect([
            'Retail Norte',
            'Farmacia Central',
            'Electro Mayorista',
        ])->map(fn ($name) => Customer::create(['name' => $name]));

        $vehicles = collect([
            ['UN-101', 'ABC-123'],
            ['UN-102', 'BCD-234'],
            ['UN-103', 'CDE-345'],
            ['UN-104', 'DEF-456'],
            ['UN-105', 'EFG-567'],
        ])->map(fn ($vehicle) => Vehicle::create([
            'code' => $vehicle[0],
            'plate' => $vehicle[1],
            'type' => 'Camioneta 3.5T',
        ]));

        $statuses = [
            'pending', 'pending', 'assigned', 'in_route',
            'delivered', 'delivered', 'delivered', 'delivered',
            'incident', 'incident', 'at_risk', 'at_risk',
        ];

        foreach (range(1, 12) as $index) {
            $status = $statuses[$index - 1];
            $driver = $drivers[($index - 1) % $drivers->count()];
            $trip = Trip::create([
                'code' => 'TRP-'.str_pad((string) $index, 4, '0', STR_PAD_LEFT),
                'customer_id' => $customers[($index - 1) % $customers->count()]->id,
                'driver_id' => $driver->id,
                'vehicle_id' => $vehicles[($index - 1) % $vehicles->count()]->id,
                'origin' => 'CEDIS '.(($index % 3) + 1),
                'destination' => 'Sucursal '.(($index % 6) + 1),
                'appointment_at' => Carbon::now()->subDays(2)->addHours($index),
                'estimated_fare' => 1200 + ($index * 115),
                'notes' => $status === 'at_risk' ? 'Riesgo por ventana de entrega ajustada' : 'Entrega demo',
                'status' => $status,
                'evidence_ok' => $status === 'delivered',
                'ready_for_billing' => $status === 'delivered',
            ]);

            TripEvent::create([
                'trip_id' => $trip->id,
                'user_id' => $operations->id,
                'event_type' => 'created',
                'notes' => 'Viaje creado en demo seed',
                'event_at' => $trip->appointment_at->copy()->subHours(4),
            ]);

            TripEvent::create([
                'trip_id' => $trip->id,
                'user_id' => $driver->id,
                'event_type' => $status,
                'notes' => 'Estado inicial de demo',
                'event_at' => $trip->appointment_at->copy()->subHour(),
            ]);
        }
    }
}
