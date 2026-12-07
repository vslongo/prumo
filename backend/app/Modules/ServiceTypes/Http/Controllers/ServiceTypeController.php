<?php

declare(strict_types=1);

namespace App\Modules\ServiceTypes\Http\Controllers;

use App\Modules\ServiceTypes\Actions\CreateServiceType;
use App\Modules\ServiceTypes\Actions\CustomizeServiceType;
use App\Modules\ServiceTypes\Actions\DeleteServiceType;
use App\Modules\ServiceTypes\Actions\HideServiceType;
use App\Modules\ServiceTypes\Actions\ListServiceTypes;
use App\Modules\ServiceTypes\Actions\ShowServiceType;
use App\Modules\ServiceTypes\Actions\UpdateServiceType;
use App\Modules\ServiceTypes\Data\ServiceTypeData;
use App\Modules\ServiceTypes\Http\Requests\ServiceTypeRequest;
use App\Modules\ServiceTypes\Http\Resources\ServiceTypeResource;
use App\Modules\ServiceTypes\Models\ServiceType;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

final class ServiceTypeController
{
    public function index(Request $request, ListServiceTypes $list): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', ServiceType::class);

        return ServiceTypeResource::collection($list->handle($request->boolean('with_hidden')));
    }

    public function store(ServiceTypeRequest $request, CreateServiceType $create): ServiceTypeResource
    {
        Gate::authorize('create', ServiceType::class);

        return new ServiceTypeResource($create->handle(ServiceTypeData::fromArray($request->validated())));
    }

    public function update(ServiceTypeRequest $request, ServiceType $serviceType, UpdateServiceType $update): ServiceTypeResource
    {
        Gate::authorize('update', $serviceType);

        return new ServiceTypeResource($update->handle($serviceType, ServiceTypeData::fromArray($request->validated())));
    }

    public function destroy(ServiceType $serviceType, DeleteServiceType $delete): Response
    {
        Gate::authorize('delete', $serviceType);
        $delete->handle($serviceType);

        return response()->noContent();
    }

    public function customize(ServiceType $serviceType, CustomizeServiceType $customize): ServiceTypeResource
    {
        Gate::authorize('customize', $serviceType);

        return new ServiceTypeResource($customize->handle($serviceType));
    }

    public function hide(ServiceType $serviceType, HideServiceType $hide): Response
    {
        Gate::authorize('customize', $serviceType);
        $hide->handle($serviceType);

        return response()->noContent();
    }

    public function unhide(ServiceType $serviceType, ShowServiceType $show): Response
    {
        Gate::authorize('customize', $serviceType);
        $show->handle($serviceType);

        return response()->noContent();
    }
}
