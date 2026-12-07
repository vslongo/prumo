<?php

declare(strict_types=1);

use App\Modules\ServiceTypes\Http\Controllers\ServiceTypeController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'tenant'])->group(function () {
    Route::apiResource('service-types', ServiceTypeController::class)->only(['index', 'store', 'update', 'destroy']);
    // Tipos padrão (ADR 0011): personalizar = copiar para a oficina e ocultar o original.
    Route::post('service-types/{serviceType}/customize', [ServiceTypeController::class, 'customize']);
    Route::post('service-types/{serviceType}/hide', [ServiceTypeController::class, 'hide']);
    Route::delete('service-types/{serviceType}/hide', [ServiceTypeController::class, 'unhide']);
});
