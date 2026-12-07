<?php

declare(strict_types=1);

namespace App\Modules\ServiceTypes\Actions;

use App\Modules\ServiceTypes\Models\ServiceType;
use Illuminate\Database\Eloquent\Collection;

/** Tipos da oficina + padrões do sistema. Padrões ocultos pela oficina só vêm com `$withHidden` (ADR 0011). */
final class ListServiceTypes
{
    /** @return Collection<int, ServiceType> */
    public function handle(bool $withHidden = false): Collection
    {
        return ServiceType::query()
            ->withExists('hiddenEntry as is_hidden')
            ->when(! $withHidden, fn ($q) => $q->whereDoesntHave('hiddenEntry'))
            ->orderBy('name')
            ->get();
    }
}
