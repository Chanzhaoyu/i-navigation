import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ApiError, api } from '@/lib/api'
import { queryClient } from '@/lib/query'

export function MePage() {
  const categories = useQuery({ queryKey: ['me', 'categories'], queryFn: api.myCategories })
  const links = useQuery({ queryKey: ['me', 'links'], queryFn: api.myLinks })
  const tags = useQuery({ queryKey: ['me', 'tags'], queryFn: api.myTags })
  const hidden = useQuery({ queryKey: ['me', 'hidden'], queryFn: api.hidden })
  const catalog = useQuery({ queryKey: ['me', 'catalog'], queryFn: api.catalog })
  const [name, setName] = useState('私人')
  const [linkName, setLinkName] = useState('')
  const [linkUrl, setLinkUrl] = useState('https://')
  const [tagName, setTagName] = useState('')
  const [tagUrl, setTagUrl] = useState('https://')

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['me'] })
    await queryClient.invalidateQueries({ queryKey: ['navigation'] })
    await queryClient.invalidateQueries({ queryKey: ['tags'] })
  }

  const createCategory = useMutation({
    mutationFn: () => api.createMyCategory({ name, icon: '·', enabled: true }),
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  })
  const createLink = useMutation({
    mutationFn: () => {
      const categoryId = categories.data?.[0]?.id
      if (!categoryId) throw new Error('先建一个自己的分类')
      return api.createMyLink({
        categoryId,
        name: linkName,
        url: linkUrl,
        description: '',
        icon: '',
        enabled: true,
      })
    },
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  })
  const createTag = useMutation({
    mutationFn: () => api.createMyTag({ name: tagName, url: tagUrl }),
    onSuccess: refresh,
    onError: (error: Error) => toast.error(error.message),
  })

  const publicCategories = catalog.data?.categories ?? []
  const hiddenCategories = new Set(hidden.data?.categories ?? [])
  const hiddenTags = new Set(hidden.data?.tags ?? [])

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-6">
      <div className="flex items-center justify-between">
        <h1 className="font-heading text-3xl">我的</h1>
        <Link to="/" className="text-sm text-muted-foreground">
          回首页
        </Link>
      </div>
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-medium">我的分类和链接</h2>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            createCategory.mutate()
          }}
        >
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="分类名" />
          <Button type="submit">新建分类</Button>
        </form>
        <ul className="text-sm">
          {(categories.data ?? []).map((item) => (
            <li key={item.id} className="flex justify-between border-b py-2">
              <span>{item.name}</span>
              <button type="button" className="text-destructive" onClick={() => api.deleteMyCategory(item.id).then(refresh)}>
                删除
              </button>
            </li>
          ))}
        </ul>
        <form
          className="grid gap-2 md:grid-cols-[1fr_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault()
            createLink.mutate()
          }}
        >
          <Input value={linkName} onChange={(event) => setLinkName(event.target.value)} placeholder="链接名" />
          <Input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://" />
          <Button type="submit">加到第一个分类</Button>
        </form>
        <ul className="text-sm">
          {(links.data ?? []).map((item) => (
            <li key={item.id} className="flex justify-between border-b py-2">
              <span>
                {item.name} · {item.categoryName}
              </span>
              <button type="button" className="text-destructive" onClick={() => api.deleteMyLink(item.id).then(refresh)}>
                删除
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-medium">我的快捷标签</h2>
        <form
          className="grid gap-2 md:grid-cols-[1fr_1fr_auto]"
          onSubmit={(event) => {
            event.preventDefault()
            createTag.mutate()
          }}
        >
          <Input value={tagName} onChange={(event) => setTagName(event.target.value)} placeholder="名称" />
          <Input value={tagUrl} onChange={(event) => setTagUrl(event.target.value)} />
          <Button type="submit">添加</Button>
        </form>
        <ul className="text-sm">
          {(tags.data ?? []).map((item) => (
            <li key={item.id} className="flex justify-between border-b py-2">
              <span>{item.name}</span>
              <button type="button" className="text-destructive" onClick={() => api.deleteMyTag(item.id).then(refresh)}>
                删除
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 className="font-medium">隐藏的公开内容</h2>
        <p className="text-sm text-muted-foreground">藏起来只影响你自己的首页，不能改公开数据。</p>
        {publicCategories.map((item) => (
          <div key={item.id} className="flex items-center justify-between text-sm">
            <span>{item.name}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                (hiddenCategories.has(item.id) ? api.unhide('category', item.id) : api.hide('category', item.id))
                  .then(refresh)
                  .catch((error: unknown) => toast.error(error instanceof ApiError ? error.message : '失败'))
              }
            >
              {hiddenCategories.has(item.id) ? '恢复显示' : '从我的首页隐藏'}
            </Button>
          </div>
        ))}
        {(catalog.data?.tags ?? []).map((item) => (
            <div key={item.id} className="flex items-center justify-between text-sm">
              <span>标签 · {item.name}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  (hiddenTags.has(item.id) ? api.unhide('tag', item.id) : api.hide('tag', item.id)).then(refresh)
                }
              >
                {hiddenTags.has(item.id) ? '恢复显示' : '隐藏标签'}
              </Button>
            </div>
          ))}
      </section>
    </div>
  )
}
