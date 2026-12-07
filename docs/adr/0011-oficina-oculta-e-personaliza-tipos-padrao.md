# 0011 — Oficina oculta e personaliza tipos de serviço padrão

- Status: aceito
- Data: 2026-12-07

## Contexto
Os tipos de serviço padrão (`service_types` com `tenant_id = null`) são compartilhados por todas as oficinas e somente leitura. Uma oficina que cobra outro valor na troca de óleo, ou que não faz troca de junta, não tinha como ajustar nem tirar esses tipos da lista. Os tipos da própria oficina podiam ser editados pela API, mas não havia tela, e não dava para excluí-los.

## Decisão
- **Ocultar** um tipo padrão: grava uma linha em `hidden_service_types` (`tenant_id`, `service_type_id`, único por oficina). O tipo padrão continua igual para as outras oficinas. **Mostrar** apaga essa linha.
- **Personalizar** um tipo padrão: cria uma cópia da oficina com o mesmo nome, campos e valor, e oculta o original, na mesma transação. A oficina edita a cópia como qualquer tipo próprio.
- **Excluir** só vale para tipos da oficina e é soft delete. Tipo padrão se oculta, não se exclui.
- `GET /api/service-types` devolve só os tipos visíveis, usados nos formulários de item. Com `?with_hidden=1` (tela de Configurações) vem também os ocultos, com `is_hidden: true`.
- Só owner e admin ocultam, mostram, personalizam e excluem, como já era para criar e editar.

## Consequências
- Itens antigos não mudam: cada item guarda `fields_schema_snapshot`, então ocultar, personalizar ou excluir um tipo não quebra orçamento nem OS já feitos.
- A API não recusa um tipo oculto num item novo: ocultar é preferência da lista, não regra de validação.
- Se um tipo padrão novo for adicionado no seed, ele aparece para todas as oficinas, inclusive as que personalizaram outros.
