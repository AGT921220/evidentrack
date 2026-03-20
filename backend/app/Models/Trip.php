<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Trip extends Model
{
    protected $fillable = [
        'code',
        'customer_id',
        'driver_id',
        'vehicle_id',
        'origin',
        'destination',
        'appointment_at',
        'estimated_fare',
        'notes',
        'status',
        'evidence_ok',
        'ready_for_billing',
    ];

    protected function casts(): array
    {
        return [
            'appointment_at' => 'datetime',
            'estimated_fare' => 'float',
            'evidence_ok' => 'boolean',
            'ready_for_billing' => 'boolean',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function driver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'driver_id');
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function events(): HasMany
    {
        return $this->hasMany(TripEvent::class);
    }

    public function podEvidence(): HasMany
    {
        return $this->hasMany(PodEvidence::class);
    }

    public function incidents(): HasMany
    {
        return $this->hasMany(Incident::class);
    }
}
