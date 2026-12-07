<?php

declare(strict_types=1);

use App\Modules\Auth\Enums\UserRole;
use App\Modules\ServiceTypes\Actions\CustomizeServiceType;
use App\Modules\ServiceTypes\Actions\DeleteServiceType;
use App\Modules\ServiceTypes\Actions\HideServiceType;
use App\Modules\ServiceTypes\Models\ServiceType;
use App\Modules\Tenancy\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\ValidationException;

// ADR 0011: a oficina oculta e personaliza tipos padrão; exclui só os dela.

it('owner oculta tipo padrão: some da lista e volta com with_hidden', function () {
    $system = ServiceType::factory()->create(['name' => 'Troca de junta']);
    actingAsRole();

    $this->postJson("/api/service-types/{$system->id}/hide")->assertNoContent();
    $this->postJson("/api/service-types/{$system->id}/hide")->assertNoContent(); // idempotente

    $this->getJson('/api/service-types')->assertJsonMissing(['name' => 'Troca de junta']);
    $this->getJson('/api/service-types?with_hidden=1')
        ->assertJsonFragment(['name' => 'Troca de junta', 'is_hidden' => true, 'is_system_default' => true]);
});

it('mostrar volta o tipo padrão para a lista', function () {
    $system = ServiceType::factory()->create(['name' => 'Troca de junta']);
    actingAsRole();
    $this->postJson("/api/service-types/{$system->id}/hide")->assertNoContent();

    $this->deleteJson("/api/service-types/{$system->id}/hide")->assertNoContent();

    $this->getJson('/api/service-types')->assertJsonFragment(['name' => 'Troca de junta', 'is_hidden' => false]);
});

it('técnico não oculta, não personaliza e não exclui', function () {
    $system = ServiceType::factory()->create();
    $owner = actingAsRole();
    $own = TenantContext::run($owner->tenant_id, fn () => ServiceType::factory()->create());
    actingAsRole(UserRole::Technician, $owner->tenant);

    $this->postJson("/api/service-types/{$system->id}/hide")->assertForbidden();
    $this->postJson("/api/service-types/{$system->id}/customize")->assertForbidden();
    $this->deleteJson("/api/service-types/{$own->id}")->assertForbidden();
});

it('não oculta nem personaliza tipo da própria oficina', function () {
    $owner = actingAsRole();
    $own = TenantContext::run($owner->tenant_id, fn () => ServiceType::factory()->create());

    $this->postJson("/api/service-types/{$own->id}/hide")->assertForbidden();
    $this->postJson("/api/service-types/{$own->id}/customize")->assertForbidden();

    TenantContext::run($owner->tenant_id, function () use ($own) {
        expect(fn () => app(HideServiceType::class)->handle($own))->toThrow(ValidationException::class)
            ->and(fn () => app(CustomizeServiceType::class)->handle($own))->toThrow(ValidationException::class);
    });
});

it('personalizar copia o tipo padrão para a oficina e oculta o original', function () {
    $system = ServiceType::factory()->create(['name' => 'Troca de óleo', 'default_price_cents' => 8000]);
    actingAsRole();

    $copy = $this->postJson("/api/service-types/{$system->id}/customize")
        ->assertCreated()
        ->assertJsonPath('data.name', 'Troca de óleo')
        ->assertJsonPath('data.default_price_cents', 8000)
        ->assertJsonPath('data.is_system_default', false)
        ->json('data');

    expect($copy['fields_schema'])->toEqual($system->fields_schema); // jsonb reordena as chaves
    $list = $this->getJson('/api/service-types')->json('data');
    expect(collect($list)->pluck('id')->all())->toContain($copy['id'])->not->toContain($system->id);

    // A cópia é editável como qualquer tipo da oficina.
    $this->putJson("/api/service-types/{$copy['id']}", [...$copy, 'default_price_cents' => 12000])
        ->assertOk()->assertJsonPath('data.default_price_cents', 12000);
});

it('owner exclui tipo da oficina (soft delete)', function () {
    $owner = actingAsRole();
    $own = TenantContext::run($owner->tenant_id, fn () => ServiceType::factory()->create(['name' => 'Alinhamento']));

    $this->deleteJson("/api/service-types/{$own->id}")->assertNoContent();

    $this->getJson('/api/service-types?with_hidden=1')->assertJsonMissing(['name' => 'Alinhamento']);
    expect(TenantContext::run($owner->tenant_id, fn () => ServiceType::withTrashed()->findOrFail($own->id)->trashed()))->toBeTrue();
});

it('tipo padrão não se exclui, nem pela Action', function () {
    $system = ServiceType::factory()->create();
    actingAsRole();

    $this->deleteJson("/api/service-types/{$system->id}")->assertForbidden();
    expect(fn () => app(DeleteServiceType::class)->handle($system))->toThrow(AuthorizationException::class);
});
