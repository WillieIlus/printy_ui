import { defineStore } from 'pinia'
import { API } from '~/shared/api-paths'
import type { AuthTokens, AuthUser, ClientInviteClaimPayload, ClientInviteClaimResult, DashboardRole, LoginPayload, RegisterPayload, RegisterResponse, ResetPasswordPayload } from '~/shared/types'
import { dashboardRoleFromPath, dashboardRouteForRole, isRoleAccessible, normalizeDashboardRole, resolveAccessibleRoles, resolveDashboardRole } from '~/shared/workspace'

const THIRTY_DAYS_IN_SECONDS = 60 * 60 * 24 * 30

function cookieOptions(rememberMe: boolean) {
  return {
    sameSite: 'lax' as const,
    maxAge: rememberMe ? THIRTY_DAYS_IN_SECONDS : undefined,
  }
}

function getRawCookie(name: string) {
  if (!import.meta.client) {
    return null
  }
  const cookie = document.cookie
    .split('; ')
    .find(row => row.startsWith(`${encodeURIComponent(name)}=`))
  return cookie ? decodeURIComponent(cookie.split('=').slice(1).join('=')) : null
}

function setRawCookie(name: string, value: string | null, maxAge?: number) {
  if (!import.meta.client) {
    return
  }
  const encodedName = encodeURIComponent(name)
  if (value === null) {
    document.cookie = `${encodedName}=; Max-Age=0; Path=/; SameSite=Lax`
    return
  }
  const maxAgePart = typeof maxAge === 'number' ? `; Max-Age=${maxAge}` : ''
  document.cookie = `${encodedName}=${encodeURIComponent(value)}; Path=/; SameSite=Lax${maxAgePart}`
}

function getRememberMe() {
  return getRawCookie('printy_remember_me') === '1'
}

function getStoredActiveRole(): DashboardRole | null {
  return normalizeDashboardRole(getRawCookie('printy_active_role'))
}

function setStoredActiveRole(role: DashboardRole | null) {
  setRawCookie('printy_active_role', role, role ? THIRTY_DAYS_IN_SECONDS : undefined)
}

function setTokens(tokens: AuthTokens | null, rememberMe?: boolean) {
  const enabled = rememberMe ?? getRememberMe()
  const { maxAge } = cookieOptions(enabled)
  setRawCookie('printy_access_token', tokens?.access ?? null, maxAge)
  setRawCookie('printy_refresh_token', tokens?.refresh ?? null, maxAge)
  setRawCookie('printy_remember_me', tokens ? (enabled ? '1' : '0') : null, maxAge)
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
      setTokens(null)
      setStoredActiveRole(null)
      this.user = null
      this.activeRole = null
      this.initialized = true
    },
    hydrateActiveRole() {
      if (!this.activeRole) {
        this.activeRole = getStoredActiveRole()
      }
    },
    setActiveRole(role: DashboardRole | string | null) {
      const normalized = normalizeDashboardRole(role)
      if (!normalized) {
        this.activeRole = null
        setStoredActiveRole(null)
        return false
      }
      if (this.user && !isRoleAccessible(this.user, normalized)) {
        return false
      }
      this.activeRole = normalized
      setStoredActiveRole(normalized)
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
      setStoredActiveRole(this.activeRole)
    },
    syncRouteRole(path: string) {
      const routeRole = dashboardRoleFromPath(path)
      if (routeRole) {
        this.setActiveRole(routeRole)
      }
    },
    async hydrateSession() {
      this.hydrateActiveRole()
      const access = useCookie<string | null>('printy_access_token')
      const refresh = useCookie<string | null>('printy_refresh_token')

      if (access.value) {
        try {
          return await this.fetchMe()
        } catch {
          if (!refresh.value) {
            this.clearSession()
            return null
          }
        }
      }

      if (refresh.value) {
        try {
          await this.refreshSession()
          return await this.fetchMe()
        } catch {
          this.clearSession()
          return null
        }
      }

      this.user = null
      this.activeRole = null
      return null
    },
    async initialize(force = false) {
      if (this.initialized && !force) {
        return
      }

      try {
        await this.hydrateSession()
      } finally {
        this.initialized = true
      }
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
    async claimClientInvite(payload: ClientInviteClaimPayload, options: { rememberMe?: boolean } = {}) {
      const { publicApi } = useApi()
      const result = await publicApi<ClientInviteClaimResult>(API.auth.clientInviteClaim, {
        method: 'POST',
        body: payload,
        auth: false,
      })
      setTokens(result, Boolean(options.rememberMe))
      this.user = result.user
      this.syncActiveRoleFromUser(this.user)
      this.initialized = true
      return result
    },
    async login(payload: LoginPayload, options: { rememberMe?: boolean } = {}) {
      const { publicApi } = useApi()
      const result = await publicApi<AuthTokens & { user?: AuthUser }>(API.auth.login, {
        method: 'POST',
        body: payload,
        auth: false,
      })
      setTokens(result, Boolean(options.rememberMe))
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
      const refresh = getRawCookie('printy_refresh_token')
      if (!refresh) {
        throw new Error('No refresh token found.')
      }
      const { publicApi } = useApi()
      const result = await publicApi<AuthTokens>(API.auth.refresh, {
        method: 'POST',
        body: { refresh },
        auth: false,
      })
      setTokens({ access: result.access, refresh: result.refresh || refresh }, getRememberMe())
      return result
    },
    async fetchMe() {
      const { api } = useApi()
      const user = await api<AuthUser>(API.auth.me)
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
    logout() {
      this.clearSession()
      return navigateTo('/')
    },
  },
})