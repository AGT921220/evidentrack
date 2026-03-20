<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Customer extends Model
{
    protected $fillable = ['name', 'contact_name', 'contact_phone'];

    public function trips(): HasMany
    {
        return $this->hasMany(Trip::class);
    }
}
