import type {
  Category,
  CategoryInput,
  Envelope,
  LinkInput,
  LinkRecord,
  LoginResult,
  PublicCategory,
  User,
} from '@/lib/types'

const TOKEN_KEY = 'nav.token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  code: number

  constructor(status: number, code: number, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  const response = await fetch(path, { ...init, headers })
  let body: Envelope<T> | null = null
  try {
    body = (await response.json()) as Envelope<T>
  } catch {
    body = null
  }

  if (!response.ok || !body || body.code !== 0) {
    if (response.status === 401 && !path.endsWith('/api/auth/login')) {
      clearToken()
      if (!window.location.pathname.startsWith('/admin/login')) {
        window.location.assign('/admin/login')
      }
    }
    throw new ApiError(response.status, body?.code ?? response.status, body?.message || '请求失败')
  }
  return body.data
}

export const api = {
  login(username: string, password: string) {
    return request<LoginResult>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    })
  },
  me() {
    return request<User>('/api/auth/me')
  },
  navigation() {
    return request<PublicCategory[]>('/api/navigation')
  },
  categories() {
    return request<Category[]>('/api/admin/categories')
  },
  createCategory(input: CategoryInput) {
    return request<Category>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },
  updateCategory(id: number, input: Partial<CategoryInput>) {
    return request<Category>(`/api/admin/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  deleteCategory(id: number) {
    return request<{ id: number }>(`/api/admin/categories/${id}`, { method: 'DELETE' })
  },
  reorderCategories(ids: number[]) {
    return request<{ ids: number[] }>('/api/admin/reorder/categories', {
      method: 'PUT',
      body: JSON.stringify({ ids }),
    })
  },
  links(categoryId?: number) {
    const query = categoryId ? `?categoryId=${categoryId}` : ''
    return request<LinkRecord[]>(`/api/admin/links${query}`)
  },
  createLink(input: LinkInput) {
    return request<LinkRecord>('/api/admin/links', {
      method: 'POST',
      body: JSON.stringify(input),
    })
  },
  updateLink(id: number, input: Partial<LinkInput>) {
    return request<LinkRecord>(`/api/admin/links/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    })
  },
  deleteLink(id: number) {
    return request<{ id: number }>(`/api/admin/links/${id}`, { method: 'DELETE' })
  },
  reorderLinks(ids: number[]) {
    return request<{ ids: number[] }>('/api/admin/reorder/links', {
      method: 'PUT',
      body: JSON.stringify({ ids }),
    })
  },
}
