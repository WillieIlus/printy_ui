import { defineStore } from 'pinia'
import { API } from '~/shared/api-paths'
import type { AuthUser, ClientInviteClaimPayload, ClientInviteClaimResult, DashboardRole, LoginPayload, RegisterPayload, RegisterResponse, ResetPasswordPayload } from '~/shared/types'
import { authCookies, tryAuthCookies, type AuthCookieBackend } from '~/shared/auth-cookies'
import type { ApiClient } from '~/shared/api'
import { dashboardRoleFromPath, dashboardRouteForRole, isRoleAccessible, normalizeDashboardRole, resolveAccessibleRoles, resolveDashboardRole } from '~/shared/workspace'

const THIRTY_DAYS_IN_SECONDS = 60 * 60 * 24 * 30

function withSessionLock<T>(run: () => Promise<T>): Promise<T> {
  return typeof navigator !== 'undefined' && navigator.locks
    ? navigator.locks.request('printy-session', run) as Promise<T>
    : run()
}

function notifyOtherTabs() {
  if (import.meta.client && typeof BroadcastChannel !== 'undefined') {
    const channel = new BroadcastChannel('printy-identity')
    channel.postMessage('changed')
    channel.close()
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

function getRawCookie(store: object, name: string) {
  return cookiesOf(store).read(name)
}

function setRawCookie(store: object, name: string, value: string | null, maxAge?: number) {
  cookiesOf(store).write(name, value, maxAge)
}

function status(error: unknown) {
  return (error as { statusCode?: number })?.statusCode
}

const initializeInFlight = new WeakMap<object, Promise<void>>()
const refreshInFlight = new WeakMap<object, Promise<void>>()
const check = { skipAuthRefresh: true, timeout: 4000 }

function assertUser(value: unknown): AuthUser {
  if (!value || typeof value !== 'object' || !('id' in value) || !(value as { id?: unknown }).id) {
    throw createError({ statusCode: 401, message: 'No active session.' })
  }
  return value as AuthUser
}

// Never rotate until the lock holder has checked the current browser cookies.
async function restore(api: ApiClient): Promise<AuthUser> {
  const me = async () => assertUser(await api<AuthUser>(API.auth.me, check))
  try {
    return await me()
  } catch (error) {
    if (status(error) !== 401 || import.meta.server) throw error
  }
  try {
    const result = await api<{ user: AuthUser }>(API.auth.refresh, { ...check, method: 'POST' })
    return assertUser(result?.user)
  } catch (error) {
    if (status(error) !== 409 && status(error) !== 401) throw error
    // An unsupported lock or separate browser context may have raced us.
    // A conflict is never evidence of expiry, even on a slow connection.
    for (const delay of status(error) === 409 ? [50, 200, 500] : [0]) {
      if (delay) await wait(delay)
      try { return await me() } catch (retry) { if (status(retry) !== 401) throw retry }
    }
    throw error
  }
}

function getStoredActiveRole(store: object): DashboardRole | null {
  return normalizeDashboardRole(getRawCookie(store, 'printy_active_role'))
}

function setStoredActiveRole(store: object, role: DashboardRole | null) {
  setRawCookie(store, 'printy_active_role', role, role ? THIRTY_DAYS_IN_SECONDS : undefined)
}

export const useAuthStore = defineStore('auth', {
  state: () => ({
    user: null as AuthUser | null,
    activeRole: null as DashboardRole | null,
    initialized: false,
    /** A client session probe has run (hydration may claim initialized without a user). */
    sessionProbed: false,
    pending: false,
    expired: false,
    logoutFailed: false,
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
      this.pending = false
      this.logoutFailed = false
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
    async initializeForRoute() {
      try {
        await this.initialize()
      } catch {
        throw createError({ statusCode: 503, statusMessage: 'Could not check your session. Please retry.' })
      }
    },
    async initialize() {
      if (this.initialized && (this.user || this.sessionProbed)) return
      const running = initializeInFlight.get(this)
      if (running) return running
      this.hydrateActiveRole()
      const sessionHint = getRawCookie(this, '__Host-printy-session')
        || getRawCookie(this, '__Secure-printy-session')
      if (!sessionHint) {
        if (import.meta.client) {
          const path = useRoute()?.path || ''
          const authEntry = path === '/sign-in' || path === '/sign-up' || path.startsWith('/auth/')
          if (!authEntry) {
            // The session hint may live on the API host and therefore be
            // unreadable on the static site. Probe once with the HttpOnly access
            // cookie instead of treating a valid session as signed out. Auth
            // entry pages stay anonymous and do not make this request.
            try {
              await this.refreshSession()
            } catch {
              this.user = null
              this.expired = false
            }
          }
          this.sessionProbed = true
          this.initialized = true
          return
        }
        return
      }
      if (import.meta.server) {
        useResponseHeader('Cache-Control').value = 'private, no-store'
        if (!useRequestHeaders(['cookie']).cookie?.includes('__Host-printy-access=')) {
          this.pending = true
          return
        }
      }
      const run = this.refreshSession().catch(error => {
        if (import.meta.server) this.pending = true
        else if (!this.expired) throw error
      }).finally(() => initializeInFlight.delete(this))
      initializeInFlight.set(this, run)
      return run
    },
    async register(payload: RegisterPayload, path: string = API.auth.register) {
      const { publicApi } = useApi()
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
    acceptUser(user: AuthUser) {
      this.user = user
      this.syncActiveRoleFromUser(user)
      this.initialized = true
      this.sessionProbed = true
      this.pending = this.expired = false
    },
    async claimClientInvite(payload: ClientInviteClaimPayload, options: { rememberMe?: boolean } = {}) {
      const { api } = useApi()
      const result = await withSessionLock(() => api<ClientInviteClaimResult>(API.auth.clientInviteClaim, {
        method: 'POST', skipAuthRefresh: true, body: { ...payload, remember_me: !!options.rememberMe },
      }))
      this.acceptUser(result.user)
      notifyOtherTabs()
      return result
    },
    async login(payload: LoginPayload, options: { rememberMe?: boolean } = {}) {
      const { api } = useApi()
      const result = await withSessionLock(() => api<{ user: AuthUser }>(API.auth.login, {
        method: 'POST', skipAuthRefresh: true, body: { ...payload, remember_me: !!options.rememberMe },
      }))
      this.acceptUser(result.user)
      notifyOtherTabs()
      return result
    },
    async refreshSession() {
      const running = refreshInFlight.get(this)
      if (running) return running
      const { api } = useApi()
      const previous = this.user?.id
      const run = (import.meta.server ? restore(api) : withSessionLock(() => restore(api)))
        .then(user => {
          if (previous && previous !== user.id) {
            // Do not replay an operation under another tab's new identity.
            if (import.meta.client) window.location.reload()
            throw createError({ statusCode: 409, message: 'Account changed. Please retry.' })
          }
          this.acceptUser(user)
        })
        .catch(error => {
          if (import.meta.client && status(error) === 401) {
            this.clearSession()
            this.expired = true
          }
          throw error
        }).finally(() => refreshInFlight.delete(this))
      refreshInFlight.set(this, run)
      return run
    },
    async fetchMe(options: { skipAuthRefresh?: boolean } = {}) {
      const { api } = useApi()
      const user = await api<AuthUser>(API.auth.me, options.skipAuthRefresh ? { skipAuthRefresh: true } : undefined)
      this.user = user
      this.syncActiveRoleFromUser(user)
      return user
    },
    async confirmEmail(key: string) {
      const { publicApi } = useApi()
      return publicApi<{ detail: string; email?: string; verified?: boolean; already_verified?: boolean }>(API.auth.confirmEmail, {
        method: 'POST',
        body: { key },
        auth: false,
      })
    },
    async resendConfirmation(email: string) {
      const { publicApi } = useApi()
      return publicApi<{ detail: string; sent: boolean; already_verified?: boolean }>(API.auth.resendConfirmation, {
        method: 'POST',
        body: { email },
        auth: false,
      })
    },
    async forgotPassword(email: string) {
      this.isLoading = true
      const { publicApi } = useApi()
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
      const { publicApi } = useApi()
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
      const { api } = useApi()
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
    async logout() {
      const { api } = useApi()
      try {
        await withSessionLock(async () => {
          const revoke = () => api(API.auth.logout, { ...check, method: 'POST' })
          try { await revoke() } catch (error) {
            if (status(error) !== 409) throw error
            await wait(300)
            await revoke()
          }
        })
      } catch {
        this.logoutFailed = true
        return
      }
      this.clearSession()
      notifyOtherTabs()
      window.location.replace('/')
    },
  },
})