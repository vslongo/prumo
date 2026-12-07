<?php

declare(strict_types=1);

namespace App\Modules\ServiceTypes\Actions;

use App\Modules\ServiceTypes\Models\HiddenServiceType;
use App\Modules\ServiceTypes\Models\ServiceType;
use App\Modules\Tenancy\TenantContext;

/** Volta um tipo padrão oculto para a lista da oficina atual. Idempotente (ADR 0011). */
final class ShowServiceType
{
    public function handle(ServiceType $serviceType): void
    {
        TenantContext::idOrFail();

        HiddenServiceType::query()->where('service_type_id', $serviceType->id)->delete();
    }
}
