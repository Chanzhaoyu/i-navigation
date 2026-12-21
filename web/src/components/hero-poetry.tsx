import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight } from 'lucide-react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { api } from '@/lib/api'
import { queryKeys } from '@/lib/query'

export function HeroPoetry() {
  const { data } = useQuery({
    queryKey: queryKeys.poetry,
    queryFn: api.poetry,
    staleTime: 0,
    gcTime: 0,
    refetchOnMount: 'always',
  })

  return (
    <div className="hero-poetry-slot">
      {data && (
        <Tooltip>
          <TooltipTrigger asChild>
            <a
              href={`https://www.bing.com/search?q=${encodeURIComponent(`《${data.origin}》- ${data.author}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="hero-poetry"
              title={`${data.content} — 《${data.origin}》 ${data.author}`}
            >
              <span className="hero-poetry-text">{data.content}</span>
              <ArrowUpRight aria-hidden />
            </a>
          </TooltipTrigger>
          <TooltipContent side="bottom" align="end">
            《{data.origin}》- {data.author}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}
