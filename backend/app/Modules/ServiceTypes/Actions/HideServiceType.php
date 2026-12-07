<?php

declare(strict_types=1);

namespace App\Modules\ServiceTypes\Actions;

use App\Modules\ServiceTypes\Models\HiddenServiceType;
use App\Modules\ServiceTypes\Models\ServiceType;
use App\Modules\Tenancy\TenantContext;
use Illuminate\Validation\ValidationException;

/** Tira um tipo padrão da lista da oficina atual. Idempotente (ADR 0011). */
final class HideServiceType
{
    public function handle(ServiceType $serviceType): void
    {
        TenantContext::idOrFail();

        if (! $serviceType->isSystemDefault()) {
            throw ValidationException::withMessages(['service_type' => 'Só tipos padrão podem ser ocultados. Os da oficina se excluem.']);
        }

        HiddenServiceType::query()->firstOrCreate(['service_type_id' => $serviceType->id]);
    }
}
