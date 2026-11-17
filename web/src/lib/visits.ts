import { api, getToken } from '@/lib/api'
import { queryClient, queryKeys } from '@/lib/query'

export function recordVisit(linkId: number) {
  if (!getToken()) return
  void api
    .recordVisit(linkId)
    .then(() => queryClient.invalidateQueries({ queryKey: queryKeys.widgetData }))
    .catch(() => {
      /* 最近访问只是辅助信息，失败不能阻断打开链接。 */
    })
}
