<?php

declare(strict_types=1);

namespace App\Modules\ServiceTypes\Actions;

use App\Modules\ServiceTypes\Models\ServiceType;
use Illuminate\Auth\Access\AuthorizationException;

/** Soft delete de tipo da oficina. Itens antigos seguem pelo `fields_schema_snapshot`. Padrão se oculta, não se exclui (ADR 0011). */
final class DeleteServiceType
{
    public function handle(ServiceType $serviceType): void
    {
        if ($serviceType->isSystemDefault()) {
            throw new AuthorizationException('Tipos de serviço padrão não podem ser excluídos. Oculte-os.');
        }

        $serviceType->delete();
    }
}
