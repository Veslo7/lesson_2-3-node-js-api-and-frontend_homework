import { randomUUID } from 'node:crypto'
import type { Loan, Snapshot } from '../shared/loan.ts'
import { STOCK } from './seed.ts'
import { store } from './store.ts'
import { HttpError } from './http.ts'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function listLoans(url: URL): Promise<Snapshot> {
  const values = url.searchParams.getAll('status')
  if (values.length > 1 || (values.length === 1 && !['active', 'returned', 'all'].includes(values[0]))) {
    throw new HttpError(400, 'INVALID_FILTER', 'Параметр status должен быть active, returned или all и встречаться один раз.')
  }
  const status = values[0]
  const loans = await store.list()
  return { stock: STOCK, loans: !status || status === 'all' ? loans : loans.filter(loan => loan.status === status) }
}

export async function createLoan(body: unknown): Promise<Loan> {
  if (!isObject(body) || typeof body.borrower !== 'string' || !body.borrower.trim()
    || typeof body.quantity !== 'number' || !Number.isInteger(body.quantity)
    || body.quantity < 1 || body.quantity > 3) {
    throw new HttpError(400, 'INVALID_INPUT', 'Укажите непустое имя и целое количество от 1 до 3.')
  }
  const borrower = body.borrower.trim()
  const quantity = body.quantity
  return store.edit(draft => {
    const available = STOCK - draft.reduce((sum, loan) => sum + (loan.status === 'active' ? loan.quantity : 0), 0)
    if (quantity > available) throw new HttpError(409, 'NOT_ENOUGH_STOCK', 'Недостаточно микрофонов в наличии.')
    const loan: Loan = { id: randomUUID(), borrower, quantity, status: 'active' }
    draft.push(loan)
    return loan
  })
}

export async function returnLoan(id: string, body: unknown): Promise<Loan> {
  if (!isObject(body) || body.status !== 'returned') {
    throw new HttpError(400, 'INVALID_RETURN', 'Для возврата передайте status: returned.')
  }
  return store.edit(draft => {
    const loan = draft.find(item => item.id === id)
    if (!loan) throw new HttpError(404, 'NOT_FOUND', 'Выдача не найдена.')
    if (loan.status === 'active') loan.status = 'returned'
    return loan
  })
}

