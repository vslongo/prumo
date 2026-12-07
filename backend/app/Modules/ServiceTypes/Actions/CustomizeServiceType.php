<?php

declare(strict_types=1);

namespace App\Modules\ServiceTypes\Actions;

use App\Modules\ServiceTypes\Data\ServiceTypeData;
use App\Modules\ServiceTypes\Models\ServiceType;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Copia um tipo padrão para a oficina (para ela editar) e oculta o original (ADR 0011). */
final class CustomizeServiceType
{
    public function __construct(
        private readonly CreateServiceType $create,
        private readonly HideServiceType $hide,
    ) {}

    public function handle(ServiceType $serviceType): ServiceType
    {
        if (! $serviceType->isSystemDefault()) {
            throw ValidationException::withMessages(['service_type' => 'Esse tipo já é da oficina: edite direto.']);
        }

        return DB::transaction(function () use ($serviceType) {
            $copy = $this->create->handle(new ServiceTypeData(
                $serviceType->name,
                $serviceType->fields_schema,
                $serviceType->default_price_cents,
            ));
            $this->hide->handle($serviceType);

            return $copy;
        });
    }
}
