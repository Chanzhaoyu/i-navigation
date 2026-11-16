// 这些类型对应 Go 的 DTO（internal/model/dto.go）。
// JSON 用 camelCase，和后端的 json 标签一致。
// 没有用 orval 生成客户端：接口很少，手写更适合对照着读。说明见 README。

export type User = {
  id: number
  username: string
  createdAt: string
}

export type LoginResult = {
  token: string
  user: User
}

export type Category = {
  id: number
  name: string
  icon: string
  sort: number
  enabled: boolean
  linkCount: number
  createdAt: string
  updatedAt: string
}

export type LinkRecord = {
  id: number
  categoryId: number
  categoryName: string
  name: string
  url: string
  description: string
  icon: string
  sort: number
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export type PublicLink = {
  id: number
  name: string
  url: string
  description: string
  icon: string
  sort: number
}

export type PublicCategory = {
  id: number
  name: string
  icon: string
  sort: number
  links: PublicLink[]
}

export type CategoryInput = {
  name: string
  icon: string
  enabled: boolean
}

export type LinkInput = {
  categoryId: number
  name: string
  url: string
  description: string
  icon: string
  enabled: boolean
}

export type Envelope<T> = {
  code: number
  message: string
  data: T
}
