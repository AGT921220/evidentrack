<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BillingController;
use App\Http\Controllers\Api\TripController;
use Illuminate\Support\Facades\Route;

Route::post('/auth/login', [AuthController::class, 'login']);

Route::get('/trips', [TripController::class, 'index']);
Route::post('/trips', [TripController::class, 'store']);
Route::post('/trips/{trip}/assign', [TripController::class, 'assign']);
Route::post('/trips/{trip}/status', [TripController::class, 'status']);
Route::post('/trips/{trip}/pod', [TripController::class, 'pod']);
Route::post('/trips/{trip}/incident', [TripController::class, 'incident']);

Route::get('/billing/ready', [BillingController::class, 'ready']);
