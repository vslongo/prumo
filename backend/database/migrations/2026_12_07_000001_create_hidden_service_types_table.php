<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Tipos de serviço padrão que a oficina ocultou da lista (ADR 0011). */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('hidden_service_types', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('tenant_id')->constrained();
            $table->foreignUuid('service_type_id')->constrained();
            $table->timestamps();

            $table->unique(['tenant_id', 'service_type_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('hidden_service_types');
    }
};
