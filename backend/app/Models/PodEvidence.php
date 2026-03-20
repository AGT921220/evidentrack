<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PodEvidence extends Model
{
    protected $fillable = [
        'trip_id',
        'user_id',
        'signature_path',
        'photo_paths',
        'notes',
        'lat',
        'lng',
        'delivered_at',
    ];

    protected function casts(): array
    {
        return [
            'photo_paths' => 'array',
            'delivered_at' => 'datetime',
            'lat' => 'float',
            'lng' => 'float',
        ];
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }
}
