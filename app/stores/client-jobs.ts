import { defineStore } from 'pinia'
import { useApi } from '~/composables/useApi'
import { API } from '~/shared/api-paths'
import { getApiErrorMessage, normalizeApiList } from '~/shared/api'
import { handoverErrorMessage } from '~/shared/handover'
import type {
  ArtworkWorkflow,
  ClientJobEventRecord,
  ClientJobFileRecord,
  ClientJobRecord,
  ClientPaymentRecord,
} from '~/shared/types'

/**
 * Client-side managed job lifecycle: the buyer's real orders, job files
 * (proofs + artwork) with approve/reject/revision actions, artwork
 * confirmation, reorders and payment history.
 */
export const useClientJobsStore = defineStore('clientJobs', {
  state: () => ({
    jobs: [] as ClientJobRecord[],
    activeJob: null as ClientJobRecord | null,
    files: [] as ClientJobFileRecord[],
    events: [] as ClientJobEventRecord[],
    payments: [] as ClientPaymentRecord[],
    paymentHistory: [] as ClientPaymentRecord[],
    loading: false,
    detailLoading: false,
    actingId: null as number | null,
    error: '' as string,
  }),
  getters: {
    hasJobs: (state) => state.jobs.length > 0,
  },
  actions: {
    async fetchJobs() {
      const { api } = useApi()
      this.loading = true
      this.error = ''
      try {
        const payload = await api<{ results?: ClientJobRecord[] } | ClientJobRecord[]>(API.client.jobs)
        this.jobs = normalizeApiList(payload) as ClientJobRecord[]
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load your orders.")
      } finally {
        this.loading = false
      }
    },
    /** Live desk (1.5): merge a full list into the existing rows without blanking. */
    mergeJobsInPlace(rows: ClientJobRecord[]) {
      const byId = new Map(rows.map(row => [row.id, row]))
      for (let index = 0; index < this.jobs.length; index += 1) {
        const updated = byId.get(this.jobs[index]!.id)
        if (updated) this.jobs[index] = updated
      }
      for (const row of rows) {
        if (!this.jobs.some(item => item.id === row.id)) this.jobs.push(row)
      }
    },
    async refreshJobsInPlace() {
      const { api } = useApi()
      const payload = await api<{ results?: ClientJobRecord[] } | ClientJobRecord[]>(API.client.jobs)
      this.mergeJobsInPlace(normalizeApiList(payload) as ClientJobRecord[])
    },
    /** Re-fetch one changed job by id and replace its list row in place. */
    async refreshJob(id: number) {
      const { api } = useApi()
      const payload = await api<{ job?: ClientJobRecord } | ClientJobRecord>(API.client.job(id))
      const row = (payload && !Array.isArray(payload) && 'job' in payload ? payload.job : payload) as ClientJobRecord | null
      if (!row || typeof row !== 'object' || typeof row.id !== 'number') return null
      const index = this.jobs.findIndex(job => job.id === row.id)
      if (index >= 0) this.jobs[index] = row
      else this.jobs.push(row)
      return row
    },
    async fetchJob(id: number) {
      const { api } = useApi()
      this.detailLoading = true
      this.error = ''
      try {
        const payload = await api<{ job?: ClientJobRecord } | ClientJobRecord>(API.client.job(id))
        const job = (payload && !Array.isArray(payload) && 'job' in payload ? payload.job : payload) as ClientJobRecord
        this.activeJob = job ?? null
        return this.activeJob
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load that order.")
        return null
      } finally {
        this.detailLoading = false
      }
    },
    async fetchFiles(jobId: number) {
      const { api } = useApi()
      this.error = ''
      try {
        const payload = await api<ClientJobFileRecord[] | { results: ClientJobFileRecord[] }>(API.managedJobs.files(jobId))
        this.files = normalizeApiList(payload) as ClientJobFileRecord[]
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load this job's files.")
      }
    },
    async fetchEvents(jobId: number) {
      const { api } = useApi()
      this.error = ''
      try {
        const payload = await api<ClientJobEventRecord[] | { results: ClientJobEventRecord[] }>(API.managedJobs.events(jobId))
        this.events = normalizeApiList(payload) as ClientJobEventRecord[]
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load this job's timeline.")
      }
    },
    async fetchPayments(jobId: number) {
      const { api } = useApi()
      this.error = ''
      try {
        const payload = await api<ClientPaymentRecord[] | { results: ClientPaymentRecord[] }>(API.managedJobs.payments(jobId))
        this.payments = normalizeApiList(payload) as ClientPaymentRecord[]
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load this job's payments.")
      }
    },
    async fetchPaymentHistory() {
      const { api } = useApi()
      this.error = ''
      try {
        const payload = await api<{ results?: ClientPaymentRecord[] } | ClientPaymentRecord[]>(API.client.payments)
        this.paymentHistory = normalizeApiList(payload) as ClientPaymentRecord[]
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't load your payments.")
      }
    },
    async uploadArtwork(jobId: number, file: File, note = '') {
      const { api } = useApi()
      this.actingId = jobId
      this.error = ''
      try {
        const form = new FormData()
        form.append('file', file)
        if (note) form.append('note', note)
        const created = await api<ClientJobFileRecord>(API.managedJobs.artwork(jobId), { method: 'POST', body: form })
        this.files.push(created)
        const job = this.jobs.find((item) => item.id === jobId)
        if (job) {
          job.artwork_uploaded = true
          job.artwork_missing = false
          // Law 7.2: a fresh upload satisfies artwork by file, so drop any
          // stale manager-holds claim state carried on the row.
          job.artwork_workflow = null
        }
        return created
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't upload that artwork.")
        return null
      } finally {
        this.actingId = null
      }
    },
    async actOnFile(fileId: number, action: 'approve' | 'reject' | 'revision', note = '') {
      const { api } = useApi()
      this.actingId = fileId
      this.error = ''
      try {
        const endpoint = action === 'approve'
          ? API.jobFiles.approve(fileId)
          : action === 'reject'
            ? API.jobFiles.reject(fileId)
            : API.jobFiles.requestRevision(fileId)
        await api(endpoint, { method: 'POST', body: { note } })
        const file = this.files.find((item) => item.id === fileId)
        if (file) file.status = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'revision_requested'
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't update that file.")
      } finally {
        this.actingId = null
      }
    },
    async respondToArtworkConfirmation(jobId: number, approved: boolean, note = '') {
      const { api } = useApi()
      this.actingId = jobId
      this.error = ''
      try {
        const payload = await api<{ artwork_confirmation: ClientJobRecord['artwork_confirmation'] }>(
          API.managedJobs.artworkConfirmationRespond(jobId),
          { method: 'POST', body: { action: approved ? 'approve' : 'reject', note } },
        )
        const job = this.jobs.find((item) => item.id === jobId)
        if (job && payload?.artwork_confirmation) job.artwork_confirmation = payload.artwork_confirmation
        if (this.activeJob?.id === jobId && payload?.artwork_confirmation) {
          this.activeJob.artwork_confirmation = payload.artwork_confirmation
        }
        return true
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't record your artwork decision.")
        return false
      } finally {
        this.actingId = null
      }
    },
    async claimArtworkWithManager(jobId: number, note = '') {
      const { api } = useApi()
      this.actingId = jobId
      this.error = ''
      try {
        const payload = await api<{ artwork_workflow: ArtworkWorkflow }>(
          API.managedJobs.artworkWorkflow(jobId),
          { method: 'POST', body: { action: 'claim', note } },
        )
        const job = this.jobs.find((item) => item.id === jobId)
        if (job && payload?.artwork_workflow) job.artwork_workflow = payload.artwork_workflow
        if (this.activeJob?.id === jobId && payload?.artwork_workflow) {
          this.activeJob.artwork_workflow = payload.artwork_workflow
        }
        return true
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't record your artwork note.")
        return false
      } finally {
        this.actingId = null
      }
    },
    async reorder(jobId: number) {
      const { api } = useApi()
      this.actingId = jobId
      this.error = ''
      try {
        return await api<{ draft_id: number; specs_copied_from: number }>(API.managedJobs.reorder(jobId), { method: 'POST' })
      } catch (error) {
        this.error = getApiErrorMessage(error, "We couldn't start a reorder.")
        return null
      } finally {
        this.actingId = null
      }
    },
    /**
     * "I received it" (QA BUG-006): the buyer types the handover code from the
     * parcel. delivered → completed. A wrong code keeps the job delivered and
     * the server's message says how many tries are left.
     */
    async confirmCompletion(jobId: number, handoverCode = '', note = '') {
      const { api } = useApi()
      this.actingId = jobId
      this.error = ''
      try {
        const updated = await api<ClientJobRecord>(API.managedJobs.confirmCompletion(jobId), { method: 'POST', body: { handover_code: handoverCode, note } })
        const job = this.jobs.find((item) => item.id === jobId)
        if (job) {
          job.status = updated?.status ?? 'completed'
          if (this.activeJob?.id === jobId) this.activeJob.status = job.status
        }
        return true
      } catch (error) {
        this.error = handoverErrorMessage(error, "We couldn't confirm completion for this order.")
        return false
      } finally {
        this.actingId = null
      }
    },
  },
})
