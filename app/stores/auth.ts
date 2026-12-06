import { defineStore } from 'pinia'
import { API } from '~/shared/api-paths'
import type { AuthTokens, AuthUser, ClientInviteClaimPayload, ClientInviteClaimResult, DashboardRole, LoginPayload, RegisterPayload, RegisterResponse, ResetPasswordPayload } from '~/shared/types'
import { authCookies, tryAuthCookies, type AuthCookieBackend } from '~/shared/auth-cookies'
import type { ApiClient, ApiRequestOptions } from '~/shared/api'
import { dashboardRoleFromPath, dashboardRouteForRole, isRoleAccessible, normalizeDashboardRole, resolveAccessibleRoles, resolveDashboardRole } from '~/shared/workspace'

const THIRTY_DAYS_IN_SECONDS = 60 * 60 * 24 * 30

function cookieOptions(rememberMe: boolean) {
  return {
    sameSite: 'lax' as const,
    maxAge: rememberMe ? THIRTY_DAYS_IN_SECONDS : undefined,
  }
}

function wait(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

// Cookie I/O works during SSR too (request Cookie header in, Set-Cookie out);
// the old document.cookie-only helper returned null on the server, which
// logged users out on every hard refresh with an expired access token
// (QA BUG-008).
//
// On the server the request's cookie backend is bound to the store instance
// (one Pinia per request) the first time it is used. The lookup needs the Nuxt
// context, which is gone after the first `await` inside an action, so it
// cannot be repeated per call.
const boundCookies = new WeakMap<object, AuthCookieBackend>()

function cookiesOf(store: object): AuthCookieBackend {
  if (!import.meta.server) {
    return authCookies()
  }
  const bound = boundCookies.get(store)
  if (bound) {
    return bound
  }
  const backend = tryAuthCookies()
  if (!backend) {
    return authCookies()
  }
  boundCookies.set(store, backend)
  return backend
}

// Same reason for the API client: useApi() needs the Nuxt context, so the
// SSR boot (which awaits /auth/me before refreshing) binds it up front. The
// returned client re-enters its Nuxt app on every call.
type BoundApi = ReturnType<typeof useApi>
const boundApi = new WeakMap<object, BoundApi>()

function apiOf(store: object): BoundApi {
  if (!import.meta.server) {
    return useApi()
  }
  let client = boundApi.get(store)
  if (!client) {
    // The $api clients call useNuxtApp() per request, so every call is
    // re-entered into this request's Nuxt app.
    const nuxtApp = useNuxtApp()
    const raw = useApi()
    const inApp = (call: ApiClient): ApiClient => <T>(path: string, options?: ApiRequestOptions) =>
      nuxtApp.runWithContext(() => call<T>(path, options)) as Promise<T>
    client = { ...raw, api: inApp(raw.api), publicApi: inApp(raw.publicApi), publicApiNoAuth: inApp(raw.publicApiNoAuth) }
    boundApi.set(store, client)
  }
  return client
}

function getRawCookie(store: object, name: string) {
  return cookiesOf(store).read(name)
}

function setRawCookie(store: object, name: string, value: string | null, maxAge?: number) {
  cookiesOf(store).write(name, value, maxAge)
}

/**
 * 400/401/403 mean the credentials themselves were refused, so signing out is
 * right. Anything else (API unreachable, 5xx) is transient: keep the tokens so
 * the next attempt can still restore the session.
 */
function isAuthFailure(error: unknown) {
  const source = error as { statusCode?: unknown, status?: unknown, response?: { status?: unknown } } | null
  const status = Number(source?.statusCode ?? source?.status ?? source?.response?.status)
  return status === 400 || status === 401 || status === 403
}

// One in-flight boot / refresh per store instance. On the server a store
// instance belongs to a single request, so nothing is shared across users.
// In the browser this stops the auth-init plugin, the refresh-auth global
// middleware and proto-role from racing three refreshes with the same
// (rotating, blacklisted-after-use) refresh token.
const initializeInFlight = new WeakMap<object, Promise<void>>()
const refreshInFlight = new WeakMap<object, Promise<AuthTokens>>()

function getRememberMe(store: object) {
  return getRawCookie(store, 'printy_remember_me') === '1'
}

function getStoredActiveRole(store: object): DashboardRole | null {
  return normalizeDashboardRole(getRawCookie(store, 'printy_active_role'))
}

function setStoredActiveRole(store: object, role: DashboardRole | null) {
  setRawCookie(store, 'printy_active_role', role, role ? THIRTY_DAYS_IN_SECONDS : undefined)
}

function setTokens(store: object, tokens: AuthTokens | null, rememberMe?: boolean) {
  const enabled = rememberMe ?? getRememberMe(store)
  const { maxAge } = cookieOptions(enabled)
  setRawCookie(store, 'printy_access_token', tokens?.access ?? null, maxAge)
  setRawCookie(store, 'printy_refresh_token', tokens?.refresh ?? null, maxAge)
  setRawCookie(store, 'printy_remember_me', tokens ? (enabled ? '1' : '0') : null, maxAge)
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as AuthUser | null,
    activeRole: null as DashboardRole | null,
    initialized: false,
    isLoading: false,
  }),
  getters: {
    isAuthenticated: (state) => Boolean(state.user),
    isInitialized: (state) => state.initialized,
    dashboardRole: (state) => resolveDashboardRole(state.user, state.activeRole),
    accessibleRoles: (state) => resolveAccessibleRoles(state.user),
    capabilities: (state) => state.user?.capabilities ?? {},
    canManageClients: (state) => {
      if (typeof state.user?.can_access_admin_dashboard === 'boolean' && state.user.can_access_admin_dashboard) {
        return true
      }
      if (typeof state.user?.can_access_partner_dashboard === 'boolean') {
        return state.user.can_access_partner_dashboard
      }
      const capability = state.user?.capabilities?.can_manage_clients
      if (typeof capability === 'boolean') {
        return capability
      }
      return resolveAccessibleRoles(state.user).includes('partner')
    },
    canReceiveAssignments: (state) => {
      if (typeof state.user?.can_access_admin_dashboard === 'boolean' && state.user.can_access_admin_dashboard) {
        return true
      }
      if (typeof state.user?.can_access_production_dashboard === 'boolean') {
        return state.user.can_access_production_dashboard
      }
      const capability = state.user?.capabilities?.can_receive_assignments
      if (typeof capability === 'boolean') {
        return capability
      }
      return resolveAccessibleRoles(state.user).includes('production')
    },
    canAccessAdminDashboard: (state) => {
      if (typeof state.user?.can_access_admin_dashboard === 'boolean') {
        return state.user.can_access_admin_dashboard
      }
      return resolveAccessibleRoles(state.user).includes('super_admin')
    },
    canAccessClientDashboard: (state) => {
      if (typeof state.user?.can_access_client_dashboard === 'boolean') {
        return state.user.can_access_client_dashboard
      }
      return resolveAccessibleRoles(state.user).includes('client')
    },
    canAccessPartnerDashboard: (state) => {
      if (typeof state.user?.can_access_partner_dashboard === 'boolean') {
        return state.user.can_access_partner_dashboard
          || state.user.capabilities?.can_manage_clients === true
          || state.user.capabilities?.can_source_jobs === true
      }
      return resolveAccessibleRoles(state.user).includes('partner')
    },
    canAccessProductionDashboard: (state) => {
      if (typeof state.user?.can_access_production_dashboard === 'boolean') {
        return state.user.can_access_production_dashboard
      }
      return resolveAccessibleRoles(state.user).includes('production')
    },
    isShop: (state) => {
      return resolveAccessibleRoles(state.user).includes('production')
    },
    phone: (state) => state.user?.phone ?? null,
    isPartnerProfile: (state) => {
      return resolveAccessibleRoles(state.user).includes('partner')
    },
    homeRoute: (state) => dashboardRouteForRole(resolveDashboardRole(state.user, state.activeRole)),
  },
  actions: {
    clearSession() {
      setTokens(this, null)
      setStoredActiveRole(this, null)
      this.user = null
      this.activeRole = null
      this.initialized = true
    },
    hydrateActiveRole() {
      if (!this.activeRole) {
        this.activeRole = getStoredActiveRole(this)
      }
    },
    setActiveRole(role: DashboardRole | string | null) {
      const normalized = normalizeDashboardRole(role)
      if (!normalized) {
        this.activeRole = null
        setStoredActiveRole(this, null)
        return false
      }
      if (this.user && !isRoleAccessible(this.user, normalized)) {
        return false
      }
      this.activeRole = normalized
      setStoredActiveRole(this, normalized)
      return true
    },
    syncActiveRoleFromUser(user: AuthUser | null) {
      if (!user) {
        return
      }
      const selected = this.activeRole && isRoleAccessible(user, this.activeRole)
        ? this.activeRole
        : normalizeDashboardRole(user.active_role || user.active_dashboard_role || user.dashboard_role || user.primary_role || user.role)
      this.activeRole = isRoleAccessible(user, selected) ? selected : resolveDashboardRole(user)
      setStoredActiveRole(this, this.activeRole)
    },
    syncRouteRole(path: string) {
      const routeRole = dashboardRoleFromPath(path)
      if (routeRole) {
        this.setActiveRole(routeRole)
      }
    },
    async hydrateSession() {
      this.hydrateActiveRole()
      const signedOut = () => {
        this.user = null
        this.activeRole = null
        return null
      }

      // 1) Access token present: ask /auth/me directly. The API client must not
      //    run its own refresh here; this method owns the single retry below.
      let meError: unknown = null
      if (getRawCookie(this, 'printy_access_token')) {
        try {
          return await this.fetchMe({ skipAuthRefresh: true })
        } catch (error) {
          meError = error
        }
      }

      // 2) No refresh token: nothing to retry with.
      if (!getRawCookie(this, 'printy_refresh_token')) {
        if (meError && isAuthFailure(meError) && import.meta.client) this.clearSession()
        return signedOut()
      }

      // 3) Access token missing/expired or /auth/me failed: refresh ONCE.
      try {
        await this.refreshSession()
      } catch (error) {
        // On the server, never delete the browser's cookies from one failed
        // request. Another tab or parallel SSR request may already have
        // rotated them; the client boot will retry with the new pair.
        if (isAuthFailure(error) && import.meta.client) this.clearSession()
        return signedOut()
      }

      // 4) Retry /auth/me with the new access token.
      try {
        return await this.fetchMe({ skipAuthRefresh: true })
      } catch (error) {
        if (isAuthFailure(error) && import.meta.client) this.clearSession()
        return signedOut()
      }
    },
    async initialize(force = false) {
      // Bind request cookies + API client while the Nuxt context is live.
      cookiesOf(this)
      apiOf(this)
      const running = initializeInFlight.get(this)
      if (running) {
        return running
      }
      if (this.initialized && !force) {
        return
      }

      const run = (async () => {
        try {
          await this.hydrateSession()
        } finally {
          this.initialized = true
        }
      })().finally(() => {
        initializeInFlight.delete(this)
      })
      initializeInFlight.set(this, run)
      return run
    },
    async register(payload: RegisterPayload, path: string = API.auth.register) {
      const { publicApi } = apiOf(this)
      return publicApi<RegisterResponse>(path, {
        method: 'POST',
        body: payload,
        auth: false,
      })
    },
    async signUp(data: Record<string, unknown>, opts?: { production?: boolean }) {
      this.isLoading = true
      try {
        const path = opts?.production ? API.auth.registerProduction : API.auth.register
        return await this.register(data as unknown as RegisterPayload, path)
      } finally {
        this.isLoading = false
      }
    },
    async signIn(email: string, password: string, rememberMe = false) {
      this.isLoading = true
      try {
        return await this.login({ email, password }, { rememberMe })
      } finally {
        this.isLoading = false
      }
    },
    async signInWithPhone(phone: string, password: string, rememberMe = false) {
      this.isLoading = true
      try {
        return await this.login({ phone, password }, { rememberMe })
      } finally {
        this.isLoading = false
      }
    },
    async claimClientInvite(payload: ClientInviteClaimPayload, options: { rememberMe?: boolean } = {}) {
      const { publicApi } = apiOf(this)
      const result = await publicApi<ClientInviteClaimResult>(API.auth.clientInviteClaim, {
        method: 'POST',
        body: payload,
        auth: false,
      })
      setTokens(this, result, Boolean(options.rememberMe))
      this.user = result.user
      this.syncActiveRoleFromUser(this.user)
      this.initialized = true
      return result
    },
    async login(payload: LoginPayload, options: { rememberMe?: boolean } = {}) {
      const { publicApi } = apiOf(this)
      const result = await publicApi<AuthTokens & { user?: AuthUser }>(API.auth.login, {
        method: 'POST',
        body: payload,
        auth: false,
      })
      setTokens(this, result, Boolean(options.rememberMe))
      this.user = result.user ?? await publicApi<AuthUser>(API.auth.me, {
        headers: {
          Authorization: `Bearer ${result.access}`,
        },
        auth: false,
      })
      this.syncActiveRoleFromUser(this.user)
      this.initialized = true
      return result
    },
    async refreshSession() {
      cookiesOf(this)
      apiOf(this)
      const running = refreshInFlight.get(this)
      if (running) {
        return running
      }
      const run = (async () => {
        const refresh = getRawCookie(this, 'printy_refresh_token')
        if (!refresh) {
          throw new Error('No refresh token found.')
        }
        const { publicApi } = apiOf(this)
        let result: AuthTokens
        try {
          result = await publicApi<AuthTokens>(API.auth.refresh, {
            method: 'POST',
            body: { refresh },
            auth: false,
          })
        } catch (error) {
          // Refresh tokens rotate and the old one is blacklisted. If another
          // tab (or another SSR request) rotated first, the shared cookie now
          // holds the new pair. Adopt it instead of signing the user out.
          for (const delay of [30, 120, 300]) {
            await wait(delay)
            const latestRefresh = getRawCookie(this, 'printy_refresh_token')
            const latestAccess = getRawCookie(this, 'printy_access_token')
            if (latestRefresh && latestRefresh !== refresh && latestAccess) {
              return { access: latestAccess, refresh: latestRefresh }
            }
          }
          throw error
        }
        setTokens(this, { access: result.access, refresh: result.refresh || refresh }, getRememberMe(this))
        return result
      })().finally(() => {
        refreshInFlight.delete(this)
      })
      refreshInFlight.set(this, run)
      return run
    },
    async fetchMe(options: { skipAuthRefresh?: boolean } = {}) {
      const { api } = apiOf(this)
      const user = await api<AuthUser>(API.auth.me, options.skipAuthRefresh ? { skipAuthRefresh: true } : undefined)
      this.user = user
      this.syncActiveRoleFromUser(user)
      return user
    },
    async confirmEmail(key: string) {
      const { publicApi } = apiOf(this)
      return publicApi<{ detail: string; email?: string; verified?: boolean; already_verified?: boolean }>(API.auth.confirmEmail, {
        method: 'POST',
        body: { key },
        auth: false,
      })
    },
    async resendConfirmation(email: string) {
      const { publicApi } = apiOf(this)
      return publicApi<{ detail: string; sent: boolean; already_verified?: boolean }>(API.auth.resendConfirmation, {
        method: 'POST',
        body: { email },
        auth: false,
      })
    },
    async forgotPassword(email: string) {
      this.isLoading = true
      const { publicApi } = apiOf(this)
      try {
        return await publicApi<{ detail: string }>(API.auth.forgotPassword, {
          method: 'POST',
          body: { email },
          auth: false,
        })
      } finally {
        this.isLoading = false
      }
    },
    async resetPassword(payload: ResetPasswordPayload) {
      this.isLoading = true
      const { publicApi } = apiOf(this)
      try {
        return await publicApi<{ detail: string }>(API.auth.resetConfirm, {
          method: 'POST',
          body: payload,
          auth: false,
        })
      } finally {
        this.isLoading = false
      }
    },
    async changePassword(currentPassword: string, newPassword: string) {
      this.isLoading = true
      const { api } = apiOf(this)
      try {
        return await api<{ detail: string }>(API.auth.changePassword, {
          method: 'POST',
          body: { current_password: currentPassword, new_password: newPassword },
        })
      } finally {
        this.isLoading = false
      }
    },
    async updateProfile(data: Record<string, unknown>) {
      this.user = { ...(this.user || {}), ...data } as AuthUser
      return this.user
    },
    async verifyEmail(token: string) {
      return this.confirmEmail(token)
    },
    async resendVerification() {
      return this.user?.email ? this.resendConfirmation(this.user.email) : Promise.resolve()
    },
    logout() {
      this.clearSession()
      return navigateTo('/')
    },
  },
})