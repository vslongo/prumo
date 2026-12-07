import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { useQueryClient } from '@tanstack/react-query'
import { Copy, Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Navigate, useSearchParams } from '../../../shared/lib/navigation'
import { centsToInput, formatMoney, parseMoneyToCents } from '../../../shared/lib/format'
import { ApiError } from '../../../shared/lib/http'
import { Button } from '../../../shared/ui/Button'
import { CheckboxField, SelectField, TextField } from '../../../shared/ui/Field'
import { ConfirmDialog } from '../../../shared/ui/ConfirmDialog'
import { Card, CardTitle, ErrorBox, ListSkeleton, PageHeader } from '../../../shared/ui/States'
import { fieldsetSx, legendSx, muted } from '../../../shared/ui/styles'
import { useToast } from '../../../shared/ui/Toast'
import { canManageSettings, useMe } from '../../auth/api'
import { TeamCard } from '../../auth/components/TeamCard'
import { BillingCard } from '../../billing/components/BillingCard'
import { fieldTypeLabel, serviceTypesApi, useAllServiceTypes, type FieldSchema, type FieldType, type ServiceType } from '../api'

type DraftField = FieldSchema & { optionsText: string }
type SettingsTab = 'equipe' | 'servicos' | 'assinatura'

const slug = (label: string) =>
  label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^(\d)/, 'f_$1')
    .slice(0, 50) || 'campo'

