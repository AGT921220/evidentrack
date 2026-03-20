<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TripEvent extends Model
{
    protected $fillable = ['trip_id', 'user_id', 'event_type', 'notes', 'lat', 'lng', 'event_at'];

    protected function casts(): array
    {
        return [
            'event_at' => 'datetime',
            'lat' => 'float',
            'lng' => 'float',
        ];
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
