import { useCallback, useEffect, useState } from 'react'
import { list, upsert, remove } from './db'

export function useTable<T extends Record<string, any>>(table: string) {
  const [rows, setRows] = useState<T[]>([])
  const reload = useCallback(async () => {
    try { setRows(await list<T>(table)) } catch (e: any) { alert('불러오기 실패: ' + e.message) }
  }, [table])
  useEffect(() => { reload() }, [reload])
  const save = async (row: Partial<T>) => {
    try { await upsert<T>(table, row); await reload(); return true } catch (e: any) { alert('저장 실패: ' + e.message); return false }
  }
  const del = async (match: Record<string, any>) => {
    try { await remove(table, match); await reload() } catch (e: any) { alert('삭제 실패: ' + e.message) }
  }
  return { rows, reload, save, del }
}