/** Tipos de serviço da oficina e seus campos específicos (só dono/administrador). */
export function SettingsPage() {
  const { data: me } = useMe()
  const types = useAllServiceTypes()
  const queryClient = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState('')
  const [price, setPrice] = useState('')
  const [fields, setFields] = useState<DraftField[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const isOwner = me?.role === 'owner'
  const requested = searchParams.get('aba')
  const tab: SettingsTab = requested === 'servicos' ? 'servicos' : requested === 'assinatura' && isOwner ? 'assinatura' : 'equipe'
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<ServiceType | null>(null)
  const formRef = useRef<HTMLDivElement>(null)

  if (me && !canManageSettings(me)) return <Navigate to="/" replace />

  const update = (i: number, patch: Partial<DraftField>) => setFields((all) => all.map((f, j) => (j === i ? { ...f, ...patch } : f)))
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['service-types'] })
  const failMessage = (e: unknown) => (e instanceof ApiError ? (Object.values(e.errors)[0]?.[0] ?? e.message) : 'Não deu para salvar. Tente de novo.')

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setPrice('')
    setFields([])
    setError(null)
  }

  const startEdit = (t: ServiceType) => {
    setEditingId(t.id)
    setName(t.name)
    setPrice(t.default_price_cents ? centsToInput(t.default_price_cents) : '')
    setFields(t.fields_schema.map((f) => ({ ...f, unit: f.unit ?? '', optionsText: (f.options ?? []).join(', ') })))
    setError(null)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  /** Ação de uma linha da lista (ocultar, mostrar, personalizar), com aviso de erro. */
  const runOnRow = async (id: string, action: () => Promise<unknown>, done: string) => {
    setBusyId(id)
    try {
      await action()
      await refresh()
      toast(done)
    } catch (e) {
      toast(failMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  const customize = (t: ServiceType) =>
    runOnRow(t.id, async () => startEdit(await serviceTypesApi.customize(t.id)), 'Cópia criada. Ajuste e salve.')

  const confirmDelete = async () => {
    if (!toDelete) return
    const id = toDelete.id
    await runOnRow(id, () => serviceTypesApi.remove(id), 'Tipo de serviço excluído.')
    if (editingId === id) resetForm()
    setToDelete(null)
  }

  const save = async () => {
    setError(null)
    if (!name.trim()) return setError('Informe o nome do serviço.')
    const cents = price.trim() === '' ? 0 : parseMoneyToCents(price)
    if (cents === null) return setError('Valor padrão inválido (ex.: 80,00).')
    const input = {
      name: name.trim(),
      default_price_cents: cents,
      fields_schema: fields.map(({ optionsText, ...f }) => ({
        // Campo que já existia mantém a chave: os valores salvos nos itens são guardados por ela.
        key: f.key || slug(f.label),
        label: f.label.trim(),
        type: f.type,
        required: f.required,
        ...(f.type === 'select' ? { options: optionsText.split(',').map((o) => o.trim()).filter(Boolean) } : {}),
        ...(f.unit ? { unit: f.unit } : {}),
      })),
    }
    setSaving(true)
    try {
      await (editingId ? serviceTypesApi.update(editingId, input) : serviceTypesApi.create(input))
      await refresh()
      resetForm()
      toast('Tipo de serviço salvo.')
    } catch (e) {
      setError(failMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader title="Configurações" subtitle={tab === 'equipe' ? 'Quem trabalha na oficina e o convite para novos funcionários.' : tab === 'assinatura' ? 'Plano do Prumo, fatura e cancelamento.' : 'Tipos de serviço e os campos que o técnico preenche em cada um.'} />

      {/* Aba na URL (?aba=servicos): dá para mandar o link direto para a aba. */}
      <Tabs value={tab} onChange={(_, value: SettingsTab) => setSearchParams(value === 'equipe' ? {} : { aba: value }, { replace: true })} variant="scrollable" allowScrollButtonsMobile sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="equipe" label="Equipe" />
        <Tab value="servicos" label="Tipos de serviço" />
        {isOwner ? <Tab value="assinatura" label="Assinatura" /> : null}
      </Tabs>

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'repeat(2, minmax(0, 1fr))' }, alignItems: { lg: 'start' } }}>
        {tab === 'equipe' ? (
          <TeamCard />
        ) : tab === 'assinatura' ? (
          <BillingCard />
        ) : (
          <>
            <Card>
              <CardTitle>Tipos de serviço</CardTitle>
              {types.isLoading ? (
                <ListSkeleton rows={3} />
              ) : types.isError ? (
                <ErrorBox message="Não deu para carregar." onRetry={() => types.refetch()} />
              ) : (
                <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', '& > li': { py: 1.5 }, '& > li + li': { borderTop: 1, borderColor: 'divider' }, '& > li:first-of-type': { pt: 0 }, '& > li:last-of-type': { pb: 0 } }}>
                  {types.data?.map((t) => (
                    <li key={t.id}>
                      <Box sx={t.is_hidden ? { opacity: 0.6 } : undefined}>
                        <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', gap: 1.5 }}>
                          <Typography sx={{ fontWeight: 600 }}>{t.name}</Typography>
                          <Typography variant="body2" className="num" sx={muted}>
                            {t.default_price_cents ? formatMoney(t.default_price_cents) : '—'}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" sx={muted}>
                          {t.fields_schema.length ? t.fields_schema.map((f) => f.label).join(' · ') : 'Sem campos específicos'}
                          {t.is_system_default ? (t.is_hidden ? ' · padrão Prumo, oculto' : ' · padrão Prumo') : ''}
                        </Typography>
                      </Box>
                      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.5, mt: 0.5, ml: -1 }}>
                        {!t.is_system_default ? (
                          <>
                            <Button variant="ghost" size="small" icon={<Pencil size={16} aria-hidden />} onClick={() => startEdit(t)} disabled={busyId === t.id}>
                              Editar
                            </Button>
                            <Button variant="ghost" tone="danger" size="small" icon={<Trash2 size={16} aria-hidden />} onClick={() => setToDelete(t)} disabled={busyId === t.id}>
                              Excluir
                            </Button>
                          </>
                        ) : t.is_hidden ? (
                          <Button variant="ghost" size="small" icon={<Eye size={16} aria-hidden />} loading={busyId === t.id} onClick={() => runOnRow(t.id, () => serviceTypesApi.unhide(t.id), 'Tipo de serviço de volta na lista.')}>
                            Mostrar
                          </Button>
                        ) : (
                          <>
                            <Button variant="ghost" size="small" icon={<Copy size={16} aria-hidden />} loading={busyId === t.id} onClick={() => customize(t)}>
                              Personalizar
                            </Button>
                            <Button variant="ghost" size="small" icon={<EyeOff size={16} aria-hidden />} disabled={busyId === t.id} onClick={() => runOnRow(t.id, () => serviceTypesApi.hide(t.id), 'Tipo de serviço oculto.')}>
                              Ocultar
                            </Button>
                          </>
                        )}
                      </Stack>
                    </li>
                  ))}
                </Box>
              )}
            </Card>

            {/* Box com ref: o Card não repassa ref, e "Editar" rola até o formulário no celular. */}
            <Box ref={formRef} sx={{ scrollMarginTop: 72 }}>
              <Card>
                <CardTitle>{editingId ? 'Editar tipo de serviço' : 'Novo tipo de serviço'}</CardTitle>
                <Stack sx={{ gap: 2 }}>
                  {editingId ? (
                    <Typography variant="body2" sx={muted}>
                      Orçamentos e OS já feitos não mudam.
                    </Typography>
                  ) : null}
                  {error ? <ErrorBox message={error} /> : null}
                  <TextField label="Nome do serviço" placeholder="Ex.: Alinhamento" value={name} onChange={(e) => setName(e.target.value)} />
                  <TextField label="Valor padrão (R$)" hint="Opcional. Preenche o valor do item." inputMode="decimal" placeholder="0,00" value={price} onChange={(e) => setPrice(e.target.value)} onBlur={() => { const c = parseMoneyToCents(price); if (c !== null) setPrice(centsToInput(c)) }} />

                  {fields.map((f, i) => (
                    <Stack component="fieldset" key={i} sx={[fieldsetSx, { gap: 1.5 }]}>
                      <Box component="legend" sx={legendSx}>
                        Campo {i + 1}
                      </Box>
                      <TextField label="Nome do campo" placeholder="Ex.: Lado" value={f.label} onChange={(e) => update(i, { label: e.target.value })} />
                      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.5 }}>
                        <SelectField label="Tipo" value={f.type} onChange={(e) => update(i, { type: e.target.value as FieldType })}>
                          {(Object.keys(fieldTypeLabel) as FieldType[]).map((t) => (
                            <option key={t} value={t}>
                              {fieldTypeLabel[t]}
                            </option>
                          ))}
                        </SelectField>
                        <TextField label="Unidade" hint="Opcional" placeholder="km, L…" value={f.unit ?? ''} onChange={(e) => update(i, { unit: e.target.value })} />
                      </Box>
                      {f.type === 'select' ? <TextField label="Opções" hint="Separe por vírgula." placeholder="esquerdo, direito, ambos" value={f.optionsText} onChange={(e) => update(i, { optionsText: e.target.value })} /> : null}
                      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <CheckboxField label="Obrigatório" checked={f.required} onChange={(e) => update(i, { required: e.target.checked })} />
                        <Button variant="ghost" tone="danger" size="small" icon={<Trash2 size={16} aria-hidden />} onClick={() => setFields((all) => all.filter((_, j) => j !== i))}>
                          Remover
                        </Button>
                      </Stack>
                    </Stack>
                  ))}

                  <Button variant="secondary" icon={<Plus size={18} aria-hidden />} onClick={() => setFields((all) => [...all, { key: '', label: '', type: 'text', required: false, unit: '', optionsText: '' }])}>
                    Adicionar campo
                  </Button>
                  <Button onClick={save} loading={saving} loadingText="Salvando…">
                    {editingId ? 'Salvar alterações' : 'Salvar tipo de serviço'}
                  </Button>
                  {editingId ? (
                    <Button variant="secondary" onClick={resetForm} disabled={saving}>
                      Cancelar edição
                    </Button>
                  ) : null}
                </Stack>
              </Card>
            </Box>
          </>
        )}
      </Box>

      <ConfirmDialog
        open={toDelete !== null}
        title={`Excluir "${toDelete?.name ?? ''}"?`}
        text="Ele sai da lista de serviços. Orçamentos e OS já feitos com esse tipo não mudam."
        confirmLabel="Excluir"
        danger
        loading={toDelete !== null && busyId === toDelete.id}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </>
  )
}
