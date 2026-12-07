# ServiceTypes (README pra humanos)

> Leia antes o `CLAUDE.md` da raiz. Regras de multi-tenant, testes e DoD de lá valem aqui.
> **Fase: Core.**

## Propósito
Tipos de serviço com campos específicos definidos por schema JSON.

## Tabelas
service_types (tenant_id null = padrão do sistema), hidden_service_types (padrões que a oficina ocultou)

## API pública (outros módulos só usam isto)
- Actions: CreateServiceType, UpdateServiceType, DeleteServiceType, ListServiceTypes, HideServiceType, ShowServiceType, CustomizeServiceType, ValidateItemFields
- Eventos emitidos: ServiceTypeUpdated
- Eventos ouvidos: –

## Estados
–

## Regras de negócio
fields_schema = [{key,label,type: text|number|select|boolean|date, required, options?, unit?}]. Ex.: troca de óleo (oil_brand, viscosity, liters, filter_changed, next_change_km); troca de junta (gasket, side, resurfacing). Valores salvos em fields (jsonb) no item + fields_schema_snapshot. Tipos padrão são somente leitura pras oficinas: a oficina pode ocultá-los ou personalizá-los (cópia própria + original oculto), ADR 0011. Tipo próprio se edita e se exclui (soft delete); padrão nunca se exclui. `GET /api/service-types` traz só os visíveis; `?with_hidden=1` (Configurações) traz também os ocultos com `is_hidden`.

## Estrutura
`backend/app/Modules/ServiceTypes/` → Actions/ Data/ Enums/ Events/ Listeners/ Jobs/ Models/ Policies/ Http/ routes.php
`frontend/src/section/serviceTypes/` (se tiver UI)

## Testes obrigatórios
- Feature test por Action (feliz, regra violada, sem permissão)
- `TenantIsolationTest` (exceto tabelas globais documentadas)
- Toda transição de estado válida/inválida

## Integrações
nenhuma

## Changelog do módulo
- 2026-10-27: criado/atualizado com decisões de core primeiro, técnicos, service_types e upload direto.
- 2026-10-27: implementado. Escopo inclui linhas globais (`includesGlobalRows`). Tipos padrão vêm do `DatabaseSeeder` (troca de óleo, troca de junta, serviço geral). Só owner/admin criam/alteram; padrão é somente leitura. `ValidateItemFields` devolve o snapshot do schema para o item.
- 2026-12-07: ocultar, mostrar e personalizar tipos padrão; editar e excluir tipos da oficina pela tela de Configurações (ADR 0011).
