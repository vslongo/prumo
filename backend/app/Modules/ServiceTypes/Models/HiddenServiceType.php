<?php

declare(strict_types=1);

namespace App\Modules\ServiceTypes\Models;

use App\Shared\Traits\BelongsToTenant;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/**
 * Tipo de serviço padrão que a oficina ocultou (ADR 0011).
 *
 * @property string $id
 * @property string $tenant_id
 * @property string $service_type_id
 */
final class HiddenServiceType extends Model
{
    use BelongsToTenant, HasUuids;

    protected $guarded = ['id', 'tenant_id'];
}
