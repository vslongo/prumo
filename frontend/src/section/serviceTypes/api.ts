import { ENDPOINTS } from '../../routes/paths'
import { useQuery } from '@tanstack/react-query'
import { http, type Wrapped } from '../../shared/lib/http'

const endpoints = ENDPOINTS()

export type FieldType = 'text' | 'number' | 'select' | 'boolean' | 'date'

export type FieldSchema = {
  key: string
  label: string
  type: FieldType
  required: boolean
  options?: string[]
  unit?: string | null
}

export type ServiceType = {
  id: string
  name: string
  fields_schema: FieldSchema[]
  default_price_cents: number
  is_system_default: boolean
  /** Padrão que a oficina ocultou (só vem na lista de Configurações). */
  is_hidden: boolean
}

export type ServiceTypeInput = Omit<ServiceType, 'id' | 'is_system_default' | 'is_hidden'>

export const serviceTypesApi = {
  list: async (withHidden = false) =>
    (await http.get<Wrapped<ServiceType[]>>(withHidden ? `${endpoints.ServiceTypes.list}?with_hidden=1` : endpoints.ServiceTypes.list)).data,
  create: async (input: ServiceTypeInput) => (await http.post<Wrapped<ServiceType>>(endpoints.ServiceTypes.create, input)).data,
  update: async (id: string, input: ServiceTypeInput) => (await http.put<Wrapped<ServiceType>>(endpoints.ServiceTypes.update(id), input)).data,
  remove: (id: string) => http.delete<void>(endpoints.ServiceTypes.remove(id)),
  /** Copia o padrão para a oficina e oculta o original (ADR 0011). */
  customize: async (id: string) => (await http.post<Wrapped<ServiceType>>(endpoints.ServiceTypes.customize(id))).data,
  hide: (id: string) => http.post<void>(endpoints.ServiceTypes.hide(id)),
  unhide: (id: string) => http.delete<void>(endpoints.ServiceTypes.hide(id)),
}

/** Tipos para escolher no item (sem os padrões ocultos). */
export function useServiceTypes() {
  return useQuery({ queryKey: ['service-types'], queryFn: () => serviceTypesApi.list(), staleTime: 5 * 60_000 })
}

/** Todos, inclusive padrões ocultos: tela de Configurações. Invalidar ['service-types'] atualiza os dois. */
export function useAllServiceTypes() {
  return useQuery({ queryKey: ['service-types', 'with-hidden'], queryFn: () => serviceTypesApi.list(true) })
}

export const fieldTypeLabel: Record<FieldType, string> = {
  text: 'Texto',
  number: 'Número',
  select: 'Lista de opções',
  boolean: 'Sim/não',
  date: 'Data',
}
