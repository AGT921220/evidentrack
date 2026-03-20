<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Trip;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BillingController extends Controller
{
    public function ready(Request $request): JsonResponse
    {
        $from = $request->query('from');
        $to = $request->query('to');
        $groupBy = $request->query('group_by', 'customer');

        $query = Trip::with(['customer', 'driver', 'vehicle'])
            ->where('ready_for_billing', true)
            ->where('evidence_ok', true)
            ->where('status', 'delivered');

        if ($from) {
            $query->whereDate('appointment_at', '>=', $from);
        }

        if ($to) {
            $query->whereDate('appointment_at', '<=', $to);
        }

        $trips = $query->orderBy('appointment_at')->get();

        if ($groupBy === 'customer') {
            $grouped = $trips->groupBy(fn ($trip) => $trip->customer->name)->map(function ($items, $customer) {
                return [
                    'customer' => $customer,
                    'total_fare' => round($items->sum('estimated_fare'), 2),
                    'count' => $items->count(),
                    'trips' => $items->values(),
                ];
            })->values();

            return response()->json(['data' => $grouped]);
        }

        return response()->json(['data' => $trips]);
    }
}
