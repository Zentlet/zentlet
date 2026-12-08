# Feature Templates

Neutral skeletons. Replace `Order`/`order` with the feature name and map cache calls to the project's query-cache library.

## types/index.ts

```ts
export type OrderStatus = "draft" | "placed" | "cancelled"

export interface TOrder {
  id: string
  status: OrderStatus
  total: number
  createdAt: string
}
```

## schemas/order.schema.ts

```ts
export const NOTE_MAX_LENGTH = 120

export const orderSchema = object({
  note: string().trim().max(NOTE_MAX_LENGTH, `Max ${NOTE_MAX_LENGTH} characters`),
  total: number().positive("Total must be greater than 0"),
})

export type OrderFormValues = Infer<typeof orderSchema>
```

## services/order.service.ts

```ts
import { APIService } from "@/core/services/api.service"
import type { TOrder } from "../types"

export interface CreateOrderPayload {
  id: string
  total: number
  note: string
}

class OrderService extends APIService {
  async getOrders(): Promise<TOrder[]> {
    const response = await this.get<TOrder[]>("/api/orders")
    return response.data
  }

  async createOrder(payload: CreateOrderPayload): Promise<TOrder> {
    const response = await this.post<TOrder>("/api/orders", payload)
    return response.data
  }

  async deleteOrder(orderId: string): Promise<void> {
    await this.delete(`/api/orders/${orderId}`)
  }
}

export const orderService = new OrderService()
```

## stores/order.store.ts

```ts
export const orderKeys = {
  all: ["orders"] as const,
  detail: (orderId: string) => ["orders", orderId] as const,
}

export const orderMutationKeys = {
  create: ["orders", "mutation", "create"] as const,
  remove: ["orders", "mutation", "delete"] as const,
}

export function registerOrderMutations(cache: QueryCache) {
  cache.defineMutation(orderMutationKeys.create, {
    run: (payload: CreateOrderPayload) => orderService.createOrder(payload),
    onStart: async (payload) => {
      await cache.cancel(orderKeys.all)
      cache.update(orderKeys.all, (rows: TOrder[] = []) => [...rows, toLocalOrder(payload)])
    },
    onError: (error, payload) => {
      cache.update(orderKeys.all, (rows: TOrder[] = []) => rows.filter((row) => row.id !== payload.id))
      reportError(error, "createOrder")
    },
    onSettled: () => refreshWhenQueueDrains(cache),
  })
}

export function useOrderStore() {
  const query = useCachedQuery(orderKeys.all, () => orderService.getOrders())
  const create = useCachedMutation(orderMutationKeys.create)
  const orders = query.data ?? []

  function placeOrder(input: OrderInput) {
    const plan = planOrder(orders, input)
    if (plan.create) create.run({ id: randomUUID(), ...plan.create })
  }

  return { orders, isLoading: query.isLoading, placeOrder }
}
```

## hooks/useOrderSheet.ts

```ts
interface UseOrderSheetOptions {
  order: TOrder | null
  onSaved: () => void
}

export function useOrderSheet({ order, onSaved }: UseOrderSheetOptions) {
  const { placeOrder } = useOrderStore()
  const [draft, setDraft] = useLocalState(() => draftFrom(order))
  const [opened, setOpened] = useLocalState(order)

  if (order !== opened) {
    setOpened(order)
    setDraft(draftFrom(order))
  }

  const { canSave } = draftStatus(draft)

  function save() {
    if (!canSave) return
    placeOrder(toOrderInput(draft))
    track("order_saved", {})
    onSaved()
  }

  return {
    draft,
    canSave,
    changeNote: (note: string) => setDraft((current) => ({ ...current, note })),
    save,
  }
}
```

## ui/order-sheet.tsx (container) and ui/order-sheet-footer.tsx (presentational)

```tsx
interface OrderSheetProps {
  order: TOrder | null
  onClose: () => void
  onSaved: () => void
}

export function OrderSheet({ order, onClose, onSaved }: OrderSheetProps) {
  const t = useTranslator("orders.sheet")
  const sheet = useOrderSheet({ order, onSaved })

  return (
    <Sheet isOpen={Boolean(order)} onClose={onClose} title={t("title")}
      footer={<OrderSheetFooter canSave={sheet.canSave} onSave={sheet.save} />}>
      <form onSubmit={(event) => { event.preventDefault(); sheet.save() }}>
        <TextField label={t("note")} value={sheet.draft.note} onChange={sheet.changeNote} />
      </form>
    </Sheet>
  )
}

interface OrderSheetFooterProps {
  canSave: boolean
  onSave: () => void
}

export function OrderSheetFooter({ canSave, onSave }: OrderSheetFooterProps) {
  const t = useTranslator("common.actions")
  return <Button isDisabled={!canSave} onPress={onSave}>{t("save")}</Button>
}
```

## lib/__tests__/plan-order.test.ts

```ts
const TODAY = "2026-09-26"

describe("planOrder", () => {
  it("without a previous order, creates one dated today", () => {
    expect(planOrder([], { total: 30, note: "" }, TODAY)).toEqual({
      create: { total: 30, note: "", createdAt: TODAY },
    })
  })
})
```

## hooks/__tests__/useOrderSheet.test.ts

```ts
mockModule("../../stores/order.store", () => ({ useOrderStore: () => ({ placeOrder }) }))

it("save with an empty draft does nothing", () => {
  const { result } = renderHook(() => useOrderSheet({ order: null, onSaved }))
  act(() => result.current.save())
  expect(placeOrder).not.toHaveBeenCalled()
  expect(onSaved).not.toHaveBeenCalled()
})
```
