import type {
  AskAnswer,
  AuthResponse,
  ChatMessage,
  CommentaryMessage,
  LeaderboardEntry,
  MatchSnapshot,
  Prediction,
  PredictionBucket,
} from './types.ts'

/** An HTTP error with the server's message ("Over 3 has already started"). */
export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST'
  body?: unknown
  token?: string | null
  signal?: AbortSignal
}

/** Relative URLs only: in dev Vite proxies /api, in production NestJS serves both (D-015). */
async function api<T>(path: string, { method = 'GET', body, token, signal }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, 'Could not reach the server. Check your connection.')
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res))
  return (await res.json()) as T
}

/** Nest errors look like { message: string | string[] }. */
async function errorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string | string[] }
    if (Array.isArray(body.message)) return body.message.join('. ')
    if (body.message) return body.message
  } catch {
    // not JSON
  }
  return `Request failed (HTTP ${res.status})`
}

const match = (matchId: string) => `/matches/${encodeURIComponent(matchId)}`

export async function fetchSnapshot(matchId: string, signal?: AbortSignal): Promise<MatchSnapshot> {
  try {
    return await api<MatchSnapshot>(match(matchId), { signal })
  } catch (err) {
    if (err instanceof ApiError) throw new Error(`Could not load the match (HTTP ${err.status})`, { cause: err })
    throw err
  }
}

export const signUp = (body: { name: string; email: string; password: string }) =>
  api<AuthResponse>('/auth/signup', { method: 'POST', body })

export const logIn = (body: { email: string; password: string }) =>
  api<AuthResponse>('/auth/login', { method: 'POST', body })

export const fetchLeaderboard = (matchId: string, signal?: AbortSignal) =>
  api<{ leaderboard: LeaderboardEntry[] }>(`${match(matchId)}/leaderboard`, { signal })

export const submitPrediction = (
  matchId: string,
  token: string,
  body: { innings: number; over: number; bucket: PredictionBucket },
) => api<{ prediction: Prediction }>(`${match(matchId)}/predictions`, { method: 'POST', body, token })

export const fetchMyPredictions = (matchId: string, token: string, signal?: AbortSignal) =>
  api<{ predictions: Prediction[] }>(`${match(matchId)}/predictions/me`, { token, signal })

export const fetchChat = (matchId: string, signal?: AbortSignal) =>
  api<{ messages: ChatMessage[] }>(`${match(matchId)}/chat`, { signal })

export const sendChat = (matchId: string, token: string, text: string) =>
  api<{ message: ChatMessage }>(`${match(matchId)}/chat`, { method: 'POST', body: { text }, token })

export const fetchCommentary = (matchId: string, signal?: AbortSignal) =>
  api<{ commentary: CommentaryMessage[] }>(`${match(matchId)}/commentary`, { signal })

export const askQuestion = (matchId: string, token: string, question: string) =>
  api<AskAnswer>(`${match(matchId)}/ask`, { method: 'POST', body: { question }, token })
